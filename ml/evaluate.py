"""Score the four versions once on the test half, with 95% intervals from resampled H3 cells. Only this final
test script may open the test half. A dry run uses a tuning fold in its place. The test reports, it does
not choose.

The shipped version is scored with the saved files that the app loads. In the contract it is called
other_cities_tuned: the tuned price, and nights from step 1 with only the level of Tirana corrected, as chosen
in task 39. Nights with slopes too are scored beside it. The other versions learn from the tuning half here.
Nights always count as those of a new flat, with a price ratio of 1.

Before the test half opens, the saved models must give the same predictions as models trained again. In a dry
run one fold plays the test half, and every version, also the shipped one, learns from the other folds only.
Its numbers say nothing about our models. They only show that every part works.

Input: the saved models, the other cities, the tuning half, the scores in models/validation.json, and the test
half or a fold in its place.
Output: models/final_test.json, models/model_report.json and data/processed/quiz.json. A dry run writes the
same three files to downloads/dry_run/.
"""

import argparse
import json
import os
import sys
from collections.abc import Callable
from pathlib import Path
from typing import NamedTuple

import joblib
import numpy as np
import pandas as pd
from pydantic import ValidationError

from api.schemas import (
    POSITION_DECIMALS,
    Coverage,
    Estimate,
    Flat,
    LearnedFrom,
    Measures,
    ModelReport,
    PlainErrors,
    QuizAnswer,
    RoundedPin,
    SuspiciousCalendars,
    VersionResult,
    WorstFlat,
    ZoneResult,
)
from ml.baseline import VALIDATION, baseline_medians, cell_folds, predict_baseline
from ml.contract import CURRENCY, QUIZ
from ml.europe import BEST_PARAMS, city_of, load_versions, train_nights, train_price
from ml.features import AMENITY_COLUMNS, ROOMS, typical_km
from ml.income import PRICE_VERSION, held_back_errors, likely_income
from ml.predict import WrongModels, check_models, short_version
from ml.ranges import AIM, distances, learn_widening, score_ranges
from ml.reasons import averages_of
from ml.split import DISTANCE_ZONES, load_test, load_tuning
from ml.tirana import (
    NIGHTS,
    RATE,
    STEP_1,
    STEP_1_NIGHTS,
    add_step_1,
    add_step_1_nights,
    choose,
    draw_cells,
    fit_rate,
    gains_over,
    nights_level,
    percent_off,
    points_off,
    predict_level,
    predict_rate,
    rate_versions,
    score_errors,
    settle_options,
    times_number,
    tirana_only_options,
    tuned_nights_options,
    tuned_options,
    typical_city,
    typical_rate,
    with_interval,
)
from ml.trained import FILES, MODELS, NightsModel, PriceModel, RangeModel, predict_ranges
from ml.zones import km_to_each

FINAL_TEST = MODELS / "final_test.json"
REPORT = MODELS / "model_report.json"
DRY_RUN = Path("downloads/dry_run")

SEED = 42
WORST = 10
QUIZ_FLATS = 60
NEAR_KM = 0.2  # finding 5 of docs/leak-report.md
SHIPPED = PRICE_VERSION
VERSIONS = ["baseline", "tirana_only", "other_cities", SHIPPED]  # those of the contract
# The error that counts for the pass marks of task 19, and the share of real values the range should hold.
DECIDES = {"rate": "rate_error_percent", "nights": "nights_error_points"}
HOLDS_PERCENT = (70, 90)
# Each measure of the contract: its name here, and what it is divided by. The contract has shares.
MEASURES = {
    "rate_eur": ("rate_error_eur", 1),
    "rate_share": ("rate_error_percent", 100),
    "nights": ("nights_error_points", 100),
    "income_eur": ("income_error_eur", 1),
}
REAL = {"rate": "rate_usd", "nights": "nights_share", "income": "income_usd"}
LIMITS = [
    "Our Tirana flats are a sample, not the whole market.",
    "The real prices and nights are estimates by AirROI, not confirmed bookings.",
    "Hosts who gave up are missing, and every flat was booked for at least 10 nights, so a new flat can do "
    "worse.",
    "The data covers one year only.",
    "The model compares similar flats. It does not show what causes a price.",
]


class Refused(RuntimeError):
    """The final test may not run, or not now."""


