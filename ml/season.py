"""Divide the year of a flat into twelve months: the share of nights and the rate of each month, relative to
the flat's own yearly average. The pattern is Tirana's average month from the tuning half, the same for every
flat, because a model did not beat it.

That model learns from the city-break cities, with the month as one more input, and its level of each month
is then corrected with the tuning half. The comparison is made again by every run of this file. The rule was
set before the scores: the model is only used if the 95% interval of its gain lies entirely above zero.

The months are scaled so that they agree with the yearly figures: the average of their nights is the yearly
share, no month is above 100%, and their incomes add up to the yearly income.

The ranges come from held-back errors of the whole chain, yearly prediction and pattern together. Each tuning
flat gives twelve errors, and they stay together, so that a season of three months has a range of its own.

Input: the tuning half and the flats of the city-break cities with their calendars, and
data/reference/instat_nights.json for a comparison.
Output: low, likely and high nights, rate and income per month, and the scores in models/validation.json.
"""

import json
from pathlib import Path
from typing import NamedTuple

import numpy as np
import pandas as pd
from sklearn.pipeline import Pipeline

from ml.baseline import FOLDS, cell_folds, save_scores
from ml.contract import CURRENCY, last_months, read_table
from ml.europe import (
    city_folds,
    city_of,
    city_weights,
    fit_model,
    load_versions,
    read_inputs,
    train_nights,
    train_price,
)
from ml.income import NIGHTS_VERSION, PRICE_VERSION
from ml.load import CALENDAR, SOURCES
from ml.ranges import AIM, PERCENTILES, Predict, Settle, held_back, settle_again, versions
from ml.split import load_tuning
from ml.tirana import add_step_1, add_step_1_nights, draw_cells, with_interval

INSTAT = Path("data/reference/instat_nights.json")

MONTHS = range(1, 13)
DAYS = pd.Series([31, 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31], index=MONTHS)
SEASONS = {"winter": [12, 1, 2], "summer": [6, 7, 8]}
PATTERN = "tirana_pattern"
MODEL = "other_cities"
UNITS = {"nights": "error_points", "rate": "error_percent"}
SMALLEST = 0.01  # a month never falls below 1% of the average, so that it can still be scaled
# What the model may be. Ridge is left out: it adds up its inputs, so it would move every flat's season in the
# same way, and the correction for Tirana takes that away again.
CANDIDATES = [
    *(
        ("hist_gradient_boosting", {"max_iter": rounds, "min_samples_leaf": leaf})
        for rounds in (30, 100)
        for leaf in (50, 300)
    ),
    *(("random_forest", {"min_samples_leaf": leaf, "max_features": 0.33}) for leaf in (20, 100)),
]


class Months(NamedTuple):
    """One row per flat and one column per month, 1 to 12. The rate of a month without bookings is empty."""

    nights: pd.DataFrame
    rate: pd.DataFrame

    def of(self, flats: pd.DataFrame) -> "Months":
        """Only the rows of these flats."""
        return Months(self.nights.loc[flats.index], self.rate.loc[flats.index])


class Pattern(NamedTuple):
    """The twelve months as multiples of the yearly average: one row for all flats, or one row per flat."""

    nights: pd.Series | pd.DataFrame
    rate: pd.Series | pd.DataFrame


# The real months


def load_months(flats: pd.DataFrame, root: Path = Path(".")) -> Months:
    """The real months of these flats, from the source their yearly figures come from."""
    sources = json.loads((root / SOURCES).read_text(encoding="utf-8"))
    columns = ["source", "flat_id", "month", "revenue", "reserved_days", "vacant_days"]
    calendar = read_table(root / CALENDAR, columns)
    calendar = calendar[calendar["flat_id"].isin(flats["flat_id"])]
    calendar = calendar.merge(flats[["flat_id", "source"]], on=["flat_id", "source"])
    calendar = last_months(calendar, sources) if len(calendar) else calendar
    if len(calendar) != len(flats) * len(MONTHS):
        raise ValueError("a flat does not have 12 months in the calendar")
    calendar["month"] = pd.to_datetime(calendar["month"]).dt.month

    def table(name: str) -> pd.DataFrame:
        wide = calendar.pivot(index="flat_id", columns="month", values=name).astype("float64")
        return wide.loc[flats["flat_id"]].set_index(flats.index)

    booked, revenue = table("reserved_days"), table("revenue")
    nights = booked / (booked + table("vacant_days"))
    if not np.allclose((nights * DAYS).sum(axis=1) / DAYS.sum(), flats["nights_share"], atol=0.01):
        raise ValueError("the calendar does not fit the yearly nights of the flats")
    rate = revenue / booked.where(booked > 0)
    # The yearly rate already holds the factor for older Tirana prices, the calendar does not.
    factor = flats["rate_usd"] / (revenue.sum(axis=1) / booked.sum(axis=1))
    return Months(nights, rate.mul(factor, axis=0))


