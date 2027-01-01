"""Step 2: a small correction on top of the step 1 models, learned from the tuning half only. Compare the
baseline, Tirana only, other cities without tuning and other cities with tuning.

The correction is a Ridge model of what step 1 leaves over, on the log scale. Its constant is the price level
of Tirana. Which inputs it gets, how strongly it is held back and whether step 1 learned from all of Europe or
from similar cities is chosen with folds of whole H3 cells. To score it, that choice is made again inside each
fold, so no flat has a say in the model that predicts it. Tirana only is chosen and scored in the same way,
from the same number of options.

Nights go the same way, in shares of a year instead of logarithms, with at most two slopes. Every flat counts
as a new one, without a real price, so step 1 gets a price ratio of 1. The errors with real price ratios are
saved beside it, only to show how flattering they would be. For nights there is one more version, which
corrects only the level. It was added after the results of the others were known.

An error in percent rewards a guess that is a little too low. The baseline does not use that, so beside the
scores there is a second comparison, in which each version is multiplied by one number that does. It shows how
much of the gain is left. The number is not used in the app.

Input: the step 1 models, the tuning half, and the typical price and nights of the other cities.
Output: the fitted corrections, their settings in ml/best_params.json, and the four versions with their errors
in models/validation.json.
"""

import json
from collections.abc import Callable
from pathlib import Path
from typing import NamedTuple

import numpy as np
import pandas as pd
from sklearn.pipeline import Pipeline

from ml.baseline import FOLDS, cell_folds, held_back_baseline, predict_baseline, save_scores
from ml.contract import CURRENCY
from ml.europe import (
    BEST_PARAMS,
    add_price,
    city_of,
    load_versions,
    predict_relative_nights,
    predict_relative_rate,
    read_inputs,
    train_nights,
    train_price,
)
from ml.features import FEATURE_LIST, ROOMS
from ml.pipelines import build_pipeline
from ml.split import DISTANCE_ZONES, load_tuning

SEED = 42
DRAWS = 1000
ALPHAS = [1, 10, 100, 1000, 10000]  # the same as for Ridge in step 1
INTERVAL = ["value", "low", "high"]
NUMBERS = np.arange(70, 121) / 100  # what a version may be multiplied by in the second comparison
STEP_1 = {"europe": "step_1_europe", "similar": "step_1_similar"}
STEP_1_NIGHTS = {"europe": "step_1_nights_europe", "similar": "step_1_nights_similar"}


def add_step_1(flats: pd.DataFrame, models: dict[str, Pipeline]) -> pd.DataFrame:
    """The flats with the first prediction of each step 1 model, the logarithm of the relative rate."""
    first = {STEP_1[name]: np.log(predict_relative_rate(model, flats)) for name, model in models.items()}
    return flats.assign(**first)


def add_step_1_nights(
    flats: pd.DataFrame, models: dict[str, Pipeline], ratio: pd.Series | float = 1.0
) -> pd.DataFrame:
    """The flats with the first prediction of nights of each step 1 model, relative to a typical flat. It
    needs the first prediction of the price. The ratio is the real price divided by the predicted one."""
    first = {}
    for name, model in models.items():
        with_price = add_price(flats, np.exp(flats[STEP_1[name]]), ratio)
        first[STEP_1_NIGHTS[name]] = predict_relative_nights(model, with_price)
    return flats.assign(**first)


def location_options(root: Path = Path(".")) -> list[dict]:
    """With or without the rent level of the zone, with or without nearby places. The simplest comes first."""
    tirana_only = json.loads((root / FEATURE_LIST).read_text(encoding="utf-8"))["tirana_only"]
    places = [name for name in tirana_only if name.startswith("places_")]
    return [
        {"zone_rent_level": rent, "nearby_places": near, "inputs": ["zone_rent_level"] * rent + places * near}
        for rent in (False, True)
        for near in (False, True)
    ]


def tuned_options(root: Path = Path(".")) -> list[dict]:
    """The options for other cities with tuning: which cities, and which inputs for the correction."""
    return [
        {**place, "step_1": version, "inputs": [column, "distance_km", *place["inputs"]]}
        for version, column in STEP_1.items()
        for place in location_options(root)
    ]


