"""Predict one flat, at a pin or in every hexagon, from the saved models. Loads them once, only if they are
the files that train.py described in models/manifest.json, and never trains.

The models work in US dollars, the answer is in euros.

Input: the files in models/, the places in data/map/, the reference tables in data/reference/, and a flat.
No listing data is read.
Output: the answers of /predict, /season, /segment and /predict-grid.
"""

import hashlib
import json
from datetime import date
from pathlib import Path

import h3
import joblib
import pandas as pd
import sklearn
from threadpoolctl import ThreadpoolController

from api.schemas import (
    AreaFacts,
    Flat,
    FlatAtPin,
    GridAnswer,
    GridCell,
    GridRequest,
    LearnedFrom,
    Month,
    PredictAnswer,
    Reason,
    RoundedPin,
    SeasonAnswer,
    SegmentAnswer,
    SegmentRequest,
    Upgrade,
    UsualSummer,
)
from ml.baseline import VALIDATION, look_up_baseline
from ml.clusters import RULE
from ml.contract import CURRENCY
from ml.features import AMENITY_COLUMNS, ROOMS, location_inputs, read_places
from ml.hexagons import has_centre_on_the_map
from ml.income import PRICE_VERSION
from ml.reasons import explain_rate, upgrades
from ml.rent import RentEstimator
from ml.season import MONTHS
from ml.trained import DOTS, FILES, HEX_TABLE, MANIFEST, MODELS, SAVED, predict_ranges
from ml.zones import read_zones


class WrongModels(RuntimeError):
    """The saved models are not the ones we trained, or cannot be trusted with this scikit-learn."""


def check_models(root: Path = Path(".")) -> dict:
    """The manifest, if every file fits it. Nothing is loaded before that, because loading a saved object runs
    code from the file."""
    again = "Take the files in models/ from Git again, or make new ones with: python train.py"
    if not (root / MANIFEST).exists():
        raise WrongModels(f"{MANIFEST} is missing. {again}")
    manifest = json.loads((root / MANIFEST).read_text(encoding="utf-8"))
    if manifest["scikit_learn_version"] != sklearn.__version__:
        raise WrongModels(
            f"The models were saved with scikit-learn {manifest['scikit_learn_version']}, but "
            f"{sklearn.__version__} is installed. Run: python -m pip install -r requirements.txt"
        )
    for file in SAVED:
        path = root / MODELS / file
        if not path.exists():
            raise WrongModels(f"{MODELS / file} is missing. {again}")
        if hashlib.sha256(path.read_bytes()).hexdigest() != manifest["sha256"].get(file):
            raise WrongModels(
                f"{MODELS / file} is not the file described in {MANIFEST}, its SHA-256 differs. {again}"
            )
    return manifest


def short_version(code_version: str) -> str:
    """The first 7 characters of the commit, with "-changed" if the code differed from it."""
    commit, changed, _ = code_version.partition("-changed")
    return commit[:7] + changed


