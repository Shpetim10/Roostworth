"""Group flats by booking rhythm: the twelve monthly shares of nights, divided by the flat's own average.
K-means and Ward make 2 to 6 groups. Each is repeated on 50 resamples of the flats, and counts as stable if
the groups agree with the first ones by 0.8 or more on the adjusted Rand index (1 is the same, 0 is chance).

If nothing is stable, a simple rule takes over: the share of nights in June to August, above or below the
25.2% that a year without seasons has. The groups have numbers, not names. Group 1 has the least summer.

Input: the tuning half and the flats of the city-break cities, with their calendars.
Output: the comparison, the groups and how the tuning flats spread over them, in models/validation.json.
"""

from pathlib import Path

import numpy as np
import pandas as pd
from sklearn.cluster import AgglomerativeClustering, KMeans
from sklearn.metrics import adjusted_rand_score

from ml.baseline import save_scores
from ml.europe import city_of, load_versions
from ml.season import DAYS, SEASONS, load_months
from ml.split import DISTANCE_ZONES, load_tuning

SEED = 42
MIN_NIGHTS_SHARE = 0.1  # with fewer bookings, a few stays make the whole rhythm
METHODS = ["kmeans", "ward"]
GROUPS = range(2, 7)
RESAMPLES = 50
STABLE = 0.8
RULE = "summer_rule"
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


def apply_rule(rhythms: pd.DataFrame) -> pd.Series:
    """Group 1 has at most the summer of an even year, group 2 has more."""
    return (summer_share(rhythms) > EVEN_SUMMER).astype(int) + 1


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


def group_rhythms(flats: pd.DataFrame, nights: pd.DataFrame) -> dict:
    """The comparison of all candidates, and the groups of the most stable one and of the rule."""
    rhythms = rhythm(nights)
    values = rhythms.to_numpy()
    tried = [
        {"method": method, "groups": groups, **stability(values, method, groups)}
        for method in METHODS
        for groups in GROUPS
    ]
    best, chosen = max(tried, key=lambda candidate: candidate["stability"]), choose(tried)
    labels = {
        "most_stable": by_summer(divide(values, best["method"], best["groups"]), rhythms),
        RULE: apply_rule(rhythms),
    }
    return {
        "flats": len(flats),
        "cities": int(city_of(flats).nunique()),
        "tuning_flats": int(flats["is_tirana"].sum()),
        "stable_from": STABLE,
        "tried": tried,
        "used": f"{chosen['method']}_{chosen['groups']}" if chosen else RULE,
        **{
            name: {
                **({"method": best["method"]} if name == "most_stable" else {}),
                "groups": describe(groups, rhythms, flats),
                "tuning_flats": spread_in_tirana(groups, flats),
            }
            for name, groups in labels.items()
        },
    }


def load_flats(root: Path = Path(".")) -> pd.DataFrame:
    """The tuning half and the city-break cities, without flats booked under 10% of the year."""
    flats = pd.concat([load_tuning(root), load_versions(root)["similar"]], ignore_index=True)
    return flats[flats["nights_share"] >= MIN_NIGHTS_SHARE].reset_index(drop=True)


def measure_rhythms(root: Path = Path(".")) -> dict:
    """Compare the groups on the real flats and save the result."""
    flats = load_flats(root)
    scores = group_rhythms(flats, load_months(flats, root).nights)
    save_scores(root, "rhythm", scores)
    return scores


def print_groups(scores: dict) -> None:
    print(f"{scores['flats']} flats, {scores['tuning_flats']} of them from the tuning half of Tirana")
    print(pd.DataFrame(scores["tried"]).to_string(index=False))
    for name in ("most_stable", RULE):
        groups = pd.DataFrame(scores[name]["groups"]).set_index("group")
        patterns = pd.DataFrame(groups.pop("pattern").to_dict(), index=DAYS.index).T
        print(f"\n{name}\n{groups.to_string()}\n{patterns.to_string()}")
        print(pd.DataFrame(scores[name]["tuning_flats"]).T.to_string())
    print(f"\nused: {scores['used']}")


if __name__ == "__main__":
    print_groups(measure_rhythms())