class Shipped(NamedTuple):
    """The three models behind a prediction in the app."""

    price: PriceModel
    nights: NightsModel
    ranges: RangeModel


def read_json(path: Path) -> dict:
    return json.loads(path.read_text(encoding="utf-8"))


def load_shipped(root: Path) -> Shipped:
    """The saved files that the app loads. check_models() has to come first."""
    return Shipped(*(joblib.load(root / MODELS / FILES[name]) for name in Shipped._fields))


def check_shipped(shipped: Shipped, tuning: pd.DataFrame, root: Path) -> None:
    """Stops unless the saved models predict the same as the saved settings with today's code and data."""
    option = read_json(root / BEST_PARAMS)["price_tirana"][SHIPPED]
    again = {
        "rate": predict_rate(fit_rate(tuning, option), tuning, option),
        "nights": predict_level(tuning, tuning),
    }
    saved = predict_ranges(*shipped, tuning)
    for target, likely in again.items():
        if not np.allclose(saved[target]["likely"], likely, rtol=1e-6, atol=1e-6):
            raise WrongModels(
                f"the saved models predict another {target} than models trained again. The data, the "
                "settings or the code have changed since. Run: python train.py"
            )


def learn_shipped(
    known: pd.DataFrame, step_1: dict, step_1_nights: dict, percentiles: dict, root: Path
) -> Shipped:
    """The shipped version, learned from these flats only, for a dry run. As in held_back_ranges() of
    ml/ranges.py, its choices are made once, because too few cells are left to make them again."""
    option, _ = choose(known, tuned_options(root), RATE)
    predict = {
        "rate": lambda some, unseen: predict_rate(fit_rate(some, option), unseen, option),
        "nights": predict_level,
    }
    widen_by = {
        target: learn_widening(known, distances(known, percentiles[target], target), predict[target], target)
        for target in predict
    }
    correction = fit_rate(known, option)
    return Shipped(
        PriceModel(
            step_1={name: step_1[name] for name in sorted({"europe", option["step_1"]})},
            correction=correction,
            option=option,
            baseline=baseline_medians(known),
            averages=averages_of(step_1[option["step_1"]], correction, option, known),
            typical_km=typical_km(known),
        ),
        NightsModel(step_1_nights["europe"], nights_level(known)),
        RangeModel(percentiles, widen_by, held_back_errors(known, predict["rate"], predict["nights"])),
    )


def dry_run_halves(tuning: pd.DataFrame) -> tuple[pd.DataFrame, pd.DataFrame]:
    """The flats to learn from, and the fold that plays the test half. It needs flats in every distance zone,
    and enough for the list of the worst."""
    folds = cell_folds(tuning)
    for fold in range(folds.max() + 1):
        played = tuning[folds == fold]
        if len(played) >= WORST and set(played["distance_zone"]) == set(DISTANCE_ZONES):
            return tuning[folds != fold], played
    raise ValueError(f"no tuning fold has {WORST} flats and every distance zone, so none can play the test")


def open_test_half(root: Path) -> pd.DataFrame:
    """The only place that opens it. Afterwards it is locked again."""
    os.environ["FINAL_TEST"] = "1"
    try:
        return load_test(root)
    finally:
        del os.environ["FINAL_TEST"]


def predict_versions(
    known: pd.DataFrame, unseen: pd.DataFrame, shipped: dict[str, pd.DataFrame], others: dict, root: Path
) -> dict[str, tuple[pd.Series, pd.Series]]:
    """Rate in dollars and share of nights of each unseen flat, in the four versions and in two more that are
    only reported. Whatever a version learns or chooses, it does so on the known flats."""

    def best_of(options: list[dict], target) -> pd.Series:
        return settle_options(options, target)(known)(known, unseen)

    def untuned(version: str) -> tuple[pd.Series, pd.Series]:
        rate = np.exp(unseen[STEP_1[version]]) * typical_rate(others[version])
        level = typical_city(others[version], "nights_share")
        return rate, (unseen[STEP_1_NIGHTS[version]] + level).clip(0, 1)

    simple, only = predict_baseline(known, unseen), tirana_only_options(root)
    rate = shipped["rate"]["likely"]
    return {
        "baseline": (simple["rate_usd"], simple["nights_share"]),
        "tirana_only": (best_of(only, RATE), best_of(only, NIGHTS)),
        "other_cities": untuned("europe"),
        SHIPPED: (rate, shipped["nights"]["likely"]),
        "other_cities_similar": untuned("similar"),
        "nights_with_slopes": (rate, best_of(tuned_nights_options(), NIGHTS)),
    }