def tuned_nights_options() -> list[dict]:
    """The options for nights from other cities with tuning: which cities, and at most two slopes. A strongly
    held back Ridge model has no slopes at all, so correcting only the level is always among them."""
    slopes = [["step_1"], ["step_1", "distance_km"], ["step_1", "zone_rent_level"]]
    slopes.append(["distance_km", "zone_rent_level"])
    return [
        {
            "slopes": names,
            "step_1": version,
            "inputs": [column if name == "step_1" else name for name in names],
        }
        for version, column in STEP_1_NIGHTS.items()
        for names in slopes
    ]


def tirana_only_options(root: Path = Path(".")) -> list[dict]:
    """The options for Tirana only: rooms and distance, or everything step 1 also knows about a flat."""
    details = {"rooms": [*ROOMS, "distance_km"], "all": read_inputs(root)}
    return [
        {**place, "details": name, "inputs": [*inputs, *place["inputs"]]}
        for name, inputs in details.items()
        for place in location_options(root)
    ]


def first_prediction(
    flats: pd.DataFrame, option: dict, columns: dict[str, str] = STEP_1
) -> pd.Series | float:
    """Where the Ridge model starts: at step 1, or at zero for Tirana only."""
    return flats[columns[option["step_1"]]] if "step_1" in option else 0.0


def fit_rate(flats: pd.DataFrame, option: dict) -> Pipeline:
    """A Ridge model of the logarithm of the rate in dollars, minus the first prediction."""
    left_over = np.log(flats["rate_usd"]) - first_prediction(flats, option)
    return build_pipeline("ridge", {"alpha": option["alpha"]}, option["inputs"]).fit(flats, left_over)


def predict_rate(pipeline: Pipeline, flats: pd.DataFrame, option: dict) -> pd.Series:
    """The rate in dollars: the first prediction with the correction on top."""
    return np.exp(first_prediction(flats, option) + pd.Series(pipeline.predict(flats), index=flats.index))


def percent_off(flats: pd.DataFrame, predicted: pd.Series) -> pd.Series:
    """How far off each prediction is, up or down, in percent of the real rate."""
    return (predicted / flats["rate_usd"] - 1).abs() * 100


def fit_nights(flats: pd.DataFrame, option: dict) -> Pipeline:
    """A Ridge model of the share of nights, minus the first prediction."""
    left_over = flats["nights_share"] - first_prediction(flats, option, STEP_1_NIGHTS)
    return build_pipeline("ridge", {"alpha": option["alpha"]}, option["inputs"]).fit(flats, left_over)


def predict_nights(pipeline: Pipeline, flats: pd.DataFrame, option: dict) -> pd.Series:
    """The share of nights, from 0 to 1: the first prediction with the correction on top."""
    corrected = first_prediction(flats, option, STEP_1_NIGHTS) + pipeline.predict(flats)
    return pd.Series(corrected, index=flats.index).clip(0, 1)


def points_off(flats: pd.DataFrame, predicted: pd.Series) -> pd.Series:
    """How far off each prediction is, up or down, in percentage points of a year."""
    return (predicted - flats["nights_share"]).abs() * 100


class Target(NamedTuple):
    """What step 2 needs to know about the rate or the nights."""

    fit: Callable
    predict: Callable
    off: Callable
    error: str


RATE = Target(fit_rate, predict_rate, percent_off, "error_percent")
NIGHTS = Target(fit_nights, predict_nights, points_off, "error_points")


def choose(flats: pd.DataFrame, options: list[dict], target: Target = RATE) -> tuple[dict, list[dict]]:
    """The option with the lowest error on held-back cells, and every option with its best alpha and error.
    In a tie the first one wins, which is the simplest."""
    folds = cell_folds(flats)
    tried = []
    for option in options:
        errors = {}
        for alpha in ALPHAS:
            candidate = {**option, "alpha": alpha}
            parts = [
                target.predict(target.fit(flats[folds != fold], candidate), flats[folds == fold], candidate)
                for fold in range(FOLDS)
            ]
            errors[alpha] = float(target.off(flats, pd.concat(parts).loc[flats.index]).mean())
        alpha = min(errors, key=errors.get)
        tried.append({**option, "alpha": alpha, target.error: errors[alpha]})
    best = min(tried, key=lambda option: option[target.error])
    return {name: value for name, value in best.items() if name != target.error}, tried


