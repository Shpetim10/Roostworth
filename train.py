"""Train the models the app uses and save them to models/: first on the other cities, then the correction on
the tuning half of Tirana. The settings come from ml/best_params.json. For a model that is saved nothing is
searched. The test half stays closed.

Only the errors behind the ranges come from folds that make their choices again, as they were measured. If the
ranges, the months or the market groups would then differ from those in models/validation.json, nothing is
saved.

Input: data/processed/features.parquet, data/raw/calendar.parquet, data/raw/listings.parquet, the halves of
Tirana, ml/best_params.json, models/validation.json, data/sources.json and data/raw/manifest.json.
Output: model.joblib, nights.joblib, ranges.joblib, season.joblib, clusters.joblib, hex_table.parquet,
dots.parquet and manifest.json in models/.
"""

import hashlib
import json
import subprocess
import sys
from pathlib import Path

import joblib
import numpy as np
import pandas as pd
import sklearn

from ml.baseline import VALIDATION, baseline_medians
from ml.clusters import CHOSEN, train_market
from ml.europe import BEST_PARAMS, train_nights, train_price
from ml.features import typical_km
from ml.hexagons import build_map_tables
from ml.income import NIGHTS_VERSION, PRICE_VERSION, held_back_errors
from ml.load import MANIFEST as RAW_MANIFEST
from ml.load import SOURCES
from ml.ranges import distances, learn_widening, settle_again, train_percentiles, versions
from ml.reasons import averages_of
from ml.season import PATTERN, UNITS, rounded, train_season
from ml.split import load_tuning
from ml.tirana import add_step_1, add_step_1_nights, fit_rate, nights_level
from ml.trained import (
    DOTS,
    FILES,
    HEX_TABLE,
    MANIFEST,
    MODELS,
    SAVED,
    MarketModel,
    NightsModel,
    PriceModel,
    RangeModel,
    SeasonModel,
)

SHIPPED = {"rate": PRICE_VERSION, "nights": NIGHTS_VERSION}
CODE = ["ml", "train.py", "requirements.txt"]
ROUNDING = 0.0001  # validation.json has four decimals


def read_json(path: Path) -> dict | list:
    return json.loads(path.read_text(encoding="utf-8")) if path.exists() else {}


def read_option(root: Path) -> dict:
    """The settings of the correction. Stops if a step before this one is missing."""
    if NIGHTS_VERSION != "other_cities_level":
        raise ValueError(
            f"train.py can only save the nights version other_cities_level, not {NIGHTS_VERSION}"
        )
    settings = read_json(root / BEST_PARAMS)
    if not {"price", "nights"} <= set(settings):
        raise ValueError(f"{BEST_PARAMS} has no settings for the other cities. Run: python tune.py")
    if PRICE_VERSION not in settings.get("price_tirana", {}):
        raise ValueError(
            f"{BEST_PARAMS} has no settings for Tirana, because tune.py removes them. "
            "Run: python -m ml.tirana, then python -m ml.ranges and python -m ml.income"
        )
    return settings["price_tirana"][PRICE_VERSION]


def read_measured(root: Path) -> dict[str, float]:
    """The numbers that widen the ranges in models/validation.json, for rate and nights."""
    scores = read_json(root / VALIDATION).get("ranges", {})
    if any(version not in scores.get(target, {}) for target, version in SHIPPED.items()):
        raise ValueError(f"{VALIDATION} has no ranges of the shipped versions. Run: python -m ml.ranges")
    return {target: scores[target][version]["widen_by"] for target, version in SHIPPED.items()}


def read_pattern(root: Path) -> dict[str, list[float]]:
    """The months in models/validation.json. Stops if the model of the season won, because then the average
    month of Tirana is not what the app should use."""
    scores = read_json(root / VALIDATION).get("season")
    if not scores:
        raise ValueError(f"{VALIDATION} has no scores of the season. Run: python -m ml.season")
    if any(scores["if_the_year_is_known"][target]["used"] != PATTERN for target in UNITS):
        raise ValueError("the model of the season beats the average month, and train.py cannot save it yet")
    return scores["pattern"]


def read_groups(root: Path) -> list[dict]:
    """The market groups in models/validation.json. Stops if others are recommended now, because the names in
    ml/clusters.py were chosen for these."""
    scores = read_json(root / VALIDATION).get("market")
    if not scores:
        raise ValueError(f"{VALIDATION} has no market groups. Run: python -m ml.clusters")
    chosen = "{}_{}".format(*CHOSEN)
    if scores["recommended"] != chosen:
        raise ValueError(
            f"{VALIDATION} recommends the groups {scores['recommended']}, but the names in ml/clusters.py "
            f"belong to {chosen}. Choose and name the groups again, as in task 52"
        )
    return scores["groups"]


