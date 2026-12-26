"""Find the nearest rent zone of a flat and its rent level: the rent of that zone divided by the middle of
all zones. "Periferi" is left out, because it is not one place.

Input: a flat's position and data/reference/rent_zones.csv.
Output: the nearest zone and zone_rent_level.
"""

from pathlib import Path

import numpy as np
import pandas as pd

RENT_ZONES = Path("data/reference/rent_zones.csv")
EARTH_KM = 6371.0


def km_between(lat, lng, other_lat, other_lng) -> np.ndarray:
    """Straight-line distance in km between positions in degrees (haversine)."""
    lat, lng, other_lat, other_lng = (
        np.radians(np.asarray(value, dtype=float)) for value in (lat, lng, other_lat, other_lng)
    )
    north, east = np.sin((other_lat - lat) / 2) ** 2, np.sin((other_lng - lng) / 2) ** 2
    return 2 * EARTH_KM * np.arcsin(np.sqrt(north + np.cos(lat) * np.cos(other_lat) * east))


def km_to_each(lat, lng, places: pd.DataFrame) -> np.ndarray:
    """One row per position, one column per row of `places`, which needs lat and lng."""
    lat, lng = np.atleast_1d(np.asarray(lat, dtype=float)), np.atleast_1d(np.asarray(lng, dtype=float))
    return km_between(lat[:, None], lng[:, None], places["lat"].to_numpy(), places["lng"].to_numpy())


def read_zones(root: Path = Path(".")) -> pd.DataFrame:
    """The zones with a centre: zone, rent in euros per month, zone_rent_level, lat and lng."""
    zones = pd.read_csv(root / RENT_ZONES, encoding="utf-8-sig")
    # The middle counts every zone, also the one without a centre.
    zones["zone_rent_level"] = zones["median_rent_eur"] / zones["median_rent_eur"].median()
    columns = ["zone", "median_rent_eur", "zone_rent_level", "lat", "lng"]
    return zones.dropna(subset=["lat", "lng"])[columns].reset_index(drop=True)


def nearest_zone(lat, lng, zones: pd.DataFrame) -> pd.DataFrame:
    """Per position: the nearest zone, its zone_rent_level and the distance to its centre in km."""
    distances = km_to_each(lat, lng, zones)
    nearest = distances.argmin(axis=1)
    found = zones.iloc[nearest][["zone", "zone_rent_level"]].reset_index(drop=True)
    return found.assign(zone_km=distances.min(axis=1))
