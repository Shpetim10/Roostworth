"""Step 2: a small correction on top of the step 1 models, learned from the tuning half only. Compare the
baseline, Tirana only, other cities without tuning and other cities with tuning.

The correction is a Ridge model of what step 1 leaves over, on the log scale. Its constant is the price level
of Tirana. Which inputs it gets, how strongly it is held back and whether step 1 learned from all of Europe or
from similar cities is chosen with folds of whole H3 cells. To score it, that choice is made again inside each
fold, so no flat has a say in the model that predicts it. Tirana only is chosen and scored in the same way,
from the same number of options.

Input: the step 1 models, the tuning half and the typical price of the other cities.
Output: the fitted correction, its settings in ml/best_params.json, and the four versions with their errors in
models/validation.json.
"""

import json
from pathlib import Path

import numpy as np
import pandas as pd
from sklearn.pipeline import Pipeline

from ml.baseline import FOLDS, cell_folds, held_back_baseline, save_scores
from ml.contract import CURRENCY
from ml.europe import (
    BEST_PARAMS,
    city_of,
    load_versions,
    predict_relative_rate,
    read_inputs,
    train_price,
)
from ml.features import FEATURE_LIST, ROOMS
from ml.pipelines import build_pipeline
from ml.split import DISTANCE_ZONES, load_tuning

SEED = 42
DRAWS = 1000
ALPHAS = [1, 10, 100, 1000, 10000]  # the same as for Ridge in step 1
INTERVAL = ["value", "low", "high"]
STEP_1 = {"europe": "step_1_europe", "similar": "step_1_similar"}


def add_step_1(flats: pd.DataFrame, models: dict[str, Pipeline]) -> pd.DataFrame:
    """The flats with the first prediction of each step 1 model, the logarithm of the relative rate."""
    first = {STEP_1[name]: np.log(predict_relative_rate(model, flats)) for name, model in models.items()}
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


def tirana_only_options(root: Path = Path(".")) -> list[dict]:
    """The options for Tirana only: rooms and distance, or everything step 1 also knows about a flat."""
    details = {"rooms": [*ROOMS, "distance_km"], "all": read_inputs(root)}
    return [
        {**place, "details": name, "inputs": [*inputs, *place["inputs"]]}
        for name, inputs in details.items()
        for place in location_options(root)
    ]


def first_prediction(flats: pd.DataFrame, option: dict) -> pd.Series | float:
    """Where the Ridge model starts: at step 1, or at zero for Tirana only."""
    return flats[STEP_1[option["step_1"]]] if "step_1" in option else 0.0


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


def choose(flats: pd.DataFrame, options: list[dict]) -> tuple[dict, list[dict]]:
    """The option with the lowest error on held-back cells, and every option with its best alpha and error.
    In a tie the first one wins, which is the simplest."""
    folds = cell_folds(flats)
    tried = []
    for option in options:
        errors = {}
        for alpha in ALPHAS:
            candidate = {**option, "alpha": alpha}
            parts = [
                predict_rate(fit_rate(flats[folds != fold], candidate), flats[folds == fold], candidate)
                for fold in range(FOLDS)
            ]
            errors[alpha] = float(percent_off(flats, pd.concat(parts).loc[flats.index]).mean())
        alpha = min(errors, key=errors.get)
        tried.append({**option, "alpha": alpha, "error_percent": errors[alpha]})
    best = min(tried, key=lambda option: option["error_percent"])
    return {name: value for name, value in best.items() if name != "error_percent"}, tried


def held_back_rate(flats: pd.DataFrame, options: list[dict]) -> pd.Series:
    """The rate of each flat in dollars. The option is chosen and fitted on the other folds only."""
    folds = cell_folds(flats)
    parts = []
    for fold in range(FOLDS):
        known = flats[folds != fold]
        option, _ = choose(known, options)
        parts.append(predict_rate(fit_rate(known, option), flats[folds == fold], option))
    return pd.concat(parts).loc[flats.index]


def typical_rate(flats: pd.DataFrame) -> float:
    """The typical rate of the other cities in dollars: the median city, by the median flat of each."""
    return float(flats["rate_usd"].astype("float64").groupby(city_of(flats)).median().median())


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
    """The errors of each version on the same flats and the same draws, and what tuning gains over the
    others. A gain is the error of the other version minus the error with tuning."""
    draws = draw_cells(flats)
    off = {
        name: pd.DataFrame(
            {
                "rate_error_eur": (rate - flats["rate_usd"]).abs() * eur_per_usd,
                "rate_error_percent": percent_off(flats, rate),
            }
        )
        for name, rate in predicted.items()
    }
    versions = {}
    for name, errors in off.items():
        zones = {}
        for zone in DISTANCE_ZONES:
            here = errors[flats["distance_zone"] == zone]
            zones[zone] = {"flats": len(here), **here.mean().astype(float).round(2).to_dict()}
        versions[name] = {**{kind: with_interval(errors[kind], draws) for kind in errors}, "zones": zones}
    tuned = off["other_cities_tuned"]
    gains = {
        name: {kind: with_interval(errors[kind] - tuned[kind], draws) for kind in errors}
        for name, errors in off.items()
        if name != "other_cities_tuned"
    }
    return {"versions": versions, "gain_of_tuning_over": gains}


def compare_versions(root: Path = Path(".")) -> dict:
    """Score the four versions on the tuning half, other cities without tuning also for similar cities only.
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
    chosen, tried = {}, {}
    for name, candidates in options.items():
        chosen[name], results = choose(flats, candidates)
        tried[name] = [
            {key: value for key, value in result.items() if key != "inputs"}
            | {"error_percent": round(result["error_percent"], 2)}
            for result in results
        ]
    scores = {
        "flats": len(flats),
        "cells": int(flats["cell"].nunique()),
        "folds": FOLDS,
        "typical_rate_other_cities_eur": {
            name: round(rate * eur_per_usd, 2) for name, rate in typical.items()
        },
        **score_versions(flats, predicted, eur_per_usd),
        "tried": tried,
    }
    path = root / BEST_PARAMS
    settings = json.loads(path.read_text(encoding="utf-8"))
    path.write_text(json.dumps({**settings, "price_tirana": chosen}, indent=2) + "\n", encoding="utf-8")
    save_scores(root, "price_tirana", scores)
    return scores


if __name__ == "__main__":
    result = compare_versions()
    for version, version_scores in result["versions"].items():
        print(version, {name: value for name, value in version_scores.items() if name != "zones"})
        print("  ", version_scores["zones"])
    for version, gain in result["gain_of_tuning_over"].items():
        print("gain of tuning over", version, gain)
    for version, tries in result["tried"].items():
        print(version, *tries, sep="\n  ")