def held_back(flats: pd.DataFrame, options: list[dict], target: Target) -> pd.Series:
    """The prediction for each flat. The option is chosen and fitted on the other folds only."""
    folds = cell_folds(flats)
    parts = []
    for fold in range(FOLDS):
        known = flats[folds != fold]
        option, _ = choose(known, options, target)
        parts.append(target.predict(target.fit(known, option), flats[folds == fold], option))
    return pd.concat(parts).loc[flats.index]


# Predicts the unseen flats after learning from the known ones.
Predict = Callable[[pd.DataFrame, pd.DataFrame], pd.Series]
# Makes every choice of a version on the known flats, and returns how it then predicts.
Settle = Callable[[pd.DataFrame], Predict]


def settle_options(options: list[dict], target: Target) -> Settle:
    """A version that has to choose among options."""

    def settle(known: pd.DataFrame) -> Predict:
        option, _ = choose(known, options, target)
        return lambda known, unseen: target.predict(target.fit(known, option), unseen, option)

    return settle


def rate_versions(root: Path = Path(".")) -> dict[str, Settle]:
    """The versions of the rate that learn from Tirana. The baseline has nothing to choose."""
    return {
        "baseline": lambda _: lambda known, unseen: predict_baseline(known, unseen)["rate_usd"],
        "tirana_only": settle_options(tirana_only_options(root), RATE),
        "other_cities_tuned": settle_options(tuned_options(root), RATE),
    }


def best_number(real: pd.Series, predicted: pd.Series) -> float:
    """The number that gives the lowest error in percent when every prediction is multiplied by it."""
    errors = [(predicted * number / real - 1).abs().mean() for number in NUMBERS]
    return float(NUMBERS[np.argmin(errors)])


def times_number(known: pd.DataFrame, unseen: pd.DataFrame, settle: Settle) -> pd.Series:
    """The rate of the unseen flats, multiplied by one number that suits the known ones. As in
    held_back_ranges() of ml/ranges.py, the choices of a version are made once on the known flats."""
    predict, inner = settle(known), cell_folds(known)
    first = [predict(known[inner != part], known[inner == part]) for part in range(FOLDS)]
    return predict(known, unseen) * best_number(known["rate_usd"], pd.concat(first).loc[known.index])


def held_back_times_number(flats: pd.DataFrame, settle: Settle) -> pd.Series:
    """The rate of each flat, multiplied by one number. The fold of a flat has no say in either."""
    folds = cell_folds(flats)
    parts = [times_number(flats[folds != fold], flats[folds == fold], settle) for fold in range(FOLDS)]
    return pd.concat(parts).loc[flats.index]


def held_back_rate(flats: pd.DataFrame, options: list[dict]) -> pd.Series:
    """The rate of each flat in dollars, from models that have not seen it."""
    return held_back(flats, options, RATE)


def held_back_nights(flats: pd.DataFrame, options: list[dict]) -> pd.Series:
    """The share of nights of each flat, from models that have not seen it."""
    return held_back(flats, options, NIGHTS)


def nights_level(known: pd.DataFrame, version: str = "europe") -> float:
    """One number for Tirana: the average of what step 1 leaves over in the known flats."""
    return float((known["nights_share"] - known[STEP_1_NIGHTS[version]]).mean())


def add_level(flats: pd.DataFrame, level: float, version: str = "europe") -> pd.Series:
    """The share of nights, from 0 to 1: step 1 plus the level of Tirana."""
    return (flats[STEP_1_NIGHTS[version]] + level).clip(0, 1)


def predict_level(known: pd.DataFrame, flats: pd.DataFrame, version: str = "europe") -> pd.Series:
    """The share of nights: step 1 plus the level of Tirana in the known flats. There is nothing to choose.
    Europe did better than similar cities in step 1."""
    return add_level(flats, nights_level(known, version), version)


def held_back_level(flats: pd.DataFrame, version: str = "europe") -> pd.Series:
    """The share of nights of each flat, with a level that comes from the other folds."""
    folds = cell_folds(flats)
    parts = [predict_level(flats[folds != fold], flats[folds == fold], version) for fold in range(FOLDS)]
    return pd.concat(parts).loc[flats.index]


def typical_city(flats: pd.DataFrame, column: str) -> float:
    """What is typical in the other cities: the median city, by the median flat of each."""
    return float(flats[column].astype("float64").groupby(city_of(flats)).median().median())


def typical_rate(flats: pd.DataFrame) -> float:
    """The typical rate of the other cities in dollars."""
    return typical_city(flats, "rate_usd")


