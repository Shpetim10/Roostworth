"""The reasons for a price, on made-up flats."""

from typing import get_args

import numpy as np
import pandas as pd
import pytest

from api.schemas import Amenity, Reason, Upgrade
from ml import reasons
from ml.features import AMENITY_COLUMNS
from ml.pipelines import build_pipeline
from ml.tirana import add_step_1, fit_rate, predict_rate

EUR_PER_USD = 0.5
OPTION = {
    "step_1": "europe",
    # The pipeline moves the distance to the front, so the order here is not the order of the model.
    "inputs": ["step_1_europe", "distance_km", "zone_rent_level", "places_cafe"],
    "alpha": 10,
}
ROOMS = ["bedrooms", "guests", "beds", "baths"]
INPUTS = [*ROOMS, "min_nights", "cleaning_fee_usd", *AMENITY_COLUMNS, "distance_km", "distance_relative"]
MODELS = {
    "ridge": {"alpha": 10},
    "random_forest": {"min_samples_leaf": 5, "max_features": 0.2},
    "hist_gradient_boosting": {"max_iter": 60, "max_leaf_nodes": 15, "min_samples_leaf": 20},
}


def made_up_flats(flats, seed):
    """Few different cleaning fees, so that many flats lie exactly on a split. Some values are empty."""
    random = np.random.default_rng(seed)
    table = pd.DataFrame(
        {
            **{name: random.integers(1, 7, flats).astype(float) for name in [*ROOMS, "min_nights"]},
            "cleaning_fee_usd": random.choice([0, 9, 9, 9, 16, 34.3], flats),
            **{name: random.integers(0, 2, flats).astype(float) for name in AMENITY_COLUMNS},
            "distance_km": random.exponential(1.5, flats),
            "distance_relative": random.exponential(1, flats),
            "zone_rent_level": random.uniform(0.7, 1.6, flats),
            "places_cafe": random.integers(0, 60, flats).astype(float),
        }
    )
    for name in ("cleaning_fee_usd", "min_nights"):
        table.loc[random.random(flats) < 0.1, name] = np.nan
    log_rate = (
        0.2 * table["bedrooms"]
        + 0.1 * table["guests"] * table["amenity_pool"]
        - 0.01 * table["cleaning_fee_usd"].fillna(9)
        - 0.1 * table["distance_km"]
        + 0.3 * table["zone_rent_level"]
    )
    table["rate_usd"] = 30 * np.exp(log_rate + random.normal(0, 0.1, flats))
    return table.set_index(table.index + 100)


@pytest.fixture(scope="module", params=MODELS)
def fitted(request):
    """Step 1 of one kind, the correction on top, and the flats the correction learned from."""
    others, known = made_up_flats(400, 1), made_up_flats(120, 2)
    step_1 = build_pipeline(request.param, MODELS[request.param], INPUTS)
    step_1.fit(others, np.log(others["rate_usd"] / others["rate_usd"].median()))
    known = add_step_1(known, {"europe": step_1})
    return step_1, fit_rate(known, OPTION), known


def rate_in_euros(step_1, correction, flats):
    return predict_rate(correction, add_step_1(flats, {"europe": step_1}), OPTION) * EUR_PER_USD


def test_the_steps_of_500_flats_add_up_to_the_rate(fitted):
    step_1, correction, known = fitted
    flats = add_step_1(made_up_flats(500, 3), {"europe": step_1})
    rates = rate_in_euros(step_1, correction, flats)
    averages = reasons.averages_of(step_1, correction, OPTION, known)
    parts = reasons.rate_contributions(step_1, correction, OPTION, averages, flats)
    base = float(np.exp(np.log(rate_in_euros(step_1, correction, known)).mean()))
    for number, rate in rates.items():
        steps = reasons.euro_steps(base, parts.loc[number].rename(reasons.label_of))
        assert abs(base + sum(step["euros"] for step in steps) - rate) < 0.01
        assert len(steps) == 9
        assert steps[-1]["label"] == "everything else"


def test_one_flat_gives_the_same_as_the_table_and_fits_the_contract(fitted):
    step_1, correction, known = fitted
    flats = made_up_flats(20, 4)
    rates = rate_in_euros(step_1, correction, flats)
    averages = reasons.averages_of(step_1, correction, OPTION, known)
    for number in flats.index:
        base, steps = reasons.explain_rate(
            step_1, correction, OPTION, averages, flats.loc[[number]], EUR_PER_USD
        )
        # The correction meets the average of the flats it learned from, so this is their typical real rate.
        assert base == pytest.approx(np.exp(np.log(known["rate_usd"]).mean()) * EUR_PER_USD)
        assert base + sum(step["euros"] for step in steps) == pytest.approx(rates[number], abs=0.01)
        assert [Reason(**step).label for step in steps] == [step["label"] for step in steps]


