"""Look for calendars that the owner blocked and no guest booked: almost full with almost no reviews. Compare
with an Isolation Forest that flags the same number, and score price and nights again without the flagged
flats. No flat is removed from the main data.

The rule was set in the plan, before we knew what it finds. A flat whose reviews are unknown is not flagged,
but counted. The number of reviews is only used here. It never becomes an input of a model that predicts.

If no flat is flagged, the forest has nothing to compare, the list is empty and both scores are the same.

Input: the tuning half and the other cities with their calendars, and the reviews in
data/processed/flats.parquet.
Output: the counts, how much both agree and both scores in models/validation.json, and
downloads/check_suspicious.csv, up to 20 flagged Tirana flats to check by eye, none of the test half.
"""

import json
from pathlib import Path

import numpy as np
import pandas as pd
from sklearn.ensemble import IsolationForest

from ml.baseline import mean_errors, save_scores
from ml.contract import CURRENCY, FLATS, airbnb_links, is_filled_in, read_table
from ml.europe import train_nights, train_price
from ml.income import NIGHTS_VERSION, PRICE_VERSION
from ml.ranges import held_back, settle_again, versions
from ml.season import load_months
from ml.split import load_other_cities, load_tuning
from ml.tirana import add_step_1, add_step_1_nights

CHECK = Path("downloads/check_suspicious.csv")

SEED = 42
ALMOST_FULL = 0.85  # share of the nights of the year
FULL_MONTHS = 10  # months with every night booked
FEW_REVIEWS = 2
SHOWN = 20
TO_FILL_IN = ["looks_blocked", "note"]  # by a person
SIGNS = ["nights_share", "full_months", "reviews"]


def add_signs(flats: pd.DataFrame, root: Path = Path(".")) -> pd.DataFrame:
    """The flats with their full months and the number of their reviews, empty where nobody knows it."""
    reviews = read_table(root / FLATS, ["flat_id", "num_reviews"]).set_index("flat_id")["num_reviews"]
    return flats.assign(
        full_months=(load_months(flats, root).nights >= 1).sum(axis=1),
        reviews=flats["flat_id"].map(reviews).astype("float64"),
    )


def check_rule(flats: pd.DataFrame) -> pd.DataFrame:
    """One column per part of the rule, and whether the flat is flagged."""
    parts = pd.DataFrame(
        {
            "almost_full": flats["nights_share"] >= ALMOST_FULL,
            "full_in_most_months": flats["full_months"] >= FULL_MONTHS,
            "few_reviews": flats["reviews"] <= FEW_REVIEWS,  # False if unknown
        }
    )
    full = parts["almost_full"] | parts["full_in_most_months"]
    return parts.assign(flagged=full & parts["few_reviews"])


def second_opinion(flats: pd.DataFrame, number: int) -> pd.Series:
    """The `number` most unusual flats by the signs of the rule. Unusual can mean many reviews too."""
    known = flats.loc[flats["reviews"].notna(), SIGNS].astype("float64")
    found = pd.Series(False, index=flats.index)
    if number:
        signs = known.assign(reviews=np.log1p(known["reviews"]))
        scores = IsolationForest(random_state=SEED).fit(signs).score_samples(signs)
        found.loc[known.index[np.argsort(scores, kind="stable")[:number]]] = True
    return found


def count(flats: pd.DataFrame, rule: pd.DataFrame) -> dict[str, int]:
    """How many flats each part of the rule finds."""
    return {
        "flats": len(flats),
        "unknown_reviews": int(flats["reviews"].isna().sum()),
        **{name: int(found.sum()) for name, found in rule.items()},
    }


def compare_scores(tuning: pd.DataFrame, flagged: pd.Series, root: Path = Path(".")) -> dict:
    """The errors of the versions in the app, on all tuning flats and without the flagged ones. These are then
    neither learned from nor scored. The flats need the first predictions of step 1."""
    eur_per_usd = json.loads((root / CURRENCY).read_text(encoding="utf-8"))["eur_per_usd"]
    candidates = versions(root)
    predict_rate = settle_again(candidates["rate"][PRICE_VERSION])
    predict_nights = settle_again(candidates["nights"][NIGHTS_VERSION])

    def score(flats: pd.DataFrame) -> dict[str, float]:
        rate, nights = held_back(flats, predict_rate), held_back(flats, predict_nights)
        return mean_errors(flats, pd.DataFrame({"rate_usd": rate, "nights_share": nights}), eur_per_usd)

    return {
        "flats": len(tuning),
        "flagged": int(flagged.sum()),
        "all_flats": score(tuning),
        "without_flagged": score(tuning[~flagged]),
    }


def write_check(root: Path, flagged: pd.DataFrame) -> bool:
    """Write the fullest flagged Tirana flats. A file a person has started to fill in is kept."""
    path = root / CHECK
    if is_filled_in(path, TO_FILL_IN):
        return False
    shown = flagged.sort_values("nights_share", ascending=False, kind="stable").head(SHOWN)
    table = pd.DataFrame(
        {
            "airbnb": airbnb_links(root, shown["flat_id"]),
            "booked_percent": (shown["nights_share"] * 100).round(1).to_list(),
            **{name: shown[name].to_list() for name in ("full_months", "reviews", "bedrooms")},
        }
    )
    table.assign(**dict.fromkeys(TO_FILL_IN, "")).to_csv(path, index=False)
    return True


def measure_suspicious(root: Path = Path(".")) -> tuple[dict, bool]:
    """Flag, compare, score and save. Also returns whether the list was written."""
    flats = add_signs(pd.concat([load_tuning(root), load_other_cities(root)], ignore_index=True), root)
    rule, here = check_rule(flats), flats["is_tirana"]
    flagged = rule["flagged"]
    number = int(flagged.sum())
    both = int((flagged & second_opinion(flats, number)).sum())
    tuning = add_step_1(flats[here], train_price(root))
    tuning = add_step_1_nights(tuning, train_nights(root))
    scores = {
        "rule": {
            "nights_share_from": ALMOST_FULL,
            "or_full_months_from": FULL_MONTHS,
            "and_reviews_up_to": FEW_REVIEWS,
        },
        "tuning": count(flats[here], rule[here]),
        "other_cities": count(flats[~here], rule[~here]),
        "isolation_forest": {
            "flagged": number,
            "flagged_by_both": both,
            "agreement_percent": round(both / number * 100, 1) if number else None,
        },
        "scores": compare_scores(tuning, flagged[here], root),
    }
    save_scores(root, "suspicious", scores)
    return scores, write_check(root, flats[here & flagged])


if __name__ == "__main__":
    result, written = measure_suspicious()
    print(pd.DataFrame({name: result[name] for name in ("tuning", "other_cities")}).to_string())
    print("isolation forest", result["isolation_forest"])
    print(
        pd.DataFrame({name: result["scores"][name] for name in ("all_flats", "without_flagged")}).to_string()
    )
    print(
        f"{CHECK}:",
        f"{min(result['tuning']['flagged'], SHOWN)} flats" if written else "kept, it is filled in",
    )