# From a pattern to twelve months


def spread_nights(year: pd.Series, pattern: pd.Series | pd.DataFrame) -> pd.DataFrame:
    """The share of nights of each month. A month that would be above 100% is full, and the other months take
    over what does not fit, until the average over the days of the year is the yearly share."""
    shape = np.broadcast_to(np.asarray(pattern, dtype=float), (len(year), len(MONTHS))).clip(SMALLEST)
    days, needed = DAYS.to_numpy(), year.to_numpy(dtype=float) * DAYS.sum()
    full = np.zeros(shape.shape, dtype=bool)
    for _ in MONTHS:  # each round fills at least one month more, or nothing changes
        room = np.where(full, 0, shape * days).sum(axis=1)
        left = needed - np.where(full, days, 0).sum(axis=1)
        times = np.divide(left, room, out=np.zeros(len(year)), where=room > 0)
        shares = np.where(full, 1.0, shape * times[:, None])
        full |= shares > 1
    return pd.DataFrame(shares.clip(0, 1), index=year.index, columns=MONTHS)


def spread_rate(year: pd.Series, nights: pd.DataFrame, pattern: pd.Series | pd.DataFrame) -> pd.DataFrame:
    """The rate of each month. The average over the booked nights is the yearly rate."""
    shape = pd.DataFrame(
        np.broadcast_to(np.asarray(pattern, dtype=float), nights.shape), index=nights.index, columns=MONTHS
    )
    booked = nights * DAYS
    booked.loc[booked.sum(axis=1) == 0] = DAYS.to_numpy(dtype=float)  # without any booking, every day counts
    return shape.mul(year * booked.sum(axis=1) / (shape * booked).sum(axis=1), axis=0)


def spread_year(rate: pd.Series, nights: pd.Series, pattern: Pattern) -> Months:
    """The twelve months of each flat, in the currency of the rate. They agree with the yearly figures."""
    months = spread_nights(nights, pattern.nights)
    return Months(months, spread_rate(rate, months, pattern.rate))


# The pattern of Tirana, and the model it is compared with


def nothing(flats: pd.DataFrame) -> Pattern:
    """No first prediction. What the correction then adds is the average month."""
    zero = pd.DataFrame(0.0, index=flats.index, columns=MONTHS)
    return Pattern(zero, zero)


def targets(flats: pd.DataFrame, real: Months) -> tuple[Pattern, Pattern]:
    """What a model learns, and how much each value counts. Nights are a multiple of the flat's yearly share,
    the rate is the logarithm of that multiple. A flat counts by its booked nights: with five bookings a year
    a flat says little about the seasons."""
    share = flats["nights_share"].astype("float64")
    relative = real.nights.div(share, axis=0)
    rate = np.log(real.rate.div(flats["rate_usd"].astype("float64"), axis=0))
    by_flat = pd.DataFrame({month: share for month in MONTHS})
    return Pattern(relative, rate), Pattern(by_flat, (real.nights * DAYS).where(rate.notna(), 0.0))


def month_levels(flats: pd.DataFrame, real: Months, first: Pattern) -> Pattern:
    """For each month, the average of what the first prediction leaves over in these flats."""
    values, weights = targets(flats, real)
    return Pattern(
        *(
            ((value - guess) * weight).sum() / weight.sum()
            for value, guess, weight in zip(values, first, weights, strict=True)
        )
    )


def corrected(first: Pattern, levels: Pattern) -> Pattern:
    """The first prediction with the level of each month on top, as multiples."""
    return Pattern(first.nights + levels.nights, np.exp(first.rate + levels.rate))


def average_pattern(flats: pd.DataFrame, real: Months) -> Pattern:
    """The average month of these flats, one row for all."""
    levels = month_levels(flats, real, nothing(flats))
    return Pattern(levels.nights, np.exp(levels.rate))


def by_month(flats: pd.DataFrame) -> pd.DataFrame:
    """Twelve rows per flat, with the month as one more input."""
    rows = flats.loc[flats.index.repeat(len(MONTHS))].reset_index(drop=True)
    return rows.assign(month=np.tile(np.array(MONTHS, dtype=float), len(flats)))


