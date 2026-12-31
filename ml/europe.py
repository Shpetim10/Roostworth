"""Step 1: learn the price and the nights from the other cities, never from Tirana. The target for the price
is the logarithm of the rate divided by the typical (median) rate of the same city and source, so a model
learns "20% dearer than usual here" and not dollars. The target for nights is the share of nights minus the
typical share of the same city and source. Folds are whole cities, and every city counts the same.

The nights model is chained to the price model. It gets the same inputs, the relative price that a price
model predicts, and the logarithm of the real price divided by the predicted one. That price model has never
seen the city of the flat. A new flat has no real price yet, so its ratio is 1 and the logarithm 0.

There are two versions: "europe" learns from all other cities, "similar" only from the city-break cities in
data/reference/similar_cities.json.

Input: the flats outside Tirana, the inputs that exist for every city, and the settings in
ml/best_params.json, which tune.py finds.
Output: fitted step 1 models and their errors on cities they have never seen.
"""

import json
from pathlib import Path

import numpy as np
import pandas as pd
from sklearn.model_selection import GroupKFold
from sklearn.pipeline import Pipeline

from ml.contract import in_box
from ml.features import FEATURE_LIST
from ml.pipelines import build_pipeline
from ml.split import load_other_cities

BEST_PARAMS = Path("ml/best_params.json")
SIMILAR_CITIES = Path("data/reference/similar_cities.json")

FOLDS = 5
CITY = ["country", "city"]  # two countries can share a city name
PRICE_INPUTS = ["predicted_relative_rate", "log_price_ratio"]  # what the nights model gets from the price


def read_inputs(root: Path = Path(".")) -> list[str]:
    """The inputs that exist for every city."""
    return json.loads((root / FEATURE_LIST).read_text(encoding="utf-8"))["every_city"]


def city_of(flats: pd.DataFrame) -> pd.Series:
    """The city of each flat, such as "Town, Country"."""
    return flats["city"].astype(str) + ", " + flats["country"].astype(str)


def only_similar(flats: pd.DataFrame, root: Path = Path(".")) -> pd.DataFrame:
    """The flats in the cities most like Tirana. A listed city that is not in the data is skipped."""
    similar = pd.DataFrame(json.loads((root / SIMILAR_CITIES).read_text(encoding="utf-8")))
    return flats[city_of(flats).isin(city_of(similar))]


def load_versions(root: Path = Path(".")) -> dict[str, pd.DataFrame]:
    """The flats each version learns from. None of them is in Tirana."""
    europe = load_other_cities(root)
    return {"europe": europe, "similar": only_similar(europe, root)}


def relative_rate(flats: pd.DataFrame) -> pd.Series:
    """The rate divided by the typical rate of the same city and source. 1.2 is 20% dearer than usual."""
    rate = flats["rate_usd"].astype("float64")
    return rate / rate.groupby([flats[name] for name in [*CITY, "source"]]).transform("median")


def relative_nights(flats: pd.DataFrame) -> pd.Series:
    """The share of nights minus the typical share of the same city and source. 0.1 is 10 points more."""
    share = flats["nights_share"].astype("float64")
    return share - share.groupby([flats[name] for name in [*CITY, "source"]]).transform("median")


def city_weights(flats: pd.DataFrame) -> pd.Series:
    """The weight of each flat. Every city adds up to the same, and the average weight is 1."""
    city = city_of(flats)
    flats_in_city = city.groupby(city).transform("size")
    return len(flats) / city.nunique() / flats_in_city


def city_folds(flats: pd.DataFrame) -> pd.Series:
    """The fold of each flat, 0 to 4. A city is never divided, also not over its sources."""
    folds = pd.Series(-1, index=flats.index)
    for number, (_, held_back) in enumerate(GroupKFold(FOLDS).split(flats, groups=city_of(flats))):
        folds.iloc[held_back] = number
    return folds


def fit_model(
    flats: pd.DataFrame,
    target: pd.Series,
    model: str,
    settings: dict,
    inputs: list[str],
    weights: pd.Series | None = None,
) -> Pipeline:
    """A model of the target learned from these flats. It stops if one of them is in Tirana. Without other
    weights, every city counts the same."""
    if in_box(flats["lat"], flats["lng"]).any():
        raise ValueError("a Tirana flat is among the other cities")
    pipeline = build_pipeline(model, settings, inputs)
    weights = city_weights(flats) if weights is None else weights
    return pipeline.fit(flats, target, model__sample_weight=weights)


def fit_price(flats: pd.DataFrame, model: str, settings: dict, inputs: list[str]) -> Pipeline:
    """A price model learned from these flats."""
    return fit_model(flats, np.log(relative_rate(flats)), model, settings, inputs)


