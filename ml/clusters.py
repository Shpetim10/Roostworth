"""Group flats by booking rhythm: the twelve monthly shares of nights, divided by the flat's own average.
K-means and Ward make 2 to 6 groups. Each is repeated on 50 resamples of the flats, and counts as stable if
the groups agree with the first ones by 0.8 or more on the adjusted Rand index (1 is the same, 0 is chance).

If nothing is stable, a simple rule takes over: the share of nights in June to August. It is one number for
Tirana and for each distance zone, not a group per flat, because a flat does not keep its rhythm: the check
on the flats that also have a later year shows it. The comparison is repeated for busier flats, because there
the groups do look stable. The groups have numbers, not names. Group 1 has the least summer.

Input: the tuning half and the flats of the city-break cities, with their calendars.
Output: the comparison, the groups, how the tuning flats spread over them, the check on the next year and the
summer share of Tirana, in models/validation.json.
"""

import json
from pathlib import Path

import numpy as np
import pandas as pd
from sklearn.cluster import AgglomerativeClustering, KMeans
from sklearn.metrics import adjusted_rand_score

from ml.baseline import save_scores
from ml.contract import last_months, read_table
from ml.europe import city_of, load_versions
from ml.load import CALENDAR, SOURCES
from ml.season import DAYS, MONTHS, SEASONS, load_months
from ml.split import DISTANCE_ZONES, load_tuning, many_city_sources
from ml.tirana import draw_cells

SEED = 42
MIN_NIGHTS_SHARE = 0.1  # with fewer bookings, a few stays make the whole rhythm
BUSIER = 0.2  # a second limit, to see whether the verdict depends on the first
METHODS = ["kmeans", "ward"]
GROUPS = range(2, 7)
RESAMPLES = 50
STABLE = 0.8
RULE = "summer_share"
SUMMER = SEASONS["summer"]
EVEN_SUMMER = float(DAYS[SUMMER].sum() / DAYS.sum())  # June to August if every day of the year is alike


def rhythm(nights: pd.DataFrame) -> pd.DataFrame:
    """The share of nights of each month as a multiple of the flat's own average. 2 is twice as full."""
    return nights.div((nights * DAYS).sum(axis=1) / DAYS.sum(), axis=0)


def summer_share(rhythms: pd.DataFrame) -> pd.Series:
    """The share of a flat's booked nights that fall in June to August."""
    return (rhythms * DAYS)[SUMMER].sum(axis=1) / DAYS.sum()


def divide(rhythms: np.ndarray, method: str, groups: int) -> np.ndarray:
    """The group of each flat, with numbers in no special order."""
    if method == "kmeans":
        return KMeans(groups, n_init=20, random_state=SEED).fit_predict(rhythms)
    return AgglomerativeClustering(groups, linkage="ward").fit_predict(rhythms)


def stability(rhythms: np.ndarray, method: str, groups: int) -> dict[str, float]:
    """How well the groups agree with those made from a resample, over 50 resamples. Flats are drawn with
    replacement, as many as there are. Each drawn flat is compared once."""
    first, random, found = divide(rhythms, method, groups), np.random.default_rng(SEED), []
    for _ in range(RESAMPLES):
        drawn = random.integers(0, len(rhythms), len(rhythms))
        flats, places = np.unique(drawn, return_index=True)
        found.append(adjusted_rand_score(first[flats], divide(rhythms[drawn], method, groups)[places]))
    return {
        "stability": round(float(np.mean(found)), 3),
        "resamples_at_0.8_percent": round(float(np.mean(np.array(found) >= STABLE) * 100), 1),
    }


def by_summer(groups: np.ndarray, rhythms: pd.DataFrame) -> pd.Series:
    """The groups numbered from 1, the one with the least summer first."""
    numbers = pd.Series(groups, index=rhythms.index)
    order = summer_share(rhythms).groupby(numbers).mean().rank().astype(int)
    return numbers.map(order)


def choose(tried: list[dict]) -> dict | None:
    """The most stable candidate, or nothing if none is stable."""
    best = max(tried, key=lambda candidate: candidate["stability"])
    return best if best["stability"] >= STABLE else None


