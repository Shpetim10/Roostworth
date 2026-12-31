"""Group flats by rhythm and by market.

RHYTHM is the twelve monthly shares of nights, divided by the flat's own average.
K-means and Ward make 2 to 6 groups. Each is repeated on 50 resamples of the flats, and counts as stable if
the groups agree with the first ones by 0.8 or more on the adjusted Rand index (1 is the same, 0 is chance).

If nothing is stable, a simple rule takes over: the share of nights in June to August. It is one number for
Tirana and for each distance zone, not a group per flat, because a flat does not keep its rhythm: the check
on the flats that also have a later year shows it. The comparison is repeated for busier flats, because there
the groups do look stable. Group 1 has the least summer.

MARKET is what is known for a new flat: price relative to the city, bedrooms, guests, number of amenities and
relative distance to the centre. K-means and a Gaussian mixture make 3 to 6 groups, with the same check on
more resamples, because two candidates lie close to the limit. Bedrooms are whole numbers, so a mixture can
look stable by only counting them. Groups that agree with the bedroom count by 0.8 or more are therefore not
recommended. If nothing is left, the bedroom count is used. Group 1 is the cheapest. The length of a stay is
unknown for a new flat, so it only describes the groups.

The comparison gives the groups numbers. NAMES holds the names we chose for the market groups in task 52.

Input: the tuning half and the flats of the city-break cities, with their calendars, and the length of a stay
from the city files.
Output: both comparisons, the groups, how the tuning flats spread over them, the check on the next year, the
summer share of Tirana and the check with predicted prices, in models/validation.json. For train.py also the
chosen market groups, ready to place a new flat.
"""

import json
from pathlib import Path
from typing import NamedTuple

import numpy as np
import pandas as pd
from sklearn.cluster import AgglomerativeClustering, KMeans
from sklearn.impute import SimpleImputer
from sklearn.metrics import adjusted_rand_score
from sklearn.mixture import GaussianMixture
from sklearn.pipeline import Pipeline, make_pipeline
from sklearn.preprocessing import StandardScaler

from ml.baseline import save_scores
from ml.contract import CURRENCY, last_months, read_table
from ml.europe import city_of, load_versions, train_price
from ml.features import AMENITY_COLUMNS
from ml.income import PRICE_VERSION
from ml.load import CALENDAR, LISTINGS, SOURCES
from ml.ranges import held_back, settle_again, versions
from ml.season import DAYS, MONTHS, SEASONS, load_months
from ml.split import DISTANCE_ZONES, load_tuning, many_city_sources
from ml.tirana import add_step_1, draw_cells

SEED = 42
MIN_NIGHTS_SHARE = 0.1  # with fewer bookings, a few stays make the whole rhythm
BUSIER = 0.2  # a second limit, to see whether the verdict depends on the first
METHODS = ["kmeans", "ward"]
GROUPS = range(2, 7)
RESAMPLES = 50
STABLE = 0.8
RULE = "summer_share"
SUMMER = SEASONS["summer"]
MARKET_METHODS = ["kmeans", "gaussian_mixture"]
MARKET_GROUPS = range(3, 7)
MARKET_RESAMPLES = 400  # 50 leave the stability uncertain by about 0.03, too much close to the limit
MOST_BEDROOMS = 3  # larger flats count together
CLOSEST = 0.05  # of the typical distance, so that the logarithm stays finite at the very centre
CHOSEN = ("kmeans", 3)  # the market groups of the app, chosen in task 52
# Their names and what sets them apart, the cheapest first. They describe the group, not each flat in it.
NAMES = {
    1: (
        "Small, few amenities, lower price",
        "Mostly studios and flats with one bedroom, with few amenities, below the usual price of their city.",
    ),
    2: (
        "Small, many amenities, usual price",
        "Mostly studios and flats with one bedroom, for three or four guests, with many amenities, at about "
        "the usual price of their city.",
    ),
    3: (
        "Large, higher price, shorter stays",
        "Mostly flats with two or more bedrooms, for four or more guests, above the usual price of their "
        "city, with shorter stays than the other groups.",
    ),
}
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
    if method == "gaussian_mixture":
        return GaussianMixture(groups, n_init=5, random_state=SEED).fit_predict(rhythms)
    return AgglomerativeClustering(groups, linkage="ward").fit_predict(rhythms)


def stability(rhythms: np.ndarray, method: str, groups: int, resamples: int = RESAMPLES) -> dict[str, float]:
    """How well the groups agree with those made from a resample, on average. Flats are drawn with
    replacement, as many as there are. Each drawn flat is compared once."""
    first, random, found = divide(rhythms, method, groups), np.random.default_rng(SEED), []
    for _ in range(resamples):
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


# Groups by market


class MarketGroups(NamedTuple):
    """What places a flat in a group: the scale of the inputs, and the average of each group on it."""

    scale: Pipeline
    centres: pd.DataFrame

    def place(self, inputs: pd.DataFrame) -> pd.Series:
        """The number of the group with the closest average, which is how K-means decides."""
        values = self.scale.transform(inputs)
        away = ((values[:, None] - self.centres.to_numpy()[None]) ** 2).sum(axis=-1)
        return pd.Series(self.centres.index.to_numpy()[away.argmin(axis=1)], index=inputs.index)


