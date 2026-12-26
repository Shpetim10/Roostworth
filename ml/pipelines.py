"""Build every candidate model, Ridge, Random Forest and HistGradientBoosting, with one shared pipeline
builder, so that all get the same preparation.

Input: a model name, its settings and the list of inputs.
Output: an unfitted pipeline.
"""

import numpy as np
from sklearn.compose import ColumnTransformer
from sklearn.ensemble import HistGradientBoostingRegressor, RandomForestRegressor
from sklearn.impute import SimpleImputer
from sklearn.linear_model import Ridge
from sklearn.pipeline import Pipeline
from sklearn.preprocessing import FunctionTransformer, StandardScaler

SEED = 42

# The settings here are fixed. tune.py searches for the others.
MODELS = {
    "ridge": lambda settings: Ridge(**settings),
    "random_forest": lambda settings: RandomForestRegressor(
        n_estimators=300, n_jobs=-1, random_state=SEED, **settings
    ),
    # Without early stopping, because that would hold back single flats and not whole cities.
    "hist_gradient_boosting": lambda settings: HistGradientBoostingRegressor(
        learning_rate=0.05, early_stopping=False, random_state=SEED, **settings
    ),
}
# A few flats have extreme values here, such as 1,000 minimum nights. The logarithm keeps them from
# deciding the slope of the Ridge model. The other two only look at the order, so nothing changes for them.
LONG_TAILED = ["min_nights", "cleaning_fee_usd", "distance_km", "distance_relative"]


def build_pipeline(model: str, settings: dict, inputs: list[str]) -> Pipeline:
    """Take the inputs, and no other column, by name. Empty values become the median of the training flats."""
    long_tailed = [name for name in inputs if name in LONG_TAILED]
    others = [name for name in inputs if name not in LONG_TAILED]
    columns = ColumnTransformer(
        [("log", FunctionTransformer(np.log1p), long_tailed), ("as_is", "passthrough", others)]
    )
    return Pipeline(
        [
            ("columns", columns),
            ("fill", SimpleImputer(strategy="median")),
            ("scale", StandardScaler()),
            ("model", MODELS[model](settings)),
        ]
    )
