"""Predict low, likely and high for rate and nights. Train the 10th and 90th percentile on the other cities,
then widen or narrow them with held-back errors of the tuning half until about 80% of real values fall
inside (conformalized quantile regression).

The other cities only say how far low and high lie from the first prediction of step 1. These two distances
are placed around the likely value, whichever version it comes from. One number for all flats, learned from
the tuning half, is then added to both. If it is below zero, the ranges become narrower. A distance never
goes below zero, so low, likely and high are always in order. The rate is handled on the log scale.

To measure how often a range holds, one fold is held back from everything: the choice of the version's
options, its fit and the number that widens the ranges. Otherwise the result would be 80% by construction.

Input: the flats of the other cities, and the tuning half with its folds.
Output: a low and a high value around each prediction, and the coverage in models/validation.json.
"""

import json
from collections.abc import Callable
from pathlib import Path

import numpy as np
import pandas as pd
from sklearn.pipeline import Pipeline

from ml.baseline import FOLDS, cell_folds, predict_baseline, save_scores
from ml.contract import CURRENCY
from ml.europe import (
    BEST_PARAMS,
    PRICE_INPUTS,
    add_held_back_price,
    add_price,
    fit_model,
    load_versions,
    read_inputs,
    relative_nights,
    relative_rate,
    train_nights,
    train_price,
)
from ml.split import DISTANCE_ZONES, load_tuning
from ml.tirana import (
    NIGHTS,
    RATE,
    STEP_1,
    STEP_1_NIGHTS,
    Target,
    add_step_1,
    add_step_1_nights,
    choose,
    draw_cells,
    predict_level,
    tuned_nights_options,
    tuned_options,
    with_interval,
)

AIM = 0.8  # the share of real values that should fall inside
PERCENTILES = {"low": 0.1, "high": 0.9}
QUANTILE_MODEL = (
    "hist_gradient_boosting"  # the best step 1 model for all of Europe, and it can do percentiles
)
FIRST = {"rate": STEP_1["europe"], "nights": STEP_1_NIGHTS["europe"]}

# Predicts the unseen flats after learning from the known ones.
Predict = Callable[[pd.DataFrame, pd.DataFrame], pd.Series]
# Makes every choice of a version on the known flats, and returns how it then predicts.
Settle = Callable[[pd.DataFrame], Predict]


def train_percentiles(root: Path = Path(".")) -> dict[str, dict[str, Pipeline]]:
    """The 10th and 90th percentile of rate and nights, relative to a typical flat of the same city, learned
    from all of Europe without Tirana. The settings are those of the step 1 models.

    For nights every flat counts as a new one, with a price ratio of 1. So the percentiles also cover what we
    cannot know: whether the owner will ask more or less than usual.
    """
    best = json.loads((root / BEST_PARAMS).read_text(encoding="utf-8"))
    inputs = read_inputs(root)
    flats = load_versions(root)["europe"]
    priced = add_held_back_price(flats, best["price"]["europe"], inputs)
    new = add_price(priced, priced["predicted_relative_rate"])
    learn_from = {
        "rate": ("price", flats, np.log(relative_rate(flats)), inputs),
        "nights": ("nights", new, relative_nights(new), [*inputs, *PRICE_INPUTS]),
    }
    models = {}
    for target, (name, known, values, columns) in learn_from.items():
        settings = best[name]["europe"]["settings"][QUANTILE_MODEL]
        models[target] = {
            end: fit_model(
                known, values, QUANTILE_MODEL, {**settings, "loss": "quantile", "quantile": share}, columns
            )
            for end, share in PERCENTILES.items()
        }
    return models


def distances(flats: pd.DataFrame, models: dict[str, Pipeline], target: str) -> pd.DataFrame:
    """How far the two percentiles lie below and above the first prediction. The flats need the columns of
    step 1. Below zero, a percentile is on the wrong side of the first prediction."""
    first = flats[FIRST[target]]
    if target == "nights":
        flats = add_price(flats, np.exp(flats[STEP_1["europe"]]))
    return pd.DataFrame(
        {
            "below": first - models["low"].predict(flats),
            "above": models["high"].predict(flats) - first,
        },
        index=flats.index,
    )


