"""Combine price and nights into a yearly income range. Likely is rate times nights times 365. Low and high
come from paired price and nights errors of the same tuning flats, not from multiplying the two lows.

The errors of price and nights stay together as they occurred in one flat, so the income range contains
whatever link there is between them. A flat rarely has a very low price and very few nights at once, and
multiplying the two lows would act as if it always did. An error of the price is a logarithm, an error of the
nights a share of the year, both as in ml/ranges.py. We draw 1,000 pairs, apply
each to the prediction of a flat, and take the 10th and 90th percentile of the 1,000 incomes. Every flat gets
the same draws.

To measure how often a range holds, one fold is held back from everything: the choice of the versions'
options, their fit and the errors. Each version of nights that task 39 decides on is scored with the tuned
price.

Input: a flat's predicted rate and nights, and the held-back errors of the tuning half.
Output: low, likely and high yearly income, and the errors and the coverage in models/validation.json.
"""

import json
from pathlib import Path

import numpy as np
import pandas as pd

from ml.baseline import FOLDS, cell_folds, held_back_baseline, save_scores
from ml.contract import CURRENCY
from ml.europe import train_nights, train_price
from ml.ranges import (
    AIM,
    PERCENTILES,
    Predict,
    Settle,
    held_back,
    is_inside,
    score_ranges,
    settle_again,
    typical_width,
    versions,
)
from ml.split import DISTANCE_ZONES, load_tuning
from ml.tirana import add_step_1, add_step_1_nights, draw_cells, with_interval

SEED = 42
PAIRS = 1000
DAYS = 365
PRICE_VERSION = "other_cities_tuned"
NIGHTS_VERSION = "other_cities_level"  # what the app uses, chosen in task 39
SHOWN = 10


def likely_income(rate: pd.Series, nights: pd.Series) -> pd.Series:
    """Income per year, in the currency of the rate."""
    return rate * nights * DAYS


def paired_errors(flats: pd.DataFrame, rate: pd.Series, nights: pd.Series) -> pd.DataFrame:
    """How far the real price and the real nights of each flat lie from their predictions. One row is one
    pair. The predictions must come from folds that did not see the flat."""
    return pd.DataFrame(
        {"rate": np.log(flats["rate_usd"] / rate), "nights": flats["nights_share"] - nights},
        index=flats.index,
    ).astype("float64")


def income_range(rate: pd.Series, nights: pd.Series, errors: pd.DataFrame) -> pd.DataFrame:
    """Low, likely and high income per year, always in order, in the currency of the rate."""
    drawn = errors.to_numpy()[np.random.default_rng(SEED).integers(0, len(errors), PAIRS)]
    # One row per flat, one column per pair.
    rates = rate.to_numpy(dtype=float)[:, None] * np.exp(drawn[:, 0])
    shares = (nights.to_numpy(dtype=float)[:, None] + drawn[:, 1]).clip(0, 1)
    ends = np.quantile(rates * shares * DAYS, [PERCENTILES["low"], PERCENTILES["high"]], axis=1)
    likely = likely_income(rate, nights)
    return pd.DataFrame(
        {"low": np.minimum(ends[0], likely), "likely": likely, "high": np.maximum(ends[1], likely)},
        index=rate.index,
    )


def held_back_errors(flats: pd.DataFrame, predict_rate: Predict, predict_nights: Predict) -> pd.DataFrame:
    """The pair of errors of each flat, from folds that did not see it."""
    return paired_errors(flats, held_back(flats, predict_rate), held_back(flats, predict_nights))


def held_back_incomes(flats: pd.DataFrame, settle_rate: Settle, settle_nights: Settle) -> pd.DataFrame:
    """The income range of each flat. Its fold has no say in the prediction or in the errors. As in
    held_back_ranges() of ml/ranges.py, the choices of a version are made once on the known flats."""
    folds = cell_folds(flats)
    parts = []
    for fold in range(FOLDS):
        known, unseen = flats[folds != fold], flats[folds == fold]
        predict_rate, predict_nights = settle_rate(known), settle_nights(known)
        errors = held_back_errors(known, predict_rate, predict_nights)
        parts.append(income_range(predict_rate(known, unseen), predict_nights(known, unseen), errors))
    return pd.concat(parts).loc[flats.index]