def errors_of(flats: pd.DataFrame, rate: pd.Series, nights: pd.Series, eur_per_usd: float) -> pd.DataFrame:
    """How far off each prediction is, up or down, one column per measure."""
    return pd.DataFrame(
        {
            "rate_error_eur": (rate - flats["rate_usd"]).abs() * eur_per_usd,
            "rate_error_percent": percent_off(flats, rate),
            "nights_error_points": points_off(flats, nights),
            "income_error_eur": (likely_income(rate, nights) - flats["income_usd"]).abs() * eur_per_usd,
        }
    ).astype("float64")


def score_zones(flats: pd.DataFrame, errors: pd.DataFrame) -> dict[str, dict]:
    """The errors in each distance zone. Only the cells of the zone are drawn again, so a zone with one cell
    has an interval without width."""
    zones = {}
    for zone in DISTANCE_ZONES:
        here = flats[flats["distance_zone"] == zone]
        draws = draw_cells(here)
        zones[zone] = {
            "flats": len(here),
            "cells": int(here["cell"].nunique()),
            **{kind: with_interval(errors.loc[here.index, kind], draws) for kind in errors},
        }
    return zones


def score_far(flats: pd.DataFrame, off: dict[str, pd.DataFrame], known: pd.DataFrame) -> dict:
    """The errors without the flats that stand close to a flat we learned from."""
    near = km_to_each(flats["lat"], flats["lng"], known).min(axis=1) < NEAR_KM
    far = flats[~near]
    counts = {"closer_than_km": NEAR_KM, "left_out": int(near.sum()), "flats": len(far)}
    if far.empty:
        return counts
    draws, left = draw_cells(far), {name: errors.loc[far.index] for name, errors in off.items()}
    versions = {
        name: {kind: with_interval(errors[kind], draws) for kind in errors} for name, errors in left.items()
    }
    return {**counts, "versions": versions, "gain_of_shipped_over": gains_over(left, SHIPPED, draws)}


def check_marks(scores: dict) -> dict[str, dict[str, bool]]:
    """The pass marks of task 19. They were decided on the tuning half. Here they are only reported."""
    marks = {}
    for target, kind in DECIDES.items():
        error = {name: scores["versions"][name][kind]["value"] for name in VERSIONS}
        gain = scores["gain_of_shipped_over"]["baseline"][kind]
        inside = scores["ranges"][target]["coverage_percent"]["value"]
        marks[target] = {
            "lower_error_than_baseline_and_tirana_only": error[SHIPPED]
            < min(error["baseline"], error["tirana_only"]),
            "interval_of_gain_over_baseline_above_zero": gain["low"] > 0,
            "range_holds_for_70_to_90_percent": HOLDS_PERCENT[0] <= inside <= HOLDS_PERCENT[1],
        }
    return marks


def score(
    flats: pd.DataFrame,
    predicted: dict[str, tuple[pd.Series, pd.Series]],
    ranges: dict[str, pd.DataFrame],
    known: pd.DataFrame,
    eur_per_usd: float,
) -> tuple[dict, pd.DataFrame]:
    """Every score of the test, and the errors of the shipped version per flat."""
    off = {name: errors_of(flats, *pair, eur_per_usd) for name, pair in predicted.items()}
    scored = score_errors(flats, off)
    scores = {
        "versions": scored["versions"],
        "gain_of_shipped_over": scored["gain_of_tuning_over"],
        "ranges": {
            "aim_percent": AIM * 100,
            **{
                target: score_ranges(flats[column].astype("float64"), ranges[target], flats)
                for target, column in REAL.items()
            },
        },
        "zones_of_shipped": score_zones(flats, off[SHIPPED]),
        "without_flats_near_known_ones": score_far(flats, off, known),
    }
    return {**scores, "pass_marks": check_marks(scores)}, off[SHIPPED]