def make_range(likely: pd.Series, distance: pd.DataFrame, widen_by: pd.Series | float) -> pd.DataFrame:
    """Low, likely and high, always in order."""
    return pd.DataFrame(
        {
            "low": likely - (distance["below"] + widen_by).clip(lower=0),
            "likely": likely,
            "high": likely + (distance["above"] + widen_by).clip(lower=0),
        }
    )


def rate_range(likely: pd.Series, distance: pd.DataFrame, widen_by: pd.Series | float) -> pd.DataFrame:
    """The range around a rate, in the same currency. The distances are logarithms."""
    ends = np.exp(make_range(np.log(likely), distance, widen_by))
    # Exactly the prediction, without rounding from the logarithm, and still in order.
    return ends.assign(
        likely=likely, low=ends["low"].clip(upper=likely), high=ends["high"].clip(lower=likely)
    )


def nights_range(likely: pd.Series, distance: pd.DataFrame, widen_by: pd.Series | float) -> pd.DataFrame:
    """The range around a share of nights, from 0 to 1."""
    return make_range(likely, distance, widen_by).clip(0, 1)


RANGES = {"rate": rate_range, "nights": nights_range}
REAL = {"rate": "rate_usd", "nights": "nights_share"}


def outside_by(real: pd.Series, likely: pd.Series, distance: pd.DataFrame, target: str) -> pd.Series:
    """How far each real value lies outside its range before widening. Inside, it is below zero."""
    if target == "rate":
        real, likely = np.log(real), np.log(likely)
    return np.maximum(likely - distance["below"] - real, real - likely - distance["above"])


def find_widening(outside: pd.Series) -> float:
    """What to add to both distances so that 80% of these flats fall inside. The aim counts one flat more
    than there are, for the new flat, as the method asks."""
    needed = int(np.ceil(AIM * (len(outside) + 1)))
    if needed > len(outside):
        raise ValueError(f"{len(outside)} flats are too few for a range that holds for {AIM:.0%}")
    return float(np.sort(outside)[needed - 1])


def held_back(flats: pd.DataFrame, predict: Predict) -> pd.Series:
    """The prediction for each flat, learned from the other folds only."""
    folds = cell_folds(flats)
    parts = [predict(flats[folds != fold], flats[folds == fold]) for fold in range(FOLDS)]
    return pd.concat(parts).loc[flats.index]


def learn_widening(flats: pd.DataFrame, distance: pd.DataFrame, predict: Predict, target: str) -> float:
    """The number that widens the ranges, from the held-back errors of these flats."""
    likely = held_back(flats, predict)
    return find_widening(outside_by(flats[REAL[target]], likely, distance.loc[flats.index], target))


def held_back_ranges(
    flats: pd.DataFrame, distance: pd.DataFrame, settle: Settle, target: str
) -> tuple[pd.DataFrame, pd.DataFrame]:
    """The range of each flat, and the same before widening. The fold of a flat has no say in either.

    The choices of a version are made once on the known flats, and not again for each error behind the
    widening, because too few cells would be left. One cell holds nearly half of the tuning flats. Without it
    the widening is learned from few flats, so these ranges can be wider or narrower than those of the app.
    """
    folds = cell_folds(flats)
    widened, before = [], []
    for fold in range(FOLDS):
        known, unseen = flats[folds != fold], flats[folds == fold]
        predict = settle(known)
        widen_by = learn_widening(known, distance, predict, target)
        likely, around = predict(known, unseen), distance.loc[unseen.index]
        widened.append(RANGES[target](likely, around, widen_by))
        before.append(RANGES[target](likely, around, 0.0))
    return pd.concat(widened).loc[flats.index], pd.concat(before).loc[flats.index]


def ranges_of_the_app(
    flats: pd.DataFrame, distance: pd.DataFrame, settle: Settle, target: str
) -> tuple[float, pd.DataFrame, pd.DataFrame]:
    """The number that widens the ranges of the app, learned from all these flats, and the range it gives each
    flat. Then the same ranges widened without the errors of the flat's own fold, to measure how often they
    hold. That is less strict than held_back_ranges(), because the predictions behind the other errors have
    seen the fold. But the widening is learned from more flats, so it is closer to that of the app."""
    likely = held_back(flats, settle_again(settle))
    outside = outside_by(flats[REAL[target]], likely, distance, target)
    widen_by = find_widening(outside)
    folds = cell_folds(flats)
    without_own = folds.map({fold: find_widening(outside[folds != fold]) for fold in range(FOLDS)})
    make = RANGES[target]
    return widen_by, make(likely, distance, widen_by), make(likely, distance, without_own)