def fit_season(
    flats: pd.DataFrame, real: Months, target: str, model: str, settings: dict, inputs: list[str]
) -> Pipeline:
    """A model of one target, learned from flats outside Tirana."""
    values, weights = (getattr(part, target).to_numpy().ravel() for part in targets(flats, real))
    weights = weights * np.repeat(city_weights(flats).to_numpy(), len(MONTHS))
    known = weights > 0
    rows = by_month(flats)[known]
    return fit_model(rows, values[known], model, settings, [*inputs, "month"], weights[known])


def predict_season(pipeline: Pipeline, flats: pd.DataFrame) -> pd.DataFrame:
    """The first prediction of each flat and month."""
    found = pipeline.predict(by_month(flats)).reshape(-1, len(MONTHS))
    return pd.DataFrame(found, index=flats.index, columns=MONTHS)


# The comparison


def shape_errors(flats: pd.DataFrame, real: Months, pattern: Pattern) -> dict[str, pd.Series]:
    """How far off the months of each flat are on average, up or down, if its yearly average is known. Nights
    in percentage points, the rate in percent of the real rate of the months with bookings."""
    year = (flats[name].astype("float64") for name in ("rate_usd", "nights_share"))
    found = spread_year(*year, pattern)
    return {
        "nights": (found.nights - real.nights).abs().mean(axis=1) * 100,
        "rate": (found.rate / real.rate - 1).abs().mean(axis=1) * 100,
    }


def score_on_other_cities(flats: pd.DataFrame, real: Months, first: Pattern) -> dict[str, float]:
    """The errors once the level of each month is known in every city, first per city and then on average. So
    they show what the details of a flat say about its season."""
    parts = []
    for _, city in flats.groupby(city_of(flats)):
        months, guess = real.of(city), Pattern(*(part.loc[city.index] for part in first))
        found = corrected(guess, month_levels(city, months, guess))
        parts.append(pd.DataFrame(shape_errors(city, months, found)).mean())
    return pd.DataFrame(parts).mean().to_dict()


def choose_model(flats: pd.DataFrame, real: Months, inputs: list[str]) -> tuple[dict[str, tuple], dict]:
    """The best candidate for each target, on cities it has never seen, and the errors of all of them."""
    folds, best, tried = city_folds(flats), {}, []
    for model, settings in CANDIDATES:
        first = {}
        for target in UNITS:
            parts = [
                predict_season(
                    fit_season(
                        flats[folds != fold], real.of(flats[folds != fold]), target, model, settings, inputs
                    ),
                    flats[folds == fold],
                )
                for fold in range(folds.max() + 1)
            ]
            first[target] = pd.concat(parts).loc[flats.index]
        errors = score_on_other_cities(flats, real, Pattern(**first))
        named = {f"{target}_{unit}": round(errors[target], 2) for target, unit in UNITS.items()}
        tried.append({"model": model, **settings, **named})
        for target in UNITS:
            if target not in best or errors[target] < best[target][0]:
                best[target] = (errors[target], model, settings)
    simple = score_on_other_cities(flats, real, nothing(flats))
    scores = {
        "flats": len(flats),
        "cities": int(city_of(flats).nunique()),
        "only_the_level_of_each_city": {
            f"{target}_{unit}": round(simple[target], 2) for target, unit in UNITS.items()
        },
        "tried": tried,
    }
    return {target: choice[1:] for target, choice in best.items()}, scores


def compare(flats: pd.DataFrame, real: Months, first: Pattern) -> dict:
    """The errors on the tuning half: every month alike, the average month of Tirana, and the model with its
    months corrected. What comes from Tirana is learned without the fold of the flat."""
    folds, parts = cell_folds(flats), {"every_month_alike": [], PATTERN: [], MODEL: []}
    for fold in range(FOLDS):
        known, unseen = flats[folds != fold], flats[folds == fold]
        guess, new = (Pattern(*(part.loc[half.index] for part in first)) for half in (known, unseen))
        alike = pd.Series(1.0, index=MONTHS)
        patterns = {
            "every_month_alike": Pattern(alike, alike),
            PATTERN: average_pattern(known, real.of(known)),
            MODEL: corrected(new, month_levels(known, real.of(known), guess)),
        }
        for name, pattern in patterns.items():
            parts[name].append(pd.DataFrame(shape_errors(unseen, real.of(unseen), pattern)))
    off = {name: pd.concat(found).loc[flats.index] for name, found in parts.items()}
    draws, scores = draw_cells(flats), {}
    for target, unit in UNITS.items():
        gain = with_interval(off[PATTERN][target] - off[MODEL][target], draws)
        scores[target] = {
            **{name: {unit: with_interval(off[name][target], draws)} for name in off},
            "gain_of_the_model": gain,
            "used": MODEL if gain["low"] > 0 else PATTERN,
        }
    return scores


