"""Step 1: learn the price from the other cities, never from Tirana. The target is the logarithm of the rate
divided by the typical (median) rate of the same city and source, so a model learns "20% dearer than usual
here" and not dollars. Folds are whole cities, and every city counts the same.

There are two versions: "europe" learns from all other cities, "similar" only from the city-break cities in
data/reference/similar_cities.json. Nights follow in a later task.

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


def fit_price(flats: pd.DataFrame, model: str, settings: dict, inputs: list[str]) -> Pipeline:
    """A price model learned from these flats. It stops if one of them is in Tirana."""
    if in_box(flats["lat"], flats["lng"]).any():
        raise ValueError("a Tirana flat is among the other cities")
    pipeline = build_pipeline(model, settings, inputs)
    return pipeline.fit(flats, np.log(relative_rate(flats)), model__sample_weight=city_weights(flats))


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


def error_percent(flats: pd.DataFrame, predicted: pd.Series) -> float:
    """How far off a prediction is on average, up or down, in percent of the real rate, if the typical rate
    of the city is known. First the average of each city, then the average of the cities."""
    off = (predicted / relative_rate(flats) - 1).abs() * 100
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