def settle_again(settle: Settle) -> Predict:
    """Makes every choice again on the known flats of each fold. So an unseen flat has no say at all."""
    return lambda known, unseen: settle(known)(known, unseen)


def settle_tuned(options: list[dict], target: Target) -> Settle:
    """Other cities with tuning."""

    def settle(known: pd.DataFrame) -> Predict:
        option, _ = choose(known, options, target)
        return lambda known, unseen: target.predict(target.fit(known, option), unseen, option)

    return settle


def versions(root: Path = Path(".")) -> dict[str, dict[str, Settle]]:
    """The versions that get a range: the tuned price, and for nights the three that task 39 decides on.
    The baseline and the one that corrects only the level have nothing to choose."""
    return {
        "rate": {"other_cities_tuned": settle_tuned(tuned_options(root), RATE)},
        "nights": {
            "baseline": lambda _: lambda known, unseen: predict_baseline(known, unseen)["nights_share"],
            "other_cities_level": lambda _: predict_level,
            "other_cities_tuned": settle_tuned(tuned_nights_options(), NIGHTS),
        },
    }


def is_inside(real: pd.Series, ranges: pd.DataFrame) -> pd.Series:
    return (real >= ranges["low"]) & (real <= ranges["high"])


def typical_width(ranges: pd.DataFrame, times: float) -> float:
    return round(float((ranges["high"] - ranges["low"]).median() * times), 1)


def score_ranges(real: pd.Series, ranges: pd.DataFrame, flats: pd.DataFrame) -> dict:
    """How many real values fall inside, in percent, with a 95% interval from drawing whole cells again."""
    inside = is_inside(real, ranges) * 100.0
    zones = {}
    for zone in DISTANCE_ZONES:
        here = inside[flats["distance_zone"] == zone]
        zones[zone] = {"flats": len(here), "coverage_percent": round(float(here.mean()), 1)}
    return {
        "coverage_percent": with_interval(inside, draw_cells(flats)),
        "below_the_range_percent": round(float((real < ranges["low"]).mean() * 100), 1),
        "above_the_range_percent": round(float((real > ranges["high"]).mean() * 100), 1),
        "zones": zones,
    }


def measure_coverage(root: Path = Path(".")) -> dict:
    """Score the ranges of each version on the tuning half, in a strict and in a less strict way, and save the
    result. Beside it, the number that widens the ranges of the app and how wide they are."""
    flats = add_step_1(load_tuning(root), train_price(root))
    flats = add_step_1_nights(flats, train_nights(root))
    models = train_percentiles(root)
    eur_per_usd = json.loads((root / CURRENCY).read_text(encoding="utf-8"))["eur_per_usd"]
    units = {"rate": ("eur", eur_per_usd), "nights": ("points", 100)}
    scores = {
        "aim_percent": AIM * 100,
        "flats": len(flats),
        "cells": int(flats["cell"].nunique()),
        "folds": FOLDS,
    }
    for target, candidates in versions(root).items():
        distance, real = distances(flats, models[target], target), flats[REAL[target]]
        unit, times = units[target]
        scores[target] = {}
        for name, settle in candidates.items():
            ranges, before = held_back_ranges(flats, distance, settle, target)
            widen_by, app, less_strict = ranges_of_the_app(flats, distance, settle, target)
            inside = is_inside(real, less_strict) * 100.0
            scores[target][name] = {
                **score_ranges(real, ranges, flats),
                "coverage_before_widening_percent": round(float(is_inside(real, before).mean() * 100), 1),
                f"typical_width_{unit}": typical_width(ranges, times),
                "less_strict_coverage_percent": with_interval(inside, draw_cells(flats)),
                f"typical_width_in_the_app_{unit}": typical_width(app, times),
                "widen_by": round(widen_by, 4),
            }
    save_scores(root, "ranges", scores)
    return scores


if __name__ == "__main__":
    result = measure_coverage()
    for range_target in RANGES:
        for version, version_scores in result[range_target].items():
            print(range_target, version)
            for score, value in version_scores.items():
                print(f"  {score}: {value}")