def draw_cells(flats: pd.DataFrame) -> np.ndarray:
    """How often each flat counts in each draw. Whole cells are drawn again, as many as there are."""
    codes, cells = pd.factorize(flats["cell"], sort=True)
    drawn = np.random.default_rng(SEED).integers(0, len(cells), (DRAWS, len(cells)))
    times = np.stack([np.bincount(draw, minlength=len(cells)) for draw in drawn])
    return times[:, codes]


def with_interval(values: pd.Series, draws: np.ndarray) -> dict[str, float]:
    """The average over all flats, and the 95% interval of that average over the draws."""
    averages = draws @ values.to_numpy(dtype=float) / draws.sum(axis=1)
    numbers = [values.mean(), *np.percentile(averages, [2.5, 97.5])]
    return {name: round(float(number), 2) for name, number in zip(INTERVAL, numbers, strict=True)}


def score_versions(flats: pd.DataFrame, predicted: dict[str, pd.Series], eur_per_usd: float) -> dict:
    """The errors of the rate of each version, in euros and in percent."""
    off = {
        name: pd.DataFrame(
            {
                "rate_error_eur": (rate - flats["rate_usd"]).abs() * eur_per_usd,
                "rate_error_percent": percent_off(flats, rate),
            }
        )
        for name, rate in predicted.items()
    }
    return score_errors(flats, off)


def score_nights(flats: pd.DataFrame, predicted: dict[str, pd.Series]) -> dict:
    """The errors of the nights of each version, in percentage points."""
    off = {
        name: pd.DataFrame({"nights_error_points": points_off(flats, share)})
        for name, share in predicted.items()
    }
    return score_errors(flats, off)


def gains_over(off: dict[str, pd.DataFrame], better: str, draws: np.ndarray) -> dict:
    """The error of each other version minus the error of this one."""
    return {
        name: {kind: with_interval(errors[kind] - off[better][kind], draws) for kind in errors}
        for name, errors in off.items()
        if name != better
    }


def score_errors(flats: pd.DataFrame, off: dict[str, pd.DataFrame]) -> dict:
    """The errors of each version on the same flats and the same draws, and what tuning gains over the
    others. A gain is the error of the other version minus the error with tuning."""
    draws = draw_cells(flats)
    versions = {}
    for name, errors in off.items():
        zones = {}
        for zone in DISTANCE_ZONES:
            here = errors[flats["distance_zone"] == zone]
            zones[zone] = {"flats": len(here), **here.mean().astype(float).round(2).to_dict()}
        versions[name] = {**{kind: with_interval(errors[kind], draws) for kind in errors}, "zones": zones}
    scores = {"versions": versions, "gain_of_tuning_over": gains_over(off, "other_cities_tuned", draws)}
    if "other_cities_level" in off:
        scores["gain_of_level_over"] = gains_over(off, "other_cities_level", draws)
    return scores


def choose_all(
    flats: pd.DataFrame, options: dict[str, list[dict]], target: Target
) -> tuple[dict[str, dict], dict[str, list[dict]]]:
    """For each version, the option chosen on the whole tuning half, and all that were tried."""
    chosen, tried = {}, {}
    for name, candidates in options.items():
        chosen[name], results = choose(flats, candidates, target)
        tried[name] = [
            {key: value for key, value in result.items() if key != "inputs"}
            | {target.error: round(result[target.error], 2)}
            for result in results
        ]
    return chosen, tried


def save_settings(root: Path, name: str, chosen: dict) -> None:
    """Write the chosen options under their name in ml/best_params.json. The others stay."""
    path = root / BEST_PARAMS
    settings = json.loads(path.read_text(encoding="utf-8"))
    path.write_text(json.dumps({**settings, name: chosen}, indent=2) + "\n", encoding="utf-8")