def incomes_of_the_app(
    flats: pd.DataFrame, settle_rate: Settle, settle_nights: Settle
) -> tuple[pd.DataFrame, pd.DataFrame]:
    """The income range of each flat with the errors of all these flats, as in the app. Then the same without
    the errors of the flat's own fold, to measure how often it holds. That is less strict than
    held_back_incomes(), because the predictions behind the other errors have seen the fold. But it uses more
    errors, so it is closer to the app."""
    rate, nights = held_back(flats, settle_again(settle_rate)), held_back(flats, settle_again(settle_nights))
    errors = paired_errors(flats, rate, nights)
    folds = cell_folds(flats)
    parts = [
        income_range(rate[folds == fold], nights[folds == fold], errors[folds != fold])
        for fold in range(FOLDS)
    ]
    return income_range(rate, nights, errors), pd.concat(parts).loc[flats.index]


def score_errors(off: pd.Series, flats: pd.DataFrame, draws: np.ndarray) -> dict:
    """The average error in euros, up or down, overall and per distance zone."""
    zones = {}
    for zone in DISTANCE_ZONES:
        here = off[flats["distance_zone"] == zone]
        zones[zone] = {"flats": len(here), "income_error_eur": round(float(here.mean()), 2)}
    return {"income_error_eur": with_interval(off, draws), "zones": zones}


def measure_income(root: Path = Path(".")) -> tuple[dict, pd.DataFrame, dict[str, pd.DataFrame]]:
    """Score the income of each version of nights on the tuning half and save the result. Also returns the
    flats, and the held-back range of each flat in dollars for each version."""
    flats = add_step_1(load_tuning(root), train_price(root))
    flats = add_step_1_nights(flats, train_nights(root))
    eur_per_usd = json.loads((root / CURRENCY).read_text(encoding="utf-8"))["eur_per_usd"]
    real, draws = flats["income_usd"].astype("float64"), draw_cells(flats)

    def off(income: pd.Series) -> pd.Series:
        return (income - real).abs() * eur_per_usd

    simple = held_back_baseline(flats)
    baseline_off = off(likely_income(simple["rate_usd"], simple["nights_share"]))
    candidates = versions(root)
    settle_rate = candidates["rate"][PRICE_VERSION]
    scores, incomes = {}, {}
    for name, settle_nights in candidates["nights"].items():
        incomes[name] = held_back_incomes(flats, settle_rate, settle_nights)
        app, less_strict = incomes_of_the_app(flats, settle_rate, settle_nights)
        version_off = off(incomes[name]["likely"])
        coverage = score_ranges(real, incomes[name], flats)
        errors = score_errors(version_off, flats, draws)
        zones = {zone: {**errors["zones"][zone], **coverage["zones"][zone]} for zone in DISTANCE_ZONES}
        scores[name] = {
            **errors,
            "gain_over_baseline_eur": with_interval(baseline_off - version_off, draws),
            **coverage,
            "zones": zones,
            "typical_width_eur": typical_width(incomes[name], eur_per_usd),
            "less_strict_coverage_percent": with_interval(is_inside(real, less_strict) * 100.0, draws),
            "typical_width_in_the_app_eur": typical_width(app, eur_per_usd),
        }
    result = {
        "aim_percent": AIM * 100,
        "flats": len(flats),
        "cells": int(flats["cell"].nunique()),
        "folds": FOLDS,
        "pairs": PAIRS,
        "baseline": score_errors(baseline_off, flats, draws),
        "tuned_price_with_nights_from": scores,
    }
    save_scores(root, "income", result)
    return result, flats, incomes


def show_flats(flats: pd.DataFrame, income: pd.DataFrame, eur_per_usd: float) -> pd.DataFrame:
    """Ten flats from the lowest to the highest real income, the middle one of each tenth, in euros."""
    order = flats["income_usd"].astype("float64").sort_values(kind="stable").index
    chosen = order[((np.arange(SHOWN) + 0.5) * len(order) / SHOWN).astype(int)]
    shown = flats.loc[chosen, ["distance_zone", "bedrooms"]]
    euros = income.loc[chosen] * eur_per_usd
    shown["real"] = flats.loc[chosen, "income_usd"].astype("float64") * eur_per_usd
    shown[["low", "likely", "high"]] = euros
    shown["inside"] = is_inside(shown["real"], euros).map({True: "yes", False: "no"})
    return shown.reset_index(drop=True)


if __name__ == "__main__":
    scored, tuning, ranges = measure_income()
    print("baseline", scored["baseline"])
    for version, version_scores in scored["tuned_price_with_nights_from"].items():
        print("tuned price, nights from", version)
        for score, value in version_scores.items():
            print(f"  {score}: {value}")
    euros_per_dollar = json.loads(CURRENCY.read_text(encoding="utf-8"))["eur_per_usd"]
    for version in ranges:
        note = " (used in the app)" if version == NIGHTS_VERSION else ""
        print(f"\nTen tuning flats in euros per year, nights from {version}{note}")
        print(show_flats(tuning, ranges[version], euros_per_dollar).round(0).to_string(index=False))