def describe_sources(root: Path) -> tuple[str, list[dict]]:
    """The last day covered by the data, and each source with its rows as ml.load read them."""
    read = {entry["source"]: entry for entry in read_json(root / RAW_MANIFEST)}
    sources = []
    for source in read_json(root / SOURCES):
        entry = read.get(source["id"], {})
        if entry.get("snapshot_date") != source["last_month"] or "calendar" not in entry:
            raise ValueError(
                f"{RAW_MANIFEST} does not fit {SOURCES} for {source['id']}. Run: python -m ml.load"
            )
        sources.append(
            {
                "source": source["id"],
                "last_month": source["last_month"],
                "listings": entry["rows"],
                "calendar_months": entry["calendar"]["rows"],
            }
        )
    last_month = max(pd.Period(source["last_month"], "M") for source in sources)
    return last_month.end_time.date().isoformat(), sources


def code_version() -> str:
    """The commit of the code, with "-changed" if the code differs from it."""
    here = Path(__file__).resolve().parent

    def git(*words: str) -> str:
        return subprocess.run(
            ["git", *words], cwd=here, capture_output=True, text=True, check=True
        ).stdout.strip()

    try:
        return git("rev-parse", "HEAD") + "-changed" * bool(git("status", "--porcelain", "--", *CODE))
    except (OSError, subprocess.CalledProcessError):
        return "unknown"


def train_ranges(flats: pd.DataFrame, measured: dict[str, float], root: Path) -> RangeModel:
    """The ranges we measured. The flats need the first predictions of step 1. Behind the errors, every
    choice is made again without the fold of the flat, as in ranges_of_the_app() and incomes_of_the_app()."""
    percentiles, candidates = train_percentiles(root), versions(root)
    predict = {target: settle_again(candidates[target][version]) for target, version in SHIPPED.items()}
    widen_by = {
        target: learn_widening(flats, distances(flats, percentiles[target], target), predict[target], target)
        for target in SHIPPED
    }
    for target, number in widen_by.items():
        if abs(number - measured[target]) > ROUNDING:
            raise ValueError(
                f"the ranges for {target} would be widened by {number:.4f}, but {VALIDATION} says "
                f"{measured[target]}. The data, the settings or the code have changed since the scores. "
                "Run: python -m ml.ranges and python -m ml.income"
            )
    errors = held_back_errors(flats, predict["rate"], predict["nights"])
    return RangeModel(percentiles, widen_by, errors.reset_index(drop=True))


def train_months(flats: pd.DataFrame, measured: dict[str, list[float]], root: Path) -> SeasonModel:
    """The months we measured. The flats need the first predictions of step 1."""
    pattern, errors = train_season(flats, root)
    for target, found in rounded(pattern).items():
        if not np.allclose(found, measured[target], rtol=0, atol=ROUNDING):
            raise ValueError(
                f"the months for {target} differ from those in {VALIDATION}. The data or the code have "
                "changed since the scores. Run: python -m ml.season"
            )
    return SeasonModel(pattern, errors)


def train_groups(flats: pd.DataFrame, measured: list[dict], root: Path) -> MarketModel:
    """The market groups we measured and named. The flats are the tuning half."""
    groups, usual_rate, about, described = train_market(root)
    if described != measured:
        raise ValueError(
            f"the market groups differ from those in {VALIDATION}. The data or the code have changed since "
            "the scores. Run: python -m ml.clusters, and check that the names still fit"
        )
    return MarketModel(groups, usual_rate, float(flats["distance_relative"].min()), about)


def train(root: Path = Path(".")) -> dict:
    """Train everything, then save it. The manifest comes last, so it never describes half a set."""
    option, measured, months = read_option(root), read_measured(root), read_pattern(root)
    groups = read_groups(root)
    data_date, sources = describe_sources(root)
    code = code_version()

    step_1, step_1_nights = train_price(root), train_nights(root)
    flats = add_step_1_nights(add_step_1(load_tuning(root), step_1), step_1_nights)
    correction = fit_rate(flats, option)
    first = step_1[option["step_1"]]
    models = {
        "price": PriceModel(
            step_1={name: step_1[name] for name in sorted({"europe", option["step_1"]})},
            correction=correction,
            option=option,
            baseline=baseline_medians(flats),
            averages=averages_of(first, correction, option, flats),
            typical_km=typical_km(flats),
        ),
        "nights": NightsModel(step_1_nights["europe"], nights_level(flats)),
        "ranges": train_ranges(flats, measured, root),
        "season": train_months(flats, months, root),
        "groups": train_groups(flats, groups, root),
    }
    hex_table, dots = build_map_tables(root, models["price"].typical_km)

    (root / MODELS).mkdir(parents=True, exist_ok=True)
    for name, file in FILES.items():
        joblib.dump(models[name], root / MODELS / file, compress=3)
    hex_table.to_parquet(root / MODELS / HEX_TABLE, index=False)
    dots.to_parquet(root / MODELS / DOTS, index=False)
    fingerprints = {file: hashlib.sha256((root / MODELS / file).read_bytes()).hexdigest() for file in SAVED}
    manifest = {
        "data_date": data_date,
        "sources": sources,
        "code_version": code,
        "scikit_learn_version": sklearn.__version__,
        "sha256": fingerprints,
    }
    (root / MANIFEST).write_text(json.dumps(manifest, indent=2) + "\n", encoding="utf-8")
    return manifest


def main() -> None:
    try:
        manifest = train()
    except ValueError as error:
        sys.exit(f"Nothing was saved: {error}")
    print(json.dumps(manifest, indent=2))


if __name__ == "__main__":
    main()