def score_times_number(known: pd.DataFrame, unseen: pd.DataFrame, root: Path) -> dict:
    """The second comparison of task 38, for the error in percent: each version times one number that suits
    the flats it learned from. The app does not use the number."""
    off = {
        name: percent_off(unseen, times_number(known, unseen, settle)).rename("rate_error_percent").to_frame()
        for name, settle in rate_versions(root).items()
    }
    scored = score_errors(unseen, off)
    return {"versions": scored["versions"], "gain_of_shipped_over": scored["gain_of_tuning_over"]}


def known_or_none(value, kind: Callable = float):
    """Empty values become None, as the contract wants them."""
    return None if pd.isna(value) else kind(value)


def cents(value: float) -> float:
    return round(float(value), 2)


def euro_range(ends: pd.Series, times: float, decimals: int = 2) -> dict[str, float]:
    return {end: round(float(value * times), decimals) for end, value in ends.items()}


def describe_worst(
    flats: pd.DataFrame,
    errors: pd.DataFrame,
    ranges: dict[str, pd.DataFrame],
    baseline: pd.Series,
    eur_per_usd: float,
) -> list[dict]:
    """The flats with the largest price errors in percent, the worst first. What a person needs to find the
    reason, but no id and no position."""
    percent = errors["rate_error_percent"].sort_values(ascending=False, kind="stable").head(WORST)
    worst = []
    for number, off in percent.items():
        flat = flats.loc[number]
        worst.append(
            {
                "distance_zone": flat["distance_zone"],
                **{name: known_or_none(flat[name], int) for name in ("bedrooms", "guests", "beds")},
                "baths": known_or_none(flat["baths"]),
                "min_nights": known_or_none(flat["min_nights"], int),
                "cleaning_fee": known_or_none(flat["cleaning_fee_usd"] * eur_per_usd, cents),
                "amenities": [name.removeprefix("amenity_") for name in AMENITY_COLUMNS if flat[name] == 1],
                "rate_error_percent": round(float(off), 1),
                "real_rate": cents(flat["rate_usd"] * eur_per_usd),
                "predicted_rate": euro_range(ranges["rate"].loc[number], eur_per_usd),
                "baseline_rate": cents(baseline[number] * eur_per_usd),
                "real_nights": round(float(flat["nights_share"]), 4),
                "predicted_nights": euro_range(ranges["nights"].loc[number], 1, decimals=4),
            }
        )
    return worst


def as_the_form_has_it(flat: pd.Series, eur_per_usd: float) -> tuple[Flat, RoundedPin] | None:
    """The flat and its rounded position, or nothing if the form could not describe it."""
    amenities = flat[list(AMENITY_COLUMNS)]
    if amenities.isna().any():
        return None
    try:
        return (
            Flat(
                **{name: known_or_none(flat[name]) for name in (*ROOMS, "min_nights")},
                amenities=[name.removeprefix("amenity_") for name in amenities.index[amenities == 1]],
                professional_management=known_or_none(flat.get("professional_management"), bool),
                cleaning_fee=known_or_none(flat["cleaning_fee_usd"] * eur_per_usd, cents),
            ),
            RoundedPin(**{name: round(float(flat[name]), POSITION_DECIMALS) for name in ("lat", "lng")}),
        )
    except ValidationError:
        return None


def make_quiz(
    flats: pd.DataFrame, rate: pd.DataFrame, baseline: pd.Series, eur_per_usd: float, about: dict
) -> list[QuizAnswer]:
    """Up to 60 flats, drawn by chance from those the form can describe. Prices and errors have no say."""
    described = {number: as_the_form_has_it(flat, eur_per_usd) for number, flat in flats.iterrows()}
    fitting = [number for number, found in described.items() if found]
    drawn = np.random.default_rng(SEED).permutation(fitting)[:QUIZ_FLATS]
    return [
        QuizAnswer(
            **about,
            number=place,
            total=len(drawn),
            flat=described[number][0],
            pin=described[number][1],
            real_rate=cents(flats.loc[number, "rate_usd"] * eur_per_usd),
            predicted_rate=euro_range(rate.loc[number], eur_per_usd),
            baseline_rate=cents(baseline[number] * eur_per_usd),
        )
        for place, number in enumerate(drawn, start=1)
    ]