def compare_with_instat(nights: pd.Series, root: Path = Path(".")) -> dict:
    """Tirana's pattern beside the nights spent in all of Albania. Both as multiples of the average day."""
    record = json.loads((root / INSTAT).read_text(encoding="utf-8"))["nights"]
    counted = pd.Series({int(month[-2:]): count for month, count in record.items()}).loc[list(MONTHS)]
    albania = counted / DAYS / (counted.sum() / DAYS.sum())
    summer = SEASONS["summer"]

    def share(pattern: pd.Series) -> float:
        return round(float((pattern * DAYS)[summer].sum() / (pattern * DAYS).sum() * 100), 1)

    return {
        "albania": [round(float(value), 2) for value in albania],
        "correlation": round(float(albania.corr(nights)), 2),
        "rank_correlation": round(float(albania.rank().corr(nights.rank())), 2),
        "summer_share_percent": {"albania": share(albania), "tirana": share(nights)},
    }


# The ranges


def season_errors(
    flats: pd.DataFrame, real: Months, predict_rate: Predict, predict_nights: Predict
) -> Months:
    """How far the real months of each flat lie from their predictions, from folds that did not see it. The
    yearly figures are predicted too, as for a new flat. Rates as logarithms, nights as shares."""
    rate, nights, folds = held_back(flats, predict_rate), held_back(flats, predict_nights), cell_folds(flats)
    parts = []
    for fold in range(FOLDS):
        known, unseen = flats[folds != fold], flats[folds == fold]
        pattern = average_pattern(known, real.of(known))
        found, seen = spread_year(rate[unseen.index], nights[unseen.index], pattern), real.of(unseen)
        parts.append(Months(seen.nights - found.nights, np.log(seen.rate / found.rate)))
    return Months(*(pd.concat(part).loc[flats.index] for part in zip(*parts, strict=True)))


def season_ranges(likely: Months, errors: Months) -> dict[str, dict[str, pd.DataFrame]]:
    """Low, likely and high of each month: nights, rate and income. "seasons" is the income of winter and of
    summer. Every error is applied to every flat, and low and high are percentiles of what comes out.

    The rate of a month uses the errors of flats with bookings in it. For the income, a month without
    bookings gets the average rate error of its flat, because the nights decide there."""
    off_rate = errors.rate.to_numpy()
    filled = errors.rate.T.fillna(errors.rate.mean(axis=1)).T.to_numpy()
    # One layer per flat, one row per error, one column per month.
    rate = likely.rate.to_numpy()[:, None, :]
    nights = (likely.nights.to_numpy()[:, None, :] + errors.nights.to_numpy()).clip(0, 1)
    income = nights * DAYS.to_numpy() * rate * np.exp(filled)
    exact = likely.nights * DAYS * likely.rate

    def seasons(table: np.ndarray) -> np.ndarray:
        columns = [[month - 1 for month in months] for months in SEASONS.values()]
        return np.stack([table[..., places].sum(axis=-1) for places in columns], axis=-1)

    def ends(drawn: np.ndarray, middle: pd.DataFrame) -> dict[str, pd.DataFrame]:
        low, high = np.nanquantile(drawn, list(PERCENTILES.values()), axis=1)
        return {"low": middle.clip(upper=low), "likely": middle, "high": middle.clip(lower=high)}

    totals = pd.DataFrame(seasons(exact.to_numpy()), index=exact.index, columns=list(SEASONS))
    return {
        "nights": ends(nights, likely.nights),
        "rate": ends(rate * np.exp(off_rate), likely.rate),
        "income": ends(income, exact),
        "seasons": ends(seasons(income), totals),
    }


def real_values(real: Months) -> dict[str, pd.DataFrame]:
    """What the ranges should contain. A month without bookings has no rate and an income of 0."""
    income = (real.nights * DAYS * real.rate).fillna(0.0)
    seasons = pd.DataFrame({name: income[months].sum(axis=1) for name, months in SEASONS.items()})
    return {"nights": real.nights, "rate": real.rate, "income": income, "seasons": seasons}


