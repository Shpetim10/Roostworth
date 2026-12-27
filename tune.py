"""Tune the candidate models for price and nights once, with five folds of whole cities, and save the
settings with the lowest error. A model is always judged on cities it has never seen, and a nights model on
flats without a real price. Tirana is not used.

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
    add_held_back_price,
    city_of,
    error_percent,
    error_points,
    held_back_nights,
    held_back_price,
    load_versions,
    only_similar,
    read_inputs,
)

# For each target: the held-back predictions, the error, its unit, and the value of a typical flat.
TARGETS = {
    "price": (held_back_price, error_percent, "percent", 1.0),
    "nights": (held_back_nights, error_points, "points", 0.0),
}
SEARCH = {
    "ridge": {"alpha": [1, 10, 100, 1000, 10000]},
    "random_forest": {"min_samples_leaf": [2, 5, 10, 20], "max_features": [0.2, 0.33, 0.5]},
    "hist_gradient_boosting": {
        "max_iter": [50, 100, 300, 600],
        "max_leaf_nodes": [7, 15, 31],
        "min_samples_leaf": [20, 100],
    },
}


def tune_model(
    flats: pd.DataFrame, model: str, inputs: list[str], target: str = "price"
) -> tuple[dict, pd.Series]:
    """The settings with the lowest error, and the held-back predictions they give."""
    held_back, error, _, _ = TARGETS[target]
    tried = []
    for values in product(*SEARCH[model].values()):
        settings = dict(zip(SEARCH[model], values, strict=True))
        predicted = held_back(flats, model, settings, inputs)
        tried.append((error(flats, predicted), settings, predicted))
    _, settings, predicted = min(tried, key=lambda result: result[0])
    return settings, predicted


def tune_version(
    flats: pd.DataFrame, inputs: list[str], root: Path, target: str = "price"
) -> tuple[dict, dict]:
    """The settings and the errors of every model. The similar cities also get an error of their own, so
    that both versions can be compared on the same flats."""
    _, error, unit, typical = TARGETS[target]
    similar = only_similar(flats, root)

    def errors_of(predicted: pd.Series) -> dict[str, float]:
        return {
            f"error_{unit}": round(error(flats, predicted), 2),
            f"error_{unit}_similar_cities": round(error(similar, predicted.loc[similar.index]), 2),
        }

    settings, errors = {}, {}
    for model in SEARCH:
        settings[model], predicted = tune_model(flats, model, inputs, target)
        errors[model] = errors_of(predicted)
        print(f"  {model}: {errors[model]} with {settings[model]}", flush=True)
    best = min(errors, key=lambda model: errors[model][f"error_{unit}"])
    scores = {
        "flats": len(flats),
        "cities": int(city_of(flats).nunique()),
        f"always_the_typical_{target}": errors_of(pd.Series(typical, index=flats.index)),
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


def tune_nights(root: Path = Path(".")) -> dict:
    """Tune both versions of the nights model, then save the settings and the errors. The price must be tuned
    first. The best model also gets its error with real price ratios, which no new flat has."""
    inputs = read_inputs(root)
    path = root / BEST_PARAMS
    saved = json.loads(path.read_text(encoding="utf-8"))
    best, scores = {}, {"folds": FOLDS}
    for version, flats in load_versions(root).items():
        print(f"{version}: {len(flats)} flats", flush=True)
        flats = add_held_back_price(flats, saved["price"][version], inputs)
        best[version], scores[version] = tune_version(flats, inputs, root, "nights")
        model = best[version]["best"]
        flattered = held_back_nights(flats, model, best[version]["settings"][model], inputs, real_ratio=True)
        scores[version]["best_with_real_ratios"] = {"error_points": round(error_points(flats, flattered), 2)}
    path.write_text(json.dumps({**saved, "nights": best}, indent=2) + "\n", encoding="utf-8")
    save_scores(root, "nights_other_cities", scores)
    return scores


if __name__ == "__main__":
    for tune_target in (tune_price, tune_nights):
        for name, result in tune_target().items():
            print(f"{name}: {result}")