def predict_relative_rate(pipeline: Pipeline, flats: pd.DataFrame) -> pd.Series:
    """The predicted rate as a multiple of the typical rate of the city."""
    return pd.Series(np.exp(pipeline.predict(flats)), index=flats.index)


def held_back_price(flats: pd.DataFrame, model: str, settings: dict, inputs: list[str]) -> pd.Series:
    """The relative rate of each flat, predicted by a model that has never seen its city."""
    folds = city_folds(flats)
    parts = []
    for fold in range(FOLDS):
        pipeline = fit_price(flats[folds != fold], model, settings, inputs)
        parts.append(predict_relative_rate(pipeline, flats[folds == fold]))
    return pd.concat(parts).loc[flats.index]


def add_price(flats: pd.DataFrame, predicted: pd.Series, ratio: pd.Series | float = 1.0) -> pd.DataFrame:
    """The flats with the two inputs that the nights model gets from the price: the predicted relative rate,
    and the logarithm of the real rate divided by the predicted one. The ratio is 1 for a new flat."""
    return flats.assign(**dict(zip(PRICE_INPUTS, [predicted, np.log(ratio)], strict=True)))


def add_held_back_price(flats: pd.DataFrame, best: dict, inputs: list[str]) -> pd.DataFrame:
    """The flats with their price inputs, from the best price model. It has never seen the city of a flat."""
    model = best["best"]
    predicted = held_back_price(flats, model, best["settings"][model], inputs)
    return add_price(flats, predicted, relative_rate(flats) / predicted)


def fit_nights(flats: pd.DataFrame, model: str, settings: dict, inputs: list[str]) -> Pipeline:
    """A nights model learned from these flats, with their real price ratios."""
    return fit_model(flats, relative_nights(flats), model, settings, [*inputs, *PRICE_INPUTS])


def predict_relative_nights(pipeline: Pipeline, flats: pd.DataFrame) -> pd.Series:
    """The predicted share of nights minus the typical share of the city."""
    return pd.Series(pipeline.predict(flats), index=flats.index)


def held_back_nights(
    flats: pd.DataFrame, model: str, settings: dict, inputs: list[str], real_ratio: bool = False
) -> pd.Series:
    """The relative nights of each flat, predicted by a model that has never seen the nights of its city.
    Each flat counts as a new one, with a price ratio of 1. The real ratio only shows how flattering it is."""
    folds = city_folds(flats)
    parts = []
    for fold in range(FOLDS):
        pipeline = fit_nights(flats[folds != fold], model, settings, inputs)
        unseen = flats[folds == fold]
        if not real_ratio:
            unseen = add_price(unseen, unseen["predicted_relative_rate"])
        parts.append(predict_relative_nights(pipeline, unseen))
    return pd.concat(parts).loc[flats.index]


def error_percent(flats: pd.DataFrame, predicted: pd.Series) -> float:
    """How far off a prediction is on average, up or down, in percent of the real rate, if the typical rate
    of the city is known. First the average of each city, then the average of the cities."""
    off = (predicted / relative_rate(flats) - 1).abs() * 100
    return float(off.groupby(city_of(flats)).mean().mean())


def error_points(flats: pd.DataFrame, predicted: pd.Series) -> float:
    """How far off the nights are on average, up or down, in percentage points of a year, if the typical share
    of the city is known. First the average of each city, then the average of the cities."""
    off = (predicted - relative_nights(flats)).abs() * 100
    return float(off.groupby(city_of(flats)).mean().mean())


def train_price(root: Path = Path(".")) -> dict[str, Pipeline]:
    """The best model of each version, with its saved settings, learned from all flats of the version."""
    best = json.loads((root / BEST_PARAMS).read_text(encoding="utf-8"))["price"]
    inputs = read_inputs(root)
    models = {}
    for version, flats in load_versions(root).items():
        model = best[version]["best"]
        models[version] = fit_price(flats, model, best[version]["settings"][model], inputs)
    return models


def train_nights(root: Path = Path(".")) -> dict[str, Pipeline]:
    """The best nights model of each version, with its saved settings, learned from all its flats."""
    best = json.loads((root / BEST_PARAMS).read_text(encoding="utf-8"))
    inputs = read_inputs(root)
    models = {}
    for version, flats in load_versions(root).items():
        flats = add_held_back_price(flats, best["price"][version], inputs)
        nights = best["nights"][version]
        models[version] = fit_nights(flats, nights["best"], nights["settings"][nights["best"]], inputs)
    return models
