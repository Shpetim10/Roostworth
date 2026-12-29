"""Find the real flats most like a new one: the tuning flats of Tirana with the smallest differences in rooms,
amenities, shortest stay, cleaning fee and distance. Prices and nights are shown, but never used to choose.

The differences have different units, so each is divided by the typical difference between two of our flats.
Then they are added up. Bedrooms count three times, because a flat of another size is a poor comparison. All
amenities together count as one, or they would outweigh everything else.

Positions are rounded before anything is measured. With exact ones, a few requests from different pins would
be enough to work out where a flat stands.

Input: the tuning half, which is not in Git, a flat and a pin.
Output: the answer of /similar, in euros.
"""

from pathlib import Path

import pandas as pd

from api.schemas import POSITION_DECIMALS, FlatAtPin, RoundedPin, SimilarAnswer, SimilarFlat
from ml.features import AMENITY_COLUMNS, FEATURES, ROOMS
from ml.predict import Predictor
from ml.split import load_tuning
from ml.zones import km_to_each

SHOWN = 15
NUMBERS = [*ROOMS, "min_nights", "cleaning_fee_usd"]
AMENITIES = list(AMENITY_COLUMNS)
WEIGHTS = {"bedrooms": 3}  # everything else counts once


class NoListings(RuntimeError):
    """The table with the real flats is not on this computer."""


def differences(flats: pd.DataFrame, flat: pd.DataFrame, km) -> pd.DataFrame:
    """How far each flat is from the one row of `flat`, one column per input. Empty if either is unknown."""
    numbers = (flats[NUMBERS] - flat[NUMBERS].iloc[0]).abs()
    amenities = (flats[AMENITIES] != flat[AMENITIES].iloc[0]).sum(axis=1)
    return numbers.assign(amenities=amenities, km=km)


class SimilarFlats:
    """The tuning flats without ids and exact positions, reusable across requests."""

    def __init__(self, root: Path = Path(".")) -> None:
        if not (root / FEATURES).exists():
            raise NoListings(
                f"{FEATURES} is missing. It is not in Git, because it holds real listings. Get it from your "
                "teammate, or build it as docs/runbook.md describes"
            )
        columns = ["lat", "lng", *NUMBERS, *AMENITIES, "rate_usd", "nights_share"]
        flats = load_tuning(root)[columns]
        self.flats = flats.round({"lat": POSITION_DECIMALS, "lng": POSITION_DECIMALS})
        every_pair = [
            differences(self.flats, self.flats.loc[[number]], self.km_from(flat["lat"], flat["lng"]))
            for number, flat in self.flats.iterrows()
        ]
        self.typical = pd.concat(every_pair).mean()

    def km_from(self, lat: float, lng: float):
        return km_to_each(lat, lng, self.flats)[0]

    def answer(self, request: FlatAtPin, predictor: Predictor) -> SimilarAnswer:
        """The most similar flats, the closest match first."""
        flat = predictor.describe(request.flat, pd.DataFrame(index=[0]))
        gaps = differences(self.flats, flat, self.km_from(request.pin.lat, request.pin.lng))
        # What nobody knows counts as a typical difference.
        shares = (gaps / self.typical).fillna(1)
        total = shares.mul(pd.Series(WEIGHTS), fill_value=1).sum(axis=1)
        found = self.flats.assign(km=gaps["km"]).loc[total.sort_values(kind="stable").index[:SHOWN]]
        return SimilarAnswer(
            example=False,
            model_version=predictor.version,
            data_date=predictor.data_date,
            flats=[
                SimilarFlat(
                    position=RoundedPin(lat=row["lat"], lng=row["lng"]),
                    **{
                        name: None if pd.isna(row[name]) else int(row[name])
                        for name in ("bedrooms", "guests")
                    },
                    rate=row["rate_usd"] * predictor.eur_per_usd,
                    nights=row["nights_share"],
                    distance=row["km"],
                )
                for row in found.to_dict("records")
            ],
        )
