"""Tune the candidate models once, with five folds of whole cities, and save the settings with the lowest
error. A model is always judged on cities it has never seen. Tirana is not used.

Input: the flats outside Tirana.
Output: the settings in ml/best_params.json and the errors in models/validation.json.
"""

import json
from itertools import product
from pathlib import Path

import pandas as pd

from ml.baseline import save_scores
from ml.europe import (
    BEST_PARAMS,
    FOLDS,
    city_of,
    error_percent,
    held_back_price,
    load_versions,
    only_similar,
    read_inputs,
)

SEARCH = {
    "ridge": {"alpha": [1, 10, 100, 1000, 10000]},
    "random_forest": {"min_samples_leaf": [2, 5, 10, 20], "max_features": [0.2, 0.33, 0.5]},
    "hist_gradient_boosting": {
        "max_iter": [50, 100, 300, 600],
        "max_leaf_nodes": [7, 15, 31],
        "min_samples_leaf": [20, 100],
    },
}


def tune_model(flats: pd.DataFrame, model: str, inputs: list[str]) -> tuple[dict, pd.Series]:
    """The settings with the lowest error, and the held-back predictions they give."""
    tried = []
    for values in product(*SEARCH[model].values()):
        settings = dict(zip(SEARCH[model], values, strict=True))
        predicted = held_back_price(flats, model, settings, inputs)
        tried.append((error_percent(flats, predicted), settings, predicted))
    _, settings, predicted = min(tried, key=lambda result: result[0])
    return settings, predicted


def tune_version(flats: pd.DataFrame, inputs: list[str], root: Path) -> tuple[dict, dict]:
    """The settings and the errors of every model. The similar cities also get an error of their own, so
    that both versions can be compared on the same flats."""
    similar = only_similar(flats, root)
    settings, errors = {}, {}
    for model in SEARCH:
        settings[model], predicted = tune_model(flats, model, inputs)
        errors[model] = {
            "error_percent": round(error_percent(flats, predicted), 2),
            "error_percent_similar_cities": round(error_percent(similar, predicted.loc[similar.index]), 2),
        }
        print(f"  {model}: {errors[model]} with {settings[model]}", flush=True)
    best = min(errors, key=lambda model: errors[model]["error_percent"])
    typical = pd.Series(1.0, index=flats.index)
    scores = {
        "flats": len(flats),
        "cities": int(city_of(flats).nunique()),
        "always_the_typical_price": {
            "error_percent": round(error_percent(flats, typical), 2),
            "error_percent_similar_cities": round(error_percent(similar, typical.loc[similar.index]), 2),
        },
        "models": errors,
        "best": best,
    }
    return {"best": best, "settings": settings}, scores


def tune_price(root: Path = Path(".")) -> dict:
    """Tune both versions of the price model, then save the settings and the errors."""
    inputs = read_inputs(root)
    best, scores = {}, {"folds": FOLDS}
    for version, flats in load_versions(root).items():
        print(f"{version}: {len(flats)} flats", flush=True)
        best[version], scores[version] = tune_version(flats, inputs, root)
    path = root / BEST_PARAMS
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_text(json.dumps({"price": best}, indent=2) + "\n", encoding="utf-8")
    save_scores(root, "price_other_cities", scores)
    return scores


if __name__ == "__main__":
    for name, result in tune_price().items():
        print(f"{name}: {result}")
