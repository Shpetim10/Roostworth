"""Take the median rate and share of nights of flats with the same bedrooms in the same distance zone. With
too few such flats, use the same bedrooms in the whole city. If the city has none either, use the closest
number of bedrooms. Score it on the tuning half with folds of whole H3 cells, so that a flat is never
predicted from its neighbours.

Input: the tuning half, a flat's distance zone and bedrooms, and data/reference/currency.json.
Output: a baseline rate and share of nights, and the scores in models/validation.json.
"""

import json
from pathlib import Path

import numpy as np
import pandas as pd
from sklearn.model_selection import GroupKFold

from ml.contract import CURRENCY
from ml.split import DISTANCE_ZONES, load_tuning

VALIDATION = Path("models/validation.json")

TARGETS = ["rate_usd", "nights_share"]
MIN_SIMILAR = 5
FOLDS = 5
UNKNOWN = -1  # stands for unknown bedrooms in the saved medians


def similar_flats(known: pd.DataFrame, distance_zone: str, bedrooms: float) -> pd.DataFrame:
    """The known flats whose median is the baseline. With unknown bedrooms, that is every known flat."""
    if pd.isna(bedrooms):
        return known
    same = known[(known["bedrooms"] == bedrooms) & (known["distance_zone"] == distance_zone)]
    if len(same) >= MIN_SIMILAR:
        return same
    gap = (known["bedrooms"] - bedrooms).abs()  # 0 for the same bedrooms
    return known[gap == gap.min()]


def predict_baseline(known: pd.DataFrame, flats: pd.DataFrame) -> pd.DataFrame:
    """The baseline rate in dollars and share of nights of each flat, learned from the known flats only."""
    medians = [
        similar_flats(known, zone, bedrooms)[TARGETS].median()
        for zone, bedrooms in zip(flats["distance_zone"], flats["bedrooms"], strict=True)
    ]
    return pd.DataFrame(medians, index=flats.index, columns=TARGETS)


def baseline_medians(known: pd.DataFrame) -> pd.DataFrame:
    """The baseline for every distance zone and number of bedrooms, so that it works without the known flats.
    The last number is one more than any known flat has, and stands for every larger flat too."""
    numbers = [UNKNOWN, *range(int(known["bedrooms"].max()) + 2)]
    groups = pd.MultiIndex.from_product([DISTANCE_ZONES, numbers], names=["distance_zone", "bedrooms"])
    asked = (
        groups.to_frame(index=False).astype({"bedrooms": "float64"}).replace({"bedrooms": {UNKNOWN: np.nan}})
    )
    return predict_baseline(known, asked).set_index(groups)


def look_up_baseline(medians: pd.DataFrame, flats: pd.DataFrame) -> pd.DataFrame:
    """The same as predict_baseline(), from the saved medians."""
    largest = medians.index.get_level_values("bedrooms").max()
    bedrooms = flats["bedrooms"].clip(upper=largest).fillna(UNKNOWN).astype(int)
    groups = pd.MultiIndex.from_arrays([flats["distance_zone"], bedrooms])
    return medians.loc[groups].set_index(flats.index)


def cell_folds(flats: pd.DataFrame) -> pd.Series:
    """The fold of each flat, 0 to 4. A cell is never divided, and the row order does not matter."""
    folds = pd.Series(-1, index=flats.index)
    for number, (_, held_back) in enumerate(GroupKFold(FOLDS).split(flats, groups=flats["cell"])):
        folds.iloc[held_back] = number
    return folds


def held_back_baseline(flats: pd.DataFrame) -> pd.DataFrame:
    """The baseline of each flat, learned only from flats in the other folds."""
    folds = cell_folds(flats)
    parts = [predict_baseline(flats[folds != fold], flats[folds == fold]) for fold in range(FOLDS)]
    return pd.concat(parts).loc[flats.index]


def mean_errors(real: pd.DataFrame, predicted: pd.DataFrame, eur_per_usd: float) -> dict[str, float]:
    """How far off a prediction is on average, up or down. Every flat counts the same, whatever its fold.
    Percent is of the real rate. Nights are percentage points of a year."""
    off = (predicted[TARGETS] - real[TARGETS]).abs()
    return {
        "rate_error_eur": round(float(off["rate_usd"].mean() * eur_per_usd), 2),
        "rate_error_percent": round(float((off["rate_usd"] / real["rate_usd"]).mean() * 100), 1),
        "nights_error_points": round(float(off["nights_share"].mean() * 100), 1),
    }


def save_scores(root: Path, name: str, scores: dict) -> None:
    """Write the scores under their name in models/validation.json. Other scores in the file stay."""
    path = root / VALIDATION
    saved = json.loads(path.read_text(encoding="utf-8")) if path.exists() else {}
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_text(json.dumps({**saved, name: scores}, indent=2) + "\n", encoding="utf-8")


def score_baseline(root: Path = Path(".")) -> dict:
    """Score the baseline on the tuning half and save the result."""
    tuning = load_tuning(root)
    eur_per_usd = json.loads((root / CURRENCY).read_text(encoding="utf-8"))["eur_per_usd"]
    scores = {
        "flats": len(tuning),
        "cells": int(tuning["cell"].nunique()),
        "folds": FOLDS,
        **mean_errors(tuning, held_back_baseline(tuning), eur_per_usd),
    }
    save_scores(root, "baseline", scores)
    return scores


if __name__ == "__main__":
    for score, value in score_baseline().items():
        print(f"{score}: {value}")
