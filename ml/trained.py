"""The objects that train.py saves and the prediction service loads. They live here and not in train.py,
because a saved object can only be loaded where its class can be imported.

None of them holds a row of a single flat. The ranges of the income and of the months need the price and
nights errors of the tuning flats, but without ids, positions or real values.

Input: flats with the inputs of ml/feature_list.json, their distance zone and zone_rent_level.
Output: low, likely and high rate, nights and income per flat, for the year and for each month, in dollars,
and the market group a flat competes in.
"""

from dataclasses import dataclass
from pathlib import Path

import pandas as pd
from sklearn.pipeline import Pipeline

from ml.clusters import MarketGroups, describe_flats
from ml.income import income_range
from ml.ranges import RANGES, distances
from ml.reasons import Averages
from ml.season import Months, Pattern, season_ranges, spread_year
from ml.tirana import add_level, add_step_1, add_step_1_nights, predict_rate

MODELS = Path("models")
MANIFEST = MODELS / "manifest.json"
FILES = {
    "price": "model.joblib",
    "nights": "nights.joblib",
    "ranges": "ranges.joblib",
    "season": "season.joblib",
    "groups": "clusters.joblib",
}
HEX_TABLE = "hex_table.parquet"  # the cells of the map
DOTS = "dots.parquet"  # the rounded positions of our Tirana flats
SAVED = [*FILES.values(), HEX_TABLE, DOTS]


@dataclass(frozen=True)
class PriceModel:
    """Step 1 from the other cities with the correction for Tirana on top."""

    # By version. "europe" is always there, because nights and ranges start from it too.
    step_1: dict[str, Pipeline]
    correction: Pipeline
    option: dict  # the settings of the correction, with the version of step 1 it uses
    baseline: pd.DataFrame  # for look_up_baseline() of ml/baseline.py
    averages: Averages  # for explain_rate() of ml/reasons.py
    typical_km: float  # distance_relative of a new flat is its distance_km divided by this

    def add_step_1(self, flats: pd.DataFrame) -> pd.DataFrame:
        """The flats with the first prediction, which every other prediction needs."""
        return add_step_1(flats, self.step_1)

    def predict(self, flats: pd.DataFrame) -> pd.Series:
        """The rate in dollars. The flats need the first prediction of the price."""
        return predict_rate(self.correction, flats, self.option)


@dataclass(frozen=True)
class NightsModel:
    """Step 1 for nights from the other cities, plus the level of Tirana."""

    step_1: Pipeline
    level: float

    def add_step_1(self, flats: pd.DataFrame) -> pd.DataFrame:
        """The flats with the first prediction of nights, as new flats without a real price."""
        return add_step_1_nights(flats, {"europe": self.step_1})

    def predict(self, flats: pd.DataFrame) -> pd.Series:
        """The share of nights. The flats need the first prediction of the price."""
        return add_level(self.add_step_1(flats), self.level)


@dataclass(frozen=True)
class RangeModel:
    """What turns likely values into ranges. The first two have the keys "rate" and "nights"."""

    percentiles: dict[str, dict[str, Pipeline]]
    widen_by: dict[str, float]
    errors: pd.DataFrame  # the paired errors of rate and nights, one row per pair


@dataclass(frozen=True)
class SeasonModel:
    """The average month of Tirana, the same for every flat, and what turns twelve months into ranges."""

    pattern: Pattern
    errors: Months  # one row per tuning flat, one column per month

    def predict(self, rate: pd.Series, nights: pd.Series) -> dict[str, dict[str, pd.DataFrame]]:
        """The months of flats with this yearly rate and share of nights, in the currency of the rate: the
        keys are "nights", "rate", "income" and "seasons", and in each "low", "likely" and "high"."""
        return season_ranges(spread_year(rate, nights, self.pattern), self.errors)


@dataclass(frozen=True)
class MarketModel:
    """The market groups with their names."""

    groups: MarketGroups
    usual_rate: float  # of Tirana, in dollars
    closest: float  # distance_relative of the tuning flat closest to the centre
    about: pd.DataFrame  # one row per group: name, description, size, typical_rate in dollars, typical_stay

    def predict(self, flats: pd.DataFrame, rate: pd.Series) -> pd.DataFrame:
        """The row of `about` for each Tirana flat, which would cost `rate` dollars per night.

        A flat closer to the centre than any of ours counts as far away as our closest one. Otherwise the
        logarithm of its distance would outweigh everything else we know about it."""
        near = flats.assign(distance_relative=flats["distance_relative"].clip(lower=self.closest))
        found = self.groups.place(describe_flats(near, rate / self.usual_rate))
        return self.about.loc[found].set_axis(flats.index)


def predict_ranges(
    price: PriceModel, nights: NightsModel, ranges: RangeModel, flats: pd.DataFrame
) -> dict[str, pd.DataFrame]:
    """Low, likely and high of each flat: rate in dollars, nights as a share, income in dollars per year."""
    flats = nights.add_step_1(price.add_step_1(flats))
    likely = {"rate": price.predict(flats), "nights": nights.predict(flats)}
    found = {
        target: RANGES[target](
            likely[target], distances(flats, ranges.percentiles[target], target), ranges.widen_by[target]
        )
        for target in likely
    }
    return {**found, "income": income_range(likely["rate"], likely["nights"], ranges.errors)}