class Predictor:
    """The saved models and the tables around them, reusable across requests without network access."""

    def __init__(self, root: Path = Path(".")) -> None:
        manifest = check_models(root)
        self.version = short_version(manifest["code_version"])
        self.data_date = date.fromisoformat(manifest["data_date"])
        self.price, self.nights, self.ranges, self.months, self.groups = (
            joblib.load(root / MODELS / FILES[name])
            for name in ("price", "nights", "ranges", "season", "groups")
        )
        self.threads = ThreadpoolController()
        self.hexagons = pd.read_parquet(root / MODELS / HEX_TABLE).set_index("cell", drop=False)
        self.on_the_map = self.hexagons[self.hexagons["cell"].map(has_centre_on_the_map)]
        dots = pd.read_parquet(root / MODELS / DOTS)
        self.dots = [RoundedPin(**dot) for dot in dots.to_dict("records")]
        self.places, self.zones, self.rent = read_places(root), read_zones(root), RentEstimator(root)
        self.eur_per_usd = json.loads((root / CURRENCY).read_text(encoding="utf-8"))["eur_per_usd"]
        scores = json.loads((root / VALIDATION).read_text(encoding="utf-8"))
        self.errors = scores["price_tirana"]["versions"][PRICE_VERSION]
        others = scores["price_other_cities"]["europe"]
        self.learned_from = LearnedFrom(
            tirana_flats=scores["price_tirana"]["flats"],
            other_city_flats=others["flats"],
            other_cities=others["cities"],
        )
        summer = scores["rhythm"][RULE]
        found = summer["tirana"]["summer_share_percent"]
        self.usual_summer = UsualSummer(
            share=found["value"] / 100,
            low=found["low"] / 100,
            high=found["high"] / 100,
            even_year=summer["even_year_percent"] / 100,
        )

    def describe(self, flat: Flat, places: pd.DataFrame) -> pd.DataFrame:
        """The flat in each of these places, with the inputs of the models as ml/features.py makes them. What
        the user left empty stays empty."""
        fee = flat.cleaning_fee
        numbers = {
            **{name: getattr(flat, name) for name in ROOMS},
            "min_nights": flat.min_nights,
            "professional_management": flat.professional_management,
            "cleaning_fee_usd": None if fee is None else fee / self.eur_per_usd,
            **{column: column.removeprefix("amenity_") in flat.amenities for column in AMENITY_COLUMNS},
        }
        same = pd.DataFrame([numbers] * len(places)).astype("float64")
        return pd.concat([same, places.reset_index(drop=True)], axis=1)

    def one_thread(self):
        """For the time of one answer. The app asks several questions at once. With a thread per processor for
        each of them, the threads wait for each other, and the answers take much longer."""
        return self.threads.limit(limits=1, user_api="openmp")

    def earnings(self, flats: pd.DataFrame) -> list[dict]:
        """Rate and income in euros and the nights, each with its range, for each flat."""
        found = predict_ranges(self.price, self.nights, self.ranges, flats)
        rows = {
            "rate": (found["rate"] * self.eur_per_usd).to_dict("records"),
            "nights": found["nights"].to_dict("records"),
            "income": (found["income"] * self.eur_per_usd).to_dict("records"),
        }
        return [dict(zip(rows, row, strict=True)) for row in zip(*rows.values(), strict=True)]

    def area(self, cell: str) -> dict:
        """The fields of AreaFacts: what we know about a hexagon, measured from its centre."""
        here = self.hexagons.loc[cell]
        zone = here["distance_zone"]
        return {
            **{name: here[name] for name in ("cell", "distance_zone", "zone_rent_level")},
            "evidence": int(here["evidence"]),
            "uncertain": bool(here["uncertain"]),
            "typical_error": self.errors["zones"][zone]["rate_error_percent"] / 100,
            "typical_error_city": self.errors["rate_error_percent"]["value"] / 100,
        }

    def at_pin(self, request: FlatAtPin) -> pd.DataFrame:
        """The inputs of one flat at its pin."""
        pin = request.pin
        here = location_inputs(pin.lat, pin.lng, self.places, self.zones, self.price.typical_km)
        return self.describe(request.flat, here)

    def predict(self, request: FlatAtPin) -> PredictAnswer:
        """Everything /predict answers, in euros and not rounded."""
        price, flat = self.price, self.at_pin(request)
        parts = (price.step_1[price.option["step_1"]], price.correction, price.option)
        base, steps = explain_rate(*parts, price.averages, flat, self.eur_per_usd)
        gains = upgrades(
            *parts, lambda flats: self.nights.predict(price.add_step_1(flats)), flat, self.eur_per_usd
        )
        return PredictAnswer(
            example=False,
            model_version=self.version,
            data_date=self.data_date,
            **self.earnings(flat)[0],
            baseline_rate=look_up_baseline(price.baseline, flat)["rate_usd"].iloc[0] * self.eur_per_usd,
            base_rate=base,
            reasons=[Reason(**step) for step in steps],
            upgrades=[Upgrade(**gain) for gain in gains],
            area=AreaFacts(**self.area(flat["cell"].iloc[0])),
        )

    def season(self, request: FlatAtPin) -> SeasonAnswer:
        """Everything /season answers. The months divide the likely yearly figures of /predict."""
        year = self.earnings(self.at_pin(request))[0]
        rate, nights = (pd.Series([year[name]["likely"]]) for name in ("rate", "nights"))
        found = self.months.predict(rate, nights)

        def ends(name: str, column: int | str) -> dict[str, float]:
            return {end: table[column].iloc[0] for end, table in found[name].items()}

        return SeasonAnswer(
            example=False,
            model_version=self.version,
            data_date=self.data_date,
            months=[
                Month(month=month, **{name: ends(name, month) for name in ("nights", "rate", "income")})
                for month in MONTHS
            ],
            winter_income=ends("seasons", "winter"),
            summer_income=ends("seasons", "summer"),
            usual_summer=self.usual_summer,
        )

    def segment(self, request: SegmentRequest) -> SegmentAnswer:
        """Everything /segment answers. The group follows from the flat, its pin and its predicted price."""
        rate = pd.Series([request.rate / self.eur_per_usd])
        group = self.groups.predict(self.at_pin(request), rate).iloc[0]
        return SegmentAnswer(
            example=False,
            model_version=self.version,
            data_date=self.data_date,
            name=group["name"],
            size=group["size"],
            typical_rate=group["typical_rate"] * self.eur_per_usd,
            typical_stay=None if pd.isna(group["typical_stay"]) else group["typical_stay"],
            description=group["description"],
        )

    def predict_grid(self, request: GridRequest) -> GridAnswer:
        """Everything /predict-grid answers. All hexagons are predicted at once."""
        cells = self.on_the_map["cell"]
        lat, lng = zip(*map(h3.cell_to_latlng, cells), strict=True)
        rents = self.rent.typical_rents(lat, lng, request.flat.bedrooms) or [None] * len(cells)
        earnings = self.earnings(self.describe(request.flat, self.on_the_map))
        return GridAnswer(
            example=False,
            model_version=self.version,
            data_date=self.data_date,
            cells=[
                GridCell(**self.area(cell), **earned, typical_rent=rent)
                for cell, earned, rent in zip(cells, earnings, rents, strict=True)
            ],
            flats=self.dots,
            learned_from=self.learned_from,
            usual_summer=self.usual_summer,
        )
