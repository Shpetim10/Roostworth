"""Estimate monthly rent from published asking rents, not from a trained model or signed contracts.

Use the geographically nearest zone's cluster base, then the apartment type, bounded floor area and
bounded feature adjustments. Every coefficient comes from data/reference/. No listing data is read.
"""

import hashlib
import json
from io import BytesIO
from math import sqrt
from pathlib import Path
from typing import get_args

import pandas as pd

from api.schemas import Range, RentAnswer, RentCluster, RentRequest, RentStep, RentType
from ml.zones import RENT_ZONES, km_to_each

ADJUSTMENTS = Path("data/reference/rent_adjustments.json")


class NoRentEstimate(ValueError):
    """The reference tables do not support this apartment type."""


class RentEstimator:
    """A fixed snapshot of the reference tables, reusable across requests without network access."""

    def __init__(self, root: Path = Path(".")) -> None:
        zone_path, adjustment_path = root / RENT_ZONES, root / ADJUSTMENTS
        zone_bytes = zone_path.read_bytes()
        adjustment_bytes = adjustment_path.read_bytes()
        self.adjustments = json.loads(adjustment_bytes.decode("utf-8-sig"))
        zones = pd.read_csv(BytesIO(zone_bytes), encoding="utf-8-sig")
        self.zones = zones.dropna(subset=["lat", "lng"]).reset_index(drop=True)
        if self.zones.empty:
            raise ValueError("the rent reference table has no zone centres")
        self.data_date = pd.Period(zones["month"].max(), freq="M").end_time.date()
        fingerprint = hashlib.sha256(zone_bytes + adjustment_bytes).hexdigest()[:12]
        self.version = f"rent-reference-{fingerprint}"

    def estimate(self, request: RentRequest) -> RentAnswer:
        """Apply the formula to a validated request, keeping full precision and explaining every step."""
        settings = self.adjustments
        if request.type not in settings["type_factor"]:
            raise NoRentEstimate(
                "This apartment type has no reference rent estimate; enter a known monthly rent instead."
            )

        distances = km_to_each([request.pin.lat], [request.pin.lng], self.zones)[0]
        zone = self.zones.iloc[distances.argmin()]
        base = float(zone["cluster_base_eur"])
        type_factor = settings["type_factor"][request.type]
        size_factor = 1.0
        if request.m2 is not None:
            size_factor = self._bounded(sqrt(request.m2 / settings["typical_m2"][request.type]), "size")
        subtotal = base * type_factor * size_factor
        steps = [
            RentStep(
                label=(
                    f"Reference estimate: {zone['zone']} (cluster {zone['cluster']}), published asking rents"
                ),
                factor=1.0,
                rent=base,
            ),
            RentStep(label=f"Apartment type: {request.type}", factor=type_factor, rent=base * type_factor),
            RentStep(
                label=(
                    "Floor area not provided: typical size" if request.m2 is None else "Floor area adjustment"
                ),
                factor=size_factor,
                rent=subtotal,
            ),
        ]
        feature_factor = 1.0
        for feature in request.features:
            factor = settings["features"][feature]
            feature_factor *= factor
            steps.append(
                RentStep(
                    label=feature.replace("_", " ").capitalize(),
                    factor=factor,
                    rent=subtotal * feature_factor,
                )
            )
        combined = self._bounded(feature_factor, "features_combined")
        if combined != feature_factor:
            steps.append(
                RentStep(
                    label="Combined feature adjustment limited to the reference bounds",
                    factor=combined / feature_factor,
                    rent=subtotal * combined,
                )
            )
        multiplier = type_factor * size_factor * combined
        share = settings["range"][request.type]
        others = [
            RentCluster(
                cluster=cluster,
                zones=group["zone"].tolist(),
                rent=self._range(float(group["cluster_base_eur"].iloc[0]) * multiplier, share),
            )
            for cluster, group in self.zones.groupby("cluster", sort=True)
            if cluster != zone["cluster"]
        ]
        return RentAnswer(
            example=False,
            model_version=self.version,
            data_date=self.data_date,
            rent=self._range(subtotal * combined, share),
            cluster=zone["cluster"],
            steps=steps,
            other_clusters=others,
        )

    def typical_rents(self, lat, lng, bedrooms: int) -> list[float] | None:
        """The rent at each position from the cluster and the type only, as estimate() gives it without a
        size or features. None if the type has no estimate."""
        flat_type = get_args(RentType)[min(bedrooms, len(get_args(RentType)) - 1)]
        factor = self.adjustments["type_factor"].get(flat_type)
        if factor is None:
            return None
        nearest = km_to_each(lat, lng, self.zones).argmin(axis=1)
        return (self.zones["cluster_base_eur"].iloc[nearest] * factor).tolist()

    def _bounded(self, value: float, name: str) -> float:
        """Apply the named lower and upper limits from the reference JSON."""
        limits = self.adjustments[name]
        return min(max(value, limits["min"]), limits["max"])

    @staticmethod
    def _range(rent: float, share: float) -> Range:
        """The reference percentage band, not a learned confidence interval."""
        return Range(low=rent * (1 - share), likely=rent, high=rent * (1 + share))
