"""Predict one flat from the saved models. Loads them once, only if they are the files that train.py described
in models/manifest.json, and never trains.

The models work in US dollars, the answer is in euros.

Input: the files in models/, the places in data/map/, the reference tables in data/reference/, and a flat at a
pin. No listing data is read.
Output: the answer of /predict.
"""

import hashlib
import json
from datetime import date
from pathlib import Path

import h3
import joblib
import pandas as pd
import sklearn

from api.schemas import (
    AreaFacts,
    FlatAtPin,
    PredictAnswer,
    Range,
    Reason,
    ShareRange,
    Upgrade,
)
from ml.baseline import VALIDATION, look_up_baseline
from ml.contract import CURRENCY, H3_RESOLUTION
from ml.features import AMENITY_COLUMNS, ROOMS, SKANDERBEG_SQUARE, read_places, tirana_columns
from ml.hexagons import FEW_FLATS
from ml.income import PRICE_VERSION
from ml.reasons import explain_rate, upgrades
from ml.trained import FILES, HEX_TABLE, MANIFEST, MODELS, predict_ranges
from ml.zones import km_between, read_zones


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
    for file in [*FILES.values(), HEX_TABLE]:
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
        self.price, self.nights, self.ranges = (
            joblib.load(root / MODELS / FILES[name]) for name in ("price", "nights", "ranges")
        )
        self.evidence = pd.read_parquet(root / MODELS / HEX_TABLE).set_index("cell")["evidence"]
        self.places, self.zones = read_places(root), read_zones(root)
        self.eur_per_usd = json.loads((root / CURRENCY).read_text(encoding="utf-8"))["eur_per_usd"]
        scores = json.loads((root / VALIDATION).read_text(encoding="utf-8"))["price_tirana"]["versions"]
        self.errors = scores[PRICE_VERSION]

    def describe(self, request: FlatAtPin) -> pd.DataFrame:
        """The inputs of the models, as ml/features.py makes them. What the user left empty stays empty."""
        flat, pin = request.flat, request.pin
        km = float(km_between(pin.lat, pin.lng, *SKANDERBEG_SQUARE))
        fee, manager = flat.cleaning_fee, flat.professional_management
        numbers = {
            **{name: getattr(flat, name) for name in ROOMS},
            "min_nights": flat.min_nights,
            "professional_management": manager,
            "cleaning_fee_usd": None if fee is None else fee / self.eur_per_usd,
            **{column: column.removeprefix("amenity_") in flat.amenities for column in AMENITY_COLUMNS},
            "distance_km": km,
            "distance_relative": km / self.price.typical_km,
        }
        here = tirana_columns(pin.lat, pin.lng, self.places, self.zones)
        return pd.concat([pd.DataFrame([numbers]).astype("float64"), here], axis=1)

    def area(self, cell: str) -> AreaFacts:
        """What we know about a hexagon, measured from its centre."""
        here = tirana_columns(*h3.cell_to_latlng(cell), self.places, self.zones).iloc[0]
        evidence = int(self.evidence[cell])
        return AreaFacts(
            cell=cell,
            distance_zone=here["distance_zone"],
            zone_rent_level=here["zone_rent_level"],
            evidence=evidence,
            uncertain=evidence < FEW_FLATS,
            typical_error=self.errors["zones"][here["distance_zone"]]["rate_error_percent"] / 100,
            typical_error_city=self.errors["rate_error_percent"]["value"] / 100,
        )

    def predict(self, request: FlatAtPin) -> PredictAnswer:
        """Everything /predict answers, in euros and not rounded."""
        flat, price = self.describe(request), self.price
        found = predict_ranges(price, self.nights, self.ranges, flat)
        parts = (price.step_1[price.option["step_1"]], price.correction, price.option)
        base, steps = explain_rate(*parts, price.averages, flat, self.eur_per_usd)
        gains = upgrades(
            *parts, lambda flats: self.nights.predict(price.add_step_1(flats)), flat, self.eur_per_usd
        )
        return PredictAnswer(
            example=False,
            model_version=self.version,
            data_date=self.data_date,
            rate=Range(**(found["rate"].iloc[0] * self.eur_per_usd)),
            nights=ShareRange(**found["nights"].iloc[0]),
            income=Range(**(found["income"].iloc[0] * self.eur_per_usd)),
            baseline_rate=look_up_baseline(price.baseline, flat)["rate_usd"].iloc[0] * self.eur_per_usd,
            base_rate=base,
            reasons=[Reason(**step) for step in steps],
            upgrades=[Upgrade(**gain) for gain in gains],
            area=self.area(h3.latlng_to_cell(request.pin.lat, request.pin.lng, H3_RESOLUTION)),
        )