def describe_flats(flats: pd.DataFrame, relative_rate: pd.Series) -> pd.DataFrame:
    """The five inputs. Price, guests and distance are logarithms, because twice as much should count the same
    everywhere. The price is relative to the usual one of the flat's city."""
    return pd.DataFrame(
        {
            "price": np.log(relative_rate),
            "bedrooms": flats["bedrooms"],
            "guests": np.log(flats["guests"]),
            "amenities": flats[list(AMENITY_COLUMNS)].sum(axis=1, min_count=1),
            "distance": np.log(flats["distance_relative"].clip(lower=CLOSEST)),
        }
    ).astype("float64")


def market_inputs(flats: pd.DataFrame, rate: pd.Series | None = None) -> pd.DataFrame:
    """The five inputs of flats with a real price. The usual price is the median of the city, for Tirana that
    of the tuning half. `rate` puts predicted prices in place of the real ones."""
    real = flats["rate_usd"].astype("float64")
    typical = real.groupby(city_of(flats)).transform("median")
    return describe_flats(flats, (real if rate is None else rate) / typical)


def fit_scale(inputs: pd.DataFrame) -> Pipeline:
    """Fills an unknown value with the middle one, and gives every input the same weight."""
    return make_pipeline(SimpleImputer(strategy="median"), StandardScaler()).fit(inputs)


def learn_groups(inputs: pd.DataFrame, groups: pd.Series) -> MarketGroups:
    """The scale and the averages of groups that are already made."""
    scale = fit_scale(inputs)
    return MarketGroups(
        scale, pd.DataFrame(scale.transform(inputs), index=inputs.index).groupby(groups).mean()
    )


def bedroom_groups(flats: pd.DataFrame) -> pd.Series:
    """The simple rule: studio, one, two, and three or more bedrooms, as groups 1 to 4."""
    bedrooms = flats["bedrooms"].fillna(flats["bedrooms"].median())
    return bedrooms.clip(upper=MOST_BEDROOMS).astype(int) + 1


def by_price(groups: np.ndarray, inputs: pd.DataFrame) -> pd.Series:
    """The groups numbered from 1, the cheapest first."""
    numbers = pd.Series(groups, index=inputs.index)
    return numbers.map(inputs["price"].groupby(numbers).mean().rank().astype(int))


def recommend(tried: list[dict]) -> dict | None:
    """The most stable candidate that says more than the number of bedrooms, or nothing."""
    good = [one for one in tried if one["stability"] >= STABLE and one["like_bedroom_count"] < STABLE]
    return max(good, key=lambda candidate: candidate["stability"], default=None)


def middle(values: pd.Series, digits: int = 1) -> float | None:
    """The median, or nothing if no value is known."""
    return round(float(values.median()), digits) if values.notna().any() else None


def describe_market(
    groups: pd.Series, flats: pd.DataFrame, inputs: pd.DataFrame, stay: pd.Series, eur_per_usd: float
) -> list[dict]:
    """Size, the typical Tirana flat of each group, the length of a stay, and what sets the group apart: how
    far its average lies from that of all flats, in standard deviations."""
    apart = pd.DataFrame(fit_scale(inputs).transform(inputs), index=inputs.index, columns=inputs.columns)
    result = []
    for number, own in flats.groupby(groups):
        here = own[own["is_tirana"]]
        rate = here["rate_usd"] * eur_per_usd
        result.append(
            {
                "group": int(number),
                "flats": len(own),
                "percent": round(len(own) / len(flats) * 100, 1),
                "tuning_flats": len(here),
                "tirana": {
                    "rate_eur": middle(rate),
                    "rate_eur_middle_half": [round(float(rate.quantile(q)), 1) for q in (0.25, 0.75)],
                    "bedrooms": middle(here["bedrooms"]),
                    "guests": middle(here["guests"]),
                    "amenities": middle(inputs.loc[here.index, "amenities"]),
                    "distance_km": middle(here["distance_km"], 2),
                    "stay_nights": middle(stay[here.index]),
                    "flats_with_known_stay": int(stay[here.index].notna().sum()),
                },
                "stay_nights": middle(stay[own.index]),
                "flats_with_known_stay": int(stay[own.index].notna().sum()),
                "apart": {
                    name: round(float(value), 2) for name, value in apart.loc[own.index].mean().items()
                },
            }
        )
    return result