def compare_versions(root: Path = Path(".")) -> dict:
    """Score the four versions of the price on the tuning half, other cities without tuning also for similar
    cities only.
    Save the scores, and the chosen settings for training."""
    flats = add_step_1(load_tuning(root), train_price(root))
    typical = {name: typical_rate(others) for name, others in load_versions(root).items()}
    eur_per_usd = json.loads((root / CURRENCY).read_text(encoding="utf-8"))["eur_per_usd"]
    options = {"tirana_only": tirana_only_options(root), "other_cities_tuned": tuned_options(root)}
    predicted = {
        "baseline": held_back_baseline(flats)["rate_usd"],
        "tirana_only": held_back_rate(flats, options["tirana_only"]),
        # All of Europe, because it did better than similar cities in step 1. Tirana had no say in that.
        "other_cities": np.exp(flats[STEP_1["europe"]]) * typical["europe"],
        "other_cities_similar": np.exp(flats[STEP_1["similar"]]) * typical["similar"],
        "other_cities_tuned": held_back_rate(flats, options["other_cities_tuned"]),
    }
    fairer = {name: held_back_times_number(flats, settle) for name, settle in rate_versions(root).items()}
    chosen, tried = choose_all(flats, options, RATE)
    scores = {
        "flats": len(flats),
        "cells": int(flats["cell"].nunique()),
        "folds": FOLDS,
        "typical_rate_other_cities_eur": {
            name: round(rate * eur_per_usd, 2) for name, rate in typical.items()
        },
        **score_versions(flats, predicted, eur_per_usd),
        "times_one_number": score_versions(flats, fairer, eur_per_usd),
        "tried": tried,
    }
    save_settings(root, "price_tirana", chosen)
    save_scores(root, "price_tirana", scores)
    return scores


def nights_versions(
    flats: pd.DataFrame, typical: dict[str, float], options: dict[str, list[dict]]
) -> dict[str, pd.Series]:
    """The share of nights of each flat in every version that uses step 1."""
    return {
        "other_cities": (flats[STEP_1_NIGHTS["europe"]] + typical["europe"]).clip(0, 1),
        "other_cities_similar": (flats[STEP_1_NIGHTS["similar"]] + typical["similar"]).clip(0, 1),
        "other_cities_tuned": held_back_nights(flats, options["other_cities_tuned"]),
        "other_cities_level": held_back_level(flats),
    }


def compare_nights(root: Path = Path(".")) -> dict:
    """Score the same versions for nights, with every flat as a new one. Beside it, only as a warning, the
    errors with the real price divided by the price that the tuned price model predicts for a held-back flat.
    Save the scores, and the chosen settings for training."""
    priced = add_step_1(load_tuning(root), train_price(root))
    models = train_nights(root)
    flats = add_step_1_nights(priced, models)
    real_ratio = priced["rate_usd"] / held_back_rate(priced, tuned_options(root))
    typical = {name: typical_city(others, "nights_share") for name, others in load_versions(root).items()}
    options = {"tirana_only": tirana_only_options(root), "other_cities_tuned": tuned_nights_options()}
    predicted = {
        "baseline": held_back_baseline(flats)["nights_share"],
        "tirana_only": held_back_nights(flats, options["tirana_only"]),
        **nights_versions(flats, typical, options),
    }
    flattered = nights_versions(add_step_1_nights(priced, models, real_ratio), typical, options)
    chosen, tried = choose_all(flats, options, NIGHTS)
    scores = {
        "flats": len(flats),
        "cells": int(flats["cell"].nunique()),
        "folds": FOLDS,
        "typical_nights_other_cities_percent": {
            name: round(share * 100, 1) for name, share in typical.items()
        },
        **score_nights(flats, predicted),
        "with_real_ratios": score_nights(flats, flattered)["versions"],
        "tried": tried,
    }
    save_settings(root, "nights_tirana", chosen)
    save_scores(root, "nights_tirana", scores)
    return scores


def print_scores(result: dict) -> None:
    for version, version_scores in result["versions"].items():
        print(version, {name: value for name, value in version_scores.items() if name != "zones"})
        print("  ", version_scores["zones"])
    for version, gain in result["gain_of_tuning_over"].items():
        print("gain of tuning over", version, gain)
    for version, gain in result.get("gain_of_level_over", {}).items():
        print("gain of the level only over", version, gain)
    fairer = result.get("times_one_number", {"versions": {}, "gain_of_tuning_over": {}})
    for version, version_scores in fairer["versions"].items():
        print("times one number", version, version_scores["rate_error_percent"])
    for version, gain in fairer["gain_of_tuning_over"].items():
        print("times one number, gain of tuning over", version, gain)
    for version, version_scores in result.get("with_real_ratios", {}).items():
        print("with real price ratios", version, version_scores["nights_error_points"])
    for version, tries in result["tried"].items():
        print(version, *tries, sep="\n  ")


if __name__ == "__main__":
    print_scores(compare_versions())
    print_scores(compare_nights())