def estimate(found: dict[str, float], divide_by: float = 1) -> Estimate:
    return Estimate(**{name: round(value / divide_by, 4) for name, value in found.items()})


def measures(found: dict[str, dict]) -> Measures:
    """The four measures in the names and units of the contract."""
    return Measures(**{name: estimate(found[kind], by) for name, (kind, by) in MEASURES.items()})


def suspicious_calendars(root: Path) -> SuspiciousCalendars:
    """The comparison of task 54, which was made on the tuning half."""
    scores = read_json(root / VALIDATION)["suspicious"]["scores"]

    def plain(errors: dict[str, float]) -> PlainErrors:
        return PlainErrors(
            **{
                name: round(errors[kind] / by, 4)
                for name, (kind, by) in MEASURES.items()
                if name in PlainErrors.model_fields
            }
        )

    return SuspiciousCalendars(
        flats=scores["flats"],
        flagged=scores["flagged"],
        all_flats=plain(scores["all_flats"]),
        without_flagged=plain(scores["without_flagged"]),
    )


def make_report(result: dict, learned_from: LearnedFrom, root: Path, about: dict) -> ModelReport:
    """The same result in the shape of api/schemas.py, for the Accuracy page."""
    gains, zones = result["gain_of_shipped_over"], result["zones_of_shipped"]
    return ModelReport(
        **about,
        shipped=SHIPPED,
        versions=[
            VersionResult(version=name, errors=measures(result["versions"][name])) for name in VERSIONS
        ],
        gain_over_baseline=measures(gains["baseline"]),
        gain_over_tirana_only=measures(gains["tirana_only"]),
        coverage=Coverage(
            **{target: estimate(result["ranges"][target]["coverage_percent"], 100) for target in REAL}
        ),
        zones=[
            ZoneResult(distance_zone=zone, flats=zones[zone]["flats"], errors=measures(zones[zone]))
            for zone in DISTANCE_ZONES
        ],
        worst_flats=[
            WorstFlat(**{name: flat[name] for name in WorstFlat.model_fields})
            for flat in result["worst_flats"]
        ],
        suspicious_calendars=suspicious_calendars(root),
        learned_from=learned_from,
        test_flats=result["flats"],
        limits=[
            *LIMITS,
            f"The test flats stand in only {result['cells']} areas, so we are less sure than our intervals "
            "say.",
        ],
    )


def evaluate(root: Path = Path("."), final: bool = False, ask: Callable[[str], str] = input) -> dict:
    """Run the test and write its three files. Returns the result."""
    if final and (root / FINAL_TEST).exists():
        raise Refused(f"{FINAL_TEST} exists. The final test runs once, and it has run")

    manifest, saved = check_models(root), load_shipped(root)
    step_1, step_1_nights = train_price(root), train_nights(root)

    def add_first(flats: pd.DataFrame) -> pd.DataFrame:
        return add_step_1_nights(add_step_1(flats, step_1), step_1_nights)

    tuning, others = add_first(load_tuning(root)), load_versions(root)
    check_shipped(saved, tuning, root)
    if final:
        answer = ask("Every check passed, and the test half is still closed. It opens only once. Type YES: ")
        if answer.strip() != "YES":
            raise Refused("you did not type YES. The test half is still closed")
        known, unseen, shipped = tuning, add_first(open_test_half(root)), saved
    else:
        known, unseen = dry_run_halves(tuning)
        shipped = learn_shipped(known, step_1, step_1_nights, saved.ranges.percentiles, root)
    if set(known["cell"]) & set(unseen["cell"]):
        raise ValueError("a cell is in both halves")

    eur_per_usd = read_json(root / CURRENCY)["eur_per_usd"]
    ranges = predict_ranges(*shipped, unseen)
    predicted = predict_versions(known, unseen, ranges, others, root)
    baseline = predicted["baseline"][0]
    scores, errors = score(unseen, predicted, ranges, known, eur_per_usd)
    version = short_version(manifest["code_version"]) if final else "dry run"
    about = {"example": False, "model_version": version, "data_date": manifest["data_date"]}
    result = {
        "dry_run": not final,
        "model_version": version,
        "data_date": manifest["data_date"],
        "flats": len(unseen),
        "cells": int(unseen["cell"].nunique()),
        "flats_learned_from": len(known),
        **scores,
        "times_one_number": score_times_number(known, unseen, root),
        "worst_flats": describe_worst(unseen, errors, ranges, baseline, eur_per_usd),
    }
    learned_from = LearnedFrom(
        tirana_flats=len(known),
        other_city_flats=len(others["europe"]),
        other_cities=city_of(others["europe"]).nunique(),
    )
    report = make_report(result, learned_from, root, about)
    quiz = make_quiz(unseen, ranges["rate"], baseline, eur_per_usd, about)

    # Everything is ready before the first file is written. The one that locks the test comes last.
    contents = {
        QUIZ: [flat.model_dump(mode="json") for flat in quiz],
        REPORT: report.model_dump(mode="json"),
        FINAL_TEST: result,
    }
    texts = {
        path if final else DRY_RUN / path.name: json.dumps(content, indent=2, allow_nan=False) + "\n"
        for path, content in contents.items()
    }
    for path, text in texts.items():
        (root / path).parent.mkdir(parents=True, exist_ok=True)
        (root / path).write_text(text, encoding="utf-8")
    print_result(result, len(quiz), list(texts))
    return result