def test_each_contribution_belongs_to_its_own_input():
    """With Ridge in both parts, changing one input moves the prediction by exactly its contribution. This
    fails if inputs are mixed up, or if the slope of the correction on step 1 is forgotten."""
    others, known = made_up_flats(400, 1), made_up_flats(120, 2)
    step_1 = build_pipeline("ridge", {"alpha": 1}, INPUTS)
    step_1.fit(others, np.log(others["rate_usd"] / others["rate_usd"].median()))
    known = add_step_1(known, {"europe": step_1})
    correction = fit_rate(known, OPTION)
    averages = reasons.averages_of(step_1, correction, OPTION, known)

    flat = made_up_flats(50, 5).dropna().iloc[[0]]
    for name in ("bedrooms", "cleaning_fee_usd", "distance_km", "zone_rent_level", "places_cafe"):
        both = pd.concat([flat, flat.assign(**{name: flat[name] + 2})], ignore_index=True)
        both = add_step_1(both, {"europe": step_1})
        parts = reasons.rate_contributions(step_1, correction, OPTION, averages, both)
        moved = parts.loc[1] - parts.loc[0]
        log_rate = np.log(predict_rate(correction, both, OPTION))
        assert moved[name] == pytest.approx(log_rate[1] - log_rate[0])
        assert abs(moved[name]) > 1e-6
        assert moved.drop(name).to_numpy() == pytest.approx(0)


@pytest.mark.parametrize("left_over", [0.0, 1e-17, -1e-12, 1e-6])
def test_contributions_that_cancel_keep_their_size(left_over):
    parts = pd.Series({"guests": 0.4, "baths": -0.4 + left_over, "beds": 0.0})
    steps = {step["label"]: step["euros"] for step in reasons.euro_steps(50, parts)}
    assert steps["guests"] == pytest.approx(20, abs=0.001)
    assert steps["baths"] == pytest.approx(-20, abs=0.001)
    assert 50 + sum(steps.values()) == pytest.approx(50 * np.exp(parts.sum()), abs=1e-9)


def test_the_eight_largest_come_first_whatever_their_sign():
    parts = pd.Series({f"input {size}": size / 100 * (-1) ** size for size in range(1, 12)})
    steps = reasons.euro_steps(50, parts)
    assert [step["label"] for step in steps] == [
        *(f"input {size}" for size in range(11, 3, -1)),
        "everything else",
    ]
    euros_per_log = steps[0]["euros"] / parts["input 11"]
    assert steps[-1]["euros"] == pytest.approx((-0.01 + 0.02 - 0.03) * euros_per_log)


def test_all_location_inputs_are_one_step():
    names = ["distance_km", "distance_relative", "zone_rent_level", "places_cafe", "bedrooms"]
    parts = pd.Series([0.1, 0.2, -0.05, 0.05, 0.1], index=[reasons.label_of(name) for name in names])
    steps = {step["label"]: step["euros"] for step in reasons.euro_steps(50, parts)}
    assert set(steps) == {"location", "bedrooms", "everything else"}
    assert steps["location"] == pytest.approx(3 * steps["bedrooms"])


def test_an_input_left_empty_is_called_so(monkeypatch, fitted):
    step_1, correction, known = fitted
    monkeypatch.setattr(reasons, "LARGEST", 100)
    averages = reasons.averages_of(step_1, correction, OPTION, known)
    given = made_up_flats(50, 6).dropna().iloc[[0]]
    for flat, there, gone in (
        (given, "cleaning fee", "cleaning fee (not given)"),
        (given.assign(cleaning_fee_usd=np.nan), "cleaning fee (not given)", "cleaning fee"),
    ):
        _, steps = reasons.explain_rate(step_1, correction, OPTION, averages, flat, EUR_PER_USD)
        labels = [step["label"] for step in steps]
        assert there in labels
        assert gone not in labels
        assert "shortest stay" in labels


def test_amenities_are_called_as_in_the_contract():
    labels = {reasons.label_of(name).replace(" ", "_") for name in AMENITY_COLUMNS}
    assert labels == set(get_args(Amenity))


def nights_from_amenities(flats):
    """Made-up nights that depend on an amenity and on the predicted price, as a nights model may."""
    return 0.4 + 0.1 * flats["amenity_pool"] - 0.05 * flats["step_1_europe"]


def test_an_amenity_the_flat_already_has_never_appears(fitted):
    step_1, correction, _ = fitted
    flats = made_up_flats(20, 7)
    flats.loc[flats.index[0], list(AMENITY_COLUMNS)] = 1.0
    flats.loc[flats.index[1], list(AMENITY_COLUMNS)] = 0.0
    for number, flat in flats.iterrows():
        listed = reasons.upgrades(
            step_1, correction, OPTION, nights_from_amenities, flats.loc[[number]], EUR_PER_USD
        )
        lacking = {name.removeprefix("amenity_") for name in AMENITY_COLUMNS if flat[name] == 0}
        assert len(listed) == len(lacking)
        assert {Upgrade(**upgrade).amenity for upgrade in listed} == lacking


def test_an_upgrade_is_the_same_flat_predicted_again_with_one_amenity_more(fitted):
    step_1, correction, _ = fitted
    flat = made_up_flats(1, 8).assign(amenity_pool=0.0, amenity_gym=0.0)
    before = flat.copy()

    def rate_and_income(flats):
        rate = rate_in_euros(step_1, correction, flats).iloc[0]
        nights = nights_from_amenities(add_step_1(flats, {"europe": step_1})).iloc[0]
        return rate, rate * nights * 365

    listed = reasons.upgrades(step_1, correction, OPTION, nights_from_amenities, flat, EUR_PER_USD)
    pd.testing.assert_frame_equal(flat, before)
    rate, income = rate_and_income(flat)
    gains = {upgrade["amenity"]: upgrade for upgrade in listed}
    for name in ("pool", "gym"):
        better_rate, better_income = rate_and_income(flat.assign(**{f"amenity_{name}": 1.0}))
        assert gains[name]["rate_gain"] == pytest.approx(better_rate - rate)
        assert gains[name]["income_gain"] == pytest.approx(better_income - income)
    assert gains["pool"]["income_gain"] > 0