def describe(groups: pd.Series, rhythms: pd.DataFrame, flats: pd.DataFrame) -> list[dict]:
    """Size, average nights and average rhythm of each group, January first. Every flat counts the same."""
    summer = summer_share(rhythms)
    return [
        {
            "group": int(number),
            "flats": len(own),
            "percent": round(len(own) / len(rhythms) * 100, 1),
            "nights_percent": round(float(flats.loc[own.index, "nights_share"].mean() * 100), 1),
            "summer_share_percent": round(float(summer[own.index].mean() * 100), 1),
            "pattern": [round(float(value), 2) for value in own.mean()],
        }
        for number, own in rhythms.groupby(groups)
    ]


def spread_in_tirana(groups: pd.Series, flats: pd.DataFrame) -> dict[str, dict[str, int]]:
    """The number of tuning flats in each group, for the whole city and for each distance zone."""
    here, numbers = flats[flats["is_tirana"]], sorted(groups.unique())
    areas = {"tirana": here, **{zone: here[here["distance_zone"] == zone] for zone in DISTANCE_ZONES}}
    return {
        area: {str(number): int((groups[own.index] == number).sum()) for number in numbers}
        for area, own in areas.items()
    }


def compare(rhythms: pd.DataFrame) -> list[dict]:
    """The stability of every candidate."""
    return [
        {"method": method, "groups": groups, **stability(rhythms.to_numpy(), method, groups)}
        for method in METHODS
        for groups in GROUPS
    ]


def check_next_year(
    rhythms: pd.DataFrame, groups: pd.Series, later: pd.DataFrame, cities: pd.Series
) -> dict[str, float]:
    """Do flats keep their rhythm? For the flats with a later year: how many are closest to the same group
    again, beside what chance gives. And how far off, in points, two guesses of their next summer share are:
    their own last one, and the average last one of these flats in their city."""
    centres, before = rhythms.groupby(groups).mean(), rhythms.loc[later.index]
    away = ((later.to_numpy()[:, None] - centres.to_numpy()[None]) ** 2).sum(axis=-1)
    old, new = groups[later.index].to_numpy(), centres.index.to_numpy()[away.argmin(axis=1)]
    chance = sum((old == number).mean() * (new == number).mean() for number in centres.index)
    own, found = summer_share(before) * 100, summer_share(later) * 100
    city = own.groupby(cities[later.index]).transform("mean")
    return {
        "flats": len(later),
        "same_group_percent": round(float((old == new).mean() * 100), 1),
        "same_group_by_chance_percent": round(float(chance * 100), 1),
        "adjusted_rand_index": round(float(adjusted_rand_score(old, new)), 3),
        "summer_error_points_own_last_year": round(float((found - own).abs().mean()), 1),
        "summer_error_points_city_last_year": round(float((found - city).abs().mean()), 1),
    }


def group_rhythms(flats: pd.DataFrame, nights: pd.DataFrame, later: pd.DataFrame) -> dict:
    """The comparison of all candidates, and the groups of the most stable one. `later` holds the nights of
    the next year for the flats that have them."""
    rhythms, cities = rhythm(nights), city_of(flats)
    tried = compare(rhythms)
    best, chosen = max(tried, key=lambda candidate: candidate["stability"]), choose(tried)
    groups = by_summer(divide(rhythms.to_numpy(), best["method"], best["groups"]), rhythms)
    return {
        "flats": len(flats),
        "cities": int(cities.nunique()),
        "tuning_flats": int(flats["is_tirana"].sum()),
        "tried": tried,
        "stable": chosen is not None,
        "most_stable": {
            "method": best["method"],
            "groups": describe(groups, rhythms, flats),
            "tuning_flats": spread_in_tirana(groups, flats),
            "next_year": check_next_year(rhythms, groups, rhythm(later), cities),
        },
    }