def print_result(result: dict, quiz_flats: int, written: list[Path]) -> None:
    def show(found: dict[str, float]) -> str:
        return f"{found['value']:.2f} ({found['low']:.2f} to {found['high']:.2f})"

    def table(rows: dict[str, dict]) -> str:
        kinds = [kind for kind, _ in MEASURES.values()]
        shown = {name: {kind: show(row[kind]) for kind in kinds if kind in row} for name, row in rows.items()}
        return pd.DataFrame(shown).T.to_string()

    if result["dry_run"]:
        print("DRY RUN. A fold of the tuning half plays the test half. These numbers are not our result.")
    print(
        f"{result['flats']} flats in {result['cells']} cells, learned from {result['flats_learned_from']} "
        f"flats. Shipped: {SHIPPED}. In brackets: 95% interval."
    )
    print("\nErrors\n" + table(result["versions"]))
    print("\nGain of the shipped version over\n" + table(result["gain_of_shipped_over"]))
    print("\nReal values inside the range, in percent")
    for target in REAL:
        print(f"  {target}: {show(result['ranges'][target]['coverage_percent'])}")
    zones = result["zones_of_shipped"]
    print("\nErrors of the shipped version per distance zone\n" + table(zones))
    for name, zone in zones.items():
        print(f"  {name}: flats {zone['flats']}, cells {zone['cells']}")
    far = result["without_flats_near_known_ones"]
    print(f"\nWithout the {far['left_out']} flats closer than {NEAR_KM * 1000:.0f} m to a known one")
    print(table({SHIPPED: far["versions"][SHIPPED]}) if "versions" in far else "  no flat is left")
    print("\nTimes one number, only a second comparison\n" + table(result["times_one_number"]["versions"]))
    print(table({"gain over " + n: g for n, g in result["times_one_number"]["gain_of_shipped_over"].items()}))
    print("\nPass marks of task 19, reported only")
    for target, marks in result["pass_marks"].items():
        print(f"  {target}: " + ", ".join(f"{mark} {'yes' if met else 'NO'}" for mark, met in marks.items()))
    print(f"\nThe {WORST} worst flats, in euros")
    columns = ["distance_zone", "bedrooms", "guests", "rate_error_percent", "real_rate", "baseline_rate"]
    worst = pd.DataFrame(result["worst_flats"])
    likely = [flat["likely"] for flat in worst["predicted_rate"]]
    print(worst[columns].assign(predicted_rate=likely).to_string(index=False))
    print(f"\nQuiz: {quiz_flats} flats")
    print("Written: " + ", ".join(path.as_posix() for path in written))


def main() -> None:
    parser = argparse.ArgumentParser(description="Score the four versions on flats no model has seen.")
    mode = parser.add_mutually_exclusive_group(required=True)
    mode.add_argument("--dry-run", action="store_true", help="a tuning fold plays the test half")
    mode.add_argument("--final", action="store_true", help="open the real test half, once")
    try:
        evaluate(final=parser.parse_args().final)
    except (Refused, WrongModels) as error:
        sys.exit(f"Nothing was written: {error}.")


if __name__ == "__main__":
    main()