def held_back_seasons(
    flats: pd.DataFrame, real: Months, settle_rate: Settle, settle_nights: Settle
) -> dict[str, dict[str, pd.DataFrame]]:
    """The ranges of each flat. Its fold has no say in the yearly prediction, the pattern or the errors. As in
    held_back_incomes() of ml/income.py, the choices of a version are made once on the known flats."""
    folds, parts = cell_folds(flats), []
    for fold in range(FOLDS):
        known, unseen = flats[folds != fold], flats[folds == fold]
        predict_rate, predict_nights = settle_rate(known), settle_nights(known)
        errors = season_errors(known, real.of(known), predict_rate, predict_nights)
        pattern = average_pattern(known, real.of(known))
        year = predict_rate(known, unseen), predict_nights(known, unseen)
        parts.append(season_ranges(spread_year(*year, pattern), errors))
    return {
        name: {end: pd.concat([part[name][end] for part in parts]).loc[flats.index] for end in ends}
        for name, ends in parts[0].items()
    }


def score_ranges(
    flats: pd.DataFrame, real: Months, ranges: dict[str, dict[str, pd.DataFrame]], eur_per_usd: float
) -> dict:
    """How many real values fall inside, in percent, how wide the ranges are, and how far off the likely value
    is on average, up or down. A flat counts once, with the average of its months."""
    draws, scores = draw_cells(flats), {}
    units = {"nights": ("points", 100), "rate": ("eur", eur_per_usd), "income": ("eur", eur_per_usd)}
    for name, values in real_values(real).items():
        unit, times = units.get(name, units["income"])
        low, likely, high = ranges[name].values()
        inside = ((values >= low) & (values <= high)).where(values.notna()).astype("float64") * 100
        scores[name] = {
            "coverage_percent": with_interval(inside.mean(axis=1), draws),
            "coverage_of_each": {str(column): round(float(inside[column].mean()), 1) for column in inside},
            f"typical_width_{unit}": round(float(np.median(high - low) * times), 1),
            f"error_{unit}": with_interval((values - likely).abs().mean(axis=1) * times, draws),
        }
    return scores


def rounded(pattern: Pattern) -> dict[str, list[float]]:
    """The pattern as it is saved, January first."""
    return {name: [round(float(value), 4) for value in getattr(pattern, name)] for name in UNITS}


def measure_season(root: Path = Path(".")) -> dict:
    """Compare the model with the average month of Tirana, score the ranges of the average month, and save the
    result."""
    inputs = read_inputs(root)
    others = load_versions(root)["similar"].reset_index(drop=True)
    others_real = load_months(others, root)
    chosen, on_other_cities = choose_model(others, others_real, inputs)

    flats = add_step_1(load_tuning(root), train_price(root))
    flats = add_step_1_nights(flats, train_nights(root))
    real = load_months(flats, root)
    first = Pattern(
        **{
            target: predict_season(fit_season(others, others_real, target, model, settings, inputs), flats)
            for target, (model, settings) in chosen.items()
        }
    )
    pattern, candidates = average_pattern(flats, real), versions(root)
    settle_rate = candidates["rate"][PRICE_VERSION]
    settle_nights = candidates["nights"][NIGHTS_VERSION]
    eur_per_usd = json.loads((root / CURRENCY).read_text(encoding="utf-8"))["eur_per_usd"]
    scores = {
        "flats": len(flats),
        "cells": int(flats["cell"].nunique()),
        "folds": FOLDS,
        "pattern": rounded(pattern),
        "on_other_cities": on_other_cities,
        "chosen": {target: {"model": name, **settings} for target, (name, settings) in chosen.items()},
        "if_the_year_is_known": compare(flats, real, first),
        "aim_percent": AIM * 100,
        "ranges": score_ranges(
            flats, real, held_back_seasons(flats, real, settle_rate, settle_nights), eur_per_usd
        ),
        "instat": compare_with_instat(pattern.nights, root),
    }
    save_scores(root, "season", scores)
    return scores


def train_season(flats: pd.DataFrame, root: Path = Path(".")) -> tuple[Pattern, Months]:
    """The pattern and the errors that the app uses, from the whole tuning half. The flats need the first
    predictions of step 1. Behind the errors every choice is made again without the fold of the flat."""
    real, candidates = load_months(flats, root), versions(root)
    predict_rate = settle_again(candidates["rate"][PRICE_VERSION])
    predict_nights = settle_again(candidates["nights"][NIGHTS_VERSION])
    errors = season_errors(flats, real, predict_rate, predict_nights)
    return average_pattern(flats, real), Months(*(part.reset_index(drop=True) for part in errors))


if __name__ == "__main__":
    print(json.dumps(measure_season(), indent=2))
