"""Describe every H3 cell of the map, and say where our real flats are. The map predicts at the centre of each
cell. Both halves of Tirana count, because a number of flats or a rounded position reveals no price.

Input: the positions in data/processed/features.parquet, never a price or nights. Also the places in data/map/
and the rent zones.
Output: models/hex_table.parquet and models/dots.parquet, so that the prediction service does not need the
flats.
"""

from pathlib import Path

import h3
import numpy as np
import pandas as pd

from api.schemas import POSITION_DECIMALS, Pin
from ml.contract import H3_RESOLUTION
from ml.features import FEATURES, location_inputs, read_places
from ml.zones import km_to_each, read_zones

NEAR_KM = 1.0
FEW_FLATS = 10  # fewer real flats than this near a cell make its prediction uncertain


def map_limits() -> dict[str, tuple[float, float]]:
    """The lowest and highest lat and lng of the drawn map."""
    limits = Pin.model_json_schema()["properties"]
    return {name: (limits[name]["minimum"], limits[name]["maximum"]) for name in ("lat", "lng")}


def cells_of_the_map() -> list[str]:
    """Every cell that touches the drawn map. At the edge, a cell can hold a pin although its centre lies
    outside."""
    (south, north), (west, east) = map_limits().values()
    drawn = h3.LatLngPoly([(south, west), (south, east), (north, east), (north, west)])
    return sorted(h3.h3shape_to_cells_experimental(drawn, H3_RESOLUTION, contain="overlap"))


def has_centre_on_the_map(cell: str) -> bool:
    """The map only shows these. Beyond its edge we have no places to count."""
    position = zip(h3.cell_to_latlng(cell), map_limits().values(), strict=True)
    return all(low <= value <= high for value, (low, high) in position)


def describe_cells(
    cells: list[str], flats: pd.DataFrame, places: pd.DataFrame, zones: pd.DataFrame, typical_km: float
) -> pd.DataFrame:
    """One row per cell: the location inputs at its centre, the number of real flats within 1 km of it, and
    whether that is few."""
    lat, lng = np.array([h3.cell_to_latlng(cell) for cell in cells]).T
    evidence = (km_to_each(lat, lng, flats) <= NEAR_KM).sum(axis=1)
    return location_inputs(lat, lng, places, zones, typical_km).assign(
        evidence=evidence, uncertain=evidence < FEW_FLATS
    )


def rounded_positions(flats: pd.DataFrame) -> pd.DataFrame:
    """Where the flats are, to about 100 m. Sorted, so that the order does not say which flat is which."""
    return flats[["lat", "lng"]].round(POSITION_DECIMALS).sort_values(["lat", "lng"], ignore_index=True)


def build_map_tables(root: Path, typical_km: float) -> tuple[pd.DataFrame, pd.DataFrame]:
    """The table of the cells, and the dots. Reads only where the flats are."""
    flats = pd.read_parquet(root / FEATURES, columns=["is_tirana", "lat", "lng"])
    flats = flats[flats["is_tirana"]]
    cells = describe_cells(cells_of_the_map(), flats, read_places(root), read_zones(root), typical_km)
    return cells, rounded_positions(flats)
