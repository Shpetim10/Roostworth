"""Count the real flats around every H3 cell a pin can fall in. The count says how much we know about a place.
It covers both halves of Tirana, because a number of flats reveals no price.

Input: the positions in data/processed/features.parquet, never a price or nights.
Output: models/hex_table.parquet, so that the prediction service does not need the flats.
"""

from pathlib import Path

import h3
import numpy as np
import pandas as pd

from api.schemas import Pin
from ml.contract import H3_RESOLUTION
from ml.features import FEATURES
from ml.zones import km_to_each

NEAR_KM = 1.0
FEW_FLATS = 10  # fewer real flats than this near a cell make its prediction uncertain


def cells_of_the_map() -> list[str]:
    """Every cell that touches the drawn map. At the edge, a cell can hold a pin although its centre lies
    outside."""
    limits = Pin.model_json_schema()["properties"]
    (south, north), (west, east) = (
        (limits[name]["minimum"], limits[name]["maximum"]) for name in ("lat", "lng")
    )
    drawn = h3.LatLngPoly([(south, west), (south, east), (north, east), (north, west)])
    return sorted(h3.h3shape_to_cells_experimental(drawn, H3_RESOLUTION, contain="overlap"))


def count_flats(cells: list[str], flats: pd.DataFrame) -> pd.DataFrame:
    """The number of flats within 1 km of the centre of each cell."""
    lat, lng = np.array([h3.cell_to_latlng(cell) for cell in cells]).T
    return pd.DataFrame({"cell": cells, "evidence": (km_to_each(lat, lng, flats) <= NEAR_KM).sum(axis=1)})


def build_hex_table(root: Path = Path(".")) -> pd.DataFrame:
    """One row per cell. Reads only where the flats are."""
    flats = pd.read_parquet(root / FEATURES, columns=["is_tirana", "lat", "lng"])
    return count_flats(cells_of_the_map(), flats[flats["is_tirana"]])