def summer_of_tirana(tuning: pd.DataFrame, nights: pd.DataFrame) -> dict:
    """The rule: the percentage of all booked nights that fall in June to August, for Tirana and each zone,
    with a 95% interval from drawing whole cells again. All tuning flats count by their nights, as in the
    pattern of ml/season.py, so that the app shows one summer."""
    booked, areas = nights * DAYS, {"tirana": tuning}
    areas.update({zone: tuning[tuning["distance_zone"] == zone] for zone in DISTANCE_ZONES})
    result = {"even_year_percent": round(EVEN_SUMMER * 100, 1)}
    for area, flats in areas.items():
        own, draws = booked.loc[flats.index], draw_cells(flats)
        summer, total = own[SUMMER].sum(axis=1).to_numpy(), own.sum(axis=1).to_numpy()
        low, high = np.quantile(draws @ summer / (draws @ total), [0.025, 0.975])
        found = {"value": summer.sum() / total.sum(), "low": low, "high": high}
        result[area] = {
            "flats": len(flats),
            "cells": int(flats["cell"].nunique()),
            "summer_share_percent": {end: round(float(value * 100), 1) for end, value in found.items()},
        }
    return result


def load_flats(root: Path = Path(".")) -> pd.DataFrame:
    """The tuning half and the city-break cities, without flats booked under 10% of the year."""
    flats = pd.concat([load_tuning(root), load_versions(root)["similar"]], ignore_index=True)
    return flats[flats["nights_share"] >= MIN_NIGHTS_SHARE].reset_index(drop=True)


def load_next_year(flats: pd.DataFrame, root: Path = Path(".")) -> pd.DataFrame:
    """The monthly nights in the later city files, for the flats whose year comes from the older source. Only
    flats with 12 months there that pass the same limit. The two years share December and January."""
    sources = json.loads((root / SOURCES).read_text(encoding="utf-8"))
    wide = many_city_sources(sources)
    older = flats[flats["source"].isin(wide)]
    calendar = read_table(root / CALENDAR, ["source", "flat_id", "month", "reserved_days", "vacant_days"])
    calendar = calendar[calendar["flat_id"].isin(older["flat_id"]) & ~calendar["source"].isin(wide)]
    calendar = last_months(calendar, sources)
    calendar["share"] = calendar["reserved_days"] / (calendar["reserved_days"] + calendar["vacant_days"])
    calendar["month"] = pd.to_datetime(calendar["month"]).dt.month
    nights = calendar.pivot(index="flat_id", columns="month", values="share").reindex(columns=list(MONTHS))
    nights = nights.astype("float64").dropna()
    nights = nights[(nights * DAYS).sum(axis=1) / DAYS.sum() >= MIN_NIGHTS_SHARE]
    places = pd.Series(older.index, index=older["flat_id"])
    return nights.set_index(pd.Index(places[nights.index]))


def measure_rhythms(root: Path = Path(".")) -> dict:
    """Compare the groups on the real flats, work out the summer of Tirana, and save the result."""
    flats, tuning = load_flats(root), load_tuning(root)
    nights, later = load_months(flats, root).nights, load_next_year(flats, root)
    busier = flats.index[flats["nights_share"] >= BUSIER]
    scores = {
        "stable_from": STABLE,
        "all": group_rhythms(flats, nights, later),
        "busier_flats": {
            "nights_from_percent": BUSIER * 100,
            **group_rhythms(flats.loc[busier], nights.loc[busier], later[later.index.isin(busier)]),
        },
        RULE: summer_of_tirana(tuning, load_months(tuning, root).nights),
    }
    save_scores(root, "rhythm", scores)
    return scores


def print_groups(scores: dict) -> None:
    for name in ("all", "busier_flats"):
        part = scores[name]
        print(f"\n{name}: {part['flats']} flats, {part['tuning_flats']} from the tuning half of Tirana")
        print(pd.DataFrame(part["tried"]).to_string(index=False))
        groups = pd.DataFrame(part["most_stable"]["groups"]).set_index("group")
        patterns = pd.DataFrame(groups.pop("pattern").to_dict(), index=DAYS.index).T
        print(f"\nmost stable, stable: {part['stable']}\n{groups.to_string()}\n{patterns.to_string()}")
        print(pd.DataFrame(part["most_stable"]["tuning_flats"]).T.to_string())
        print("next year", part["most_stable"]["next_year"])
    print()
    for area, summer in scores[RULE].items():
        print(RULE, area, summer)


if __name__ == "__main__":
    print_groups(measure_rhythms())