def group_market(flats: pd.DataFrame, stay: pd.Series, eur_per_usd: float) -> tuple[dict, pd.Series]:
    """The comparison of all candidates, the recommended groups and those of the bedroom count. Also returns
    the recommended group of each flat."""
    inputs, rule = market_inputs(flats), bedroom_groups(flats)
    values = fit_scale(inputs).transform(inputs)
    tried = [
        {
            "method": method,
            "groups": groups,
            **stability(values, method, groups, MARKET_RESAMPLES),
            "like_bedroom_count": round(float(adjusted_rand_score(rule, found)), 3),
            "smallest_group": int(np.unique(found, return_counts=True)[1].min()),
        }
        for method in MARKET_METHODS
        for groups in MARKET_GROUPS
        for found in [divide(values, method, groups)]
    ]
    chosen = recommend(tried)
    labels = by_price(divide(values, chosen["method"], chosen["groups"]), inputs) if chosen else rule
    return {
        "stable_from": STABLE,
        "resamples": MARKET_RESAMPLES,
        "flats": len(flats),
        "cities": int(city_of(flats).nunique()),
        "tuning_flats": int(flats["is_tirana"].sum()),
        "tried": tried,
        "recommended": f"{chosen['method']}_{chosen['groups']}" if chosen else "bedroom_count",
        "groups": describe_market(labels, flats, inputs, stay, eur_per_usd),
        "bedroom_count": describe_market(rule, flats, inputs, stay, eur_per_usd),
    }, labels


def check_predicted_price(flats: pd.DataFrame, groups: pd.Series, rate: pd.Series) -> dict[str, float]:
    """How many tuning flats stay in their group if their price is predicted, as for a new flat."""
    learned = learn_groups(market_inputs(flats), groups)
    new = market_inputs(flats, flats["rate_usd"].astype("float64").where(~flats["is_tirana"], rate))
    found, real = learned.place(new)[flats["is_tirana"]], groups[flats["is_tirana"]]
    chance = sum((real == number).mean() * (found == number).mean() for number in learned.centres.index)
    return {
        "same_group_percent": round(float((real == found).mean() * 100), 1),
        "same_group_by_chance_percent": round(float(chance * 100), 1),
    }


def load_stay(flats: pd.DataFrame, root: Path = Path(".")) -> pd.Series:
    """The average length of a stay in nights, from the city files. Empty for flats that are not in them."""
    listings = read_table(root / LISTINGS, ["flat_id", "ttm_avg_length_of_stay"])
    known = listings[listings["flat_id"].isin(flats["flat_id"])].dropna().drop_duplicates("flat_id")
    return flats["flat_id"].map(known.set_index("flat_id")["ttm_avg_length_of_stay"]).astype("float64")


def predict_tuning_rate(root: Path = Path(".")) -> pd.Series:
    """The rate in dollars that the price model gives each tuning flat without having seen its fold."""
    tuning = add_step_1(load_tuning(root), train_price(root))
    found = held_back(tuning, settle_again(versions(root)["rate"][PRICE_VERSION]))
    return found.set_axis(tuning["flat_id"])


def load_market(root: Path = Path(".")) -> tuple[pd.DataFrame, pd.Series, float]:
    """The tuning half with the similar cities, the length of their stays, and the value of a dollar."""
    flats = pd.concat([load_tuning(root), load_versions(root)["similar"]], ignore_index=True)
    eur_per_usd = json.loads((root / CURRENCY).read_text(encoding="utf-8"))["eur_per_usd"]
    return flats, load_stay(flats, root), eur_per_usd


def train_market(root: Path = Path(".")) -> tuple[MarketGroups, float, pd.DataFrame, list[dict]]:
    """The chosen groups for the app: what places a new flat, the usual price of Tirana in dollars, and a
    table with name, description, size, typical price in dollars and typical stay of each group. The price is
    that of its tuning flats, the stay that of all cities, because few flats in Tirana have a known one. The
    last part describes the groups as in models/validation.json, to compare them."""
    flats, stay, eur_per_usd = load_market(root)
    inputs, here = market_inputs(flats), flats["is_tirana"]
    groups = by_price(divide(fit_scale(inputs).transform(inputs), *CHOSEN), inputs)
    rate = flats["rate_usd"].astype("float64")[here]
    about = pd.DataFrame.from_dict(NAMES, orient="index", columns=["name", "description"]).assign(
        size=groups.value_counts(),
        typical_rate=rate.groupby(groups[here]).median(),
        typical_stay=stay.groupby(groups).median(),
    )
    described = describe_market(groups, flats, inputs, stay, eur_per_usd)
    return learn_groups(inputs, groups), float(rate.median()), about, described


def measure_market(root: Path = Path(".")) -> dict:
    """Compare the groups on the real flats, check them with predicted prices, and save the result."""
    flats, stay, eur_per_usd = load_market(root)
    scores, groups = group_market(flats, stay, eur_per_usd)
    if scores["recommended"] != "bedroom_count":
        rate = flats["flat_id"].map(predict_tuning_rate(root)).astype("float64")
        scores["with_predicted_price"] = check_predicted_price(flats, groups, rate)
    save_scores(root, "market", scores)
    return scores


# Save and show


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


def print_market(scores: dict) -> None:
    print(f"\nmarket: {scores['flats']} flats, {scores['tuning_flats']} from the tuning half of Tirana")
    print(pd.DataFrame(scores["tried"]).to_string(index=False))
    for name in ("groups", "bedroom_count"):
        print(f"\n{scores['recommended'] + ', recommended' if name == 'groups' else name}")
        print(pd.json_normalize(scores[name]).set_index("group").T.to_string())
    print("with predicted prices", scores.get("with_predicted_price"))


if __name__ == "__main__":
    print_groups(measure_rhythms())
    print_market(measure_market())
