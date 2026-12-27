"""Step 2, the correction for Tirana, on made-up flats."""

import json

import numpy as np
import pandas as pd
import pytest

from ml import tirana
from ml.baseline import VALIDATION, cell_folds
from ml.contract import CURRENCY
from ml.europe import BEST_PARAMS
from ml.features import FEATURE_LIST
from ml.split import DISTANCE_ZONES

LEVEL = 50  # the typical rate of the made-up Tirana in dollars
DETAILS = ["bedrooms", "guests", "beds", "baths", "amenity_wifi", "distance_km"]
LISTS = {
    "every_city": DETAILS,
    "tirana_only": ["places_cafe", "places_park", "distance_zone", "zone_rent_level"],
}


def tuning_flats(seed=0):
    """Nine cells of 6 to 14 flats, with an index that is not 0, 1, 2. The European model nearly knows what
    makes a flat dearer than usual, the similar one knows nothing. Neither knows the level."""
    random = np.random.default_rng(seed)
    cells = np.repeat(np.arange(9), np.arange(6, 15))
    flats = len(cells)
    relative = random.normal(0, 0.4, flats)
    table = pd.DataFrame(
        {
            "cell": [f"cell-{cell}" for cell in cells],
            "distance_zone": [DISTANCE_ZONES[cell % 3] for cell in cells],
            "step_1_europe": relative,
            "step_1_similar": random.normal(0, 0.4, flats),
            "rate_usd": LEVEL * np.exp(relative + random.normal(0, 0.05, flats)),
            "nights_share": 0.5,
            "zone_rent_level": random.uniform(0.8, 1.3, flats),
            **{name: random.integers(0, 5, flats).astype(float) for name in DETAILS},
            **{name: random.integers(0, 50, flats).astype(float) for name in ("places_cafe", "places_park")},
        }
    )
    return table.set_index(table.index + 100)


@pytest.fixture
def root(tmp_path, monkeypatch):
    """The files that step 2 reads. Step 1 is replaced by the two columns of the made-up flats."""
    others = pd.DataFrame(
        {"country": "A", "city": ["Big"] * 3 + ["Small"], "rate_usd": [90, 100, 110, 200.0]}
    )
    for path in (FEATURE_LIST, CURRENCY, VALIDATION):
        (tmp_path / path).parent.mkdir(parents=True, exist_ok=True)
    (tmp_path / FEATURE_LIST).write_text(json.dumps(LISTS), encoding="utf-8")
    (tmp_path / CURRENCY).write_text(json.dumps({"eur_per_usd": 0.5}), encoding="utf-8")
    (tmp_path / BEST_PARAMS).write_text(json.dumps({"price": {"europe": 1}}), encoding="utf-8")
    (tmp_path / VALIDATION).write_text(json.dumps({"baseline": {"flats": 1}}), encoding="utf-8")
    monkeypatch.setattr(tirana, "ALPHAS", [10, 1000])  # fewer than in reality, to save time
    monkeypatch.setattr(tirana, "load_tuning", lambda root: tuning_flats())
    monkeypatch.setattr(tirana, "train_price", lambda root: {})
    monkeypatch.setattr(tirana, "add_step_1", lambda flats, models: flats)
    monkeypatch.setattr(tirana, "load_versions", lambda root: {"europe": others, "similar": others[:3]})
    return tmp_path


def test_both_get_the_same_number_of_options_and_only_known_inputs(root):
    tuned, alone = tirana.tuned_options(root), tirana.tirana_only_options(root)
    assert len(tuned) == len(alone) == 8
    allowed = {*DETAILS, "places_cafe", "places_park", "zone_rent_level"}
    for option in alone:
        assert set(option["inputs"]) <= allowed
        assert "step_1" not in option
    for option in tuned:
        assert option["inputs"][:2] == [tirana.STEP_1[option["step_1"]], "distance_km"]
        assert set(option["inputs"][2:]) <= allowed
    for option in [*tuned, *alone]:
        assert ("zone_rent_level" in option["inputs"]) == option["zone_rent_level"]
        assert ("places_cafe" in option["inputs"]) == option["nearby_places"]


def test_the_correction_finds_the_price_level_of_tirana():
    flats = tuning_flats()
    option = {"step_1": "europe", "inputs": ["step_1_europe", "distance_km"], "alpha": 100}
    predicted = tirana.predict_rate(tirana.fit_rate(flats, option), flats, option)
    assert (predicted / np.exp(flats["step_1_europe"])).median() == pytest.approx(LEVEL, rel=0.03)
    assert tirana.percent_off(flats, predicted).mean() < 6


def test_the_correction_starts_from_step_1():
    """Held back so strongly that only the constant is left, it still keeps every difference of step 1."""
    flats = tuning_flats()
    option = {"step_1": "europe", "inputs": ["step_1_europe", "distance_km"], "alpha": 1e12}
    level = tirana.predict_rate(tirana.fit_rate(flats, option), flats, option) / np.exp(
        flats["step_1_europe"]
    )
    assert level.to_numpy() == pytest.approx(level.iloc[0])


def test_the_better_step_1_is_chosen(root):
    best, tried = tirana.choose(tuning_flats(), tirana.tuned_options(root))
    assert best["step_1"] == "europe"
    assert len(tried) == 8
    winner = min(tried, key=lambda option: option["error_percent"])
    assert {**best, "error_percent": winner["error_percent"]} == winner


def test_in_a_tie_the_first_option_wins():
    option = {"step_1": "europe", "inputs": ["step_1_europe", "distance_km"]}
    best, _ = tirana.choose(tuning_flats(), [{**option, "name": "first"}, {**option, "name": "second"}])
    assert best["name"] == "first"


@pytest.mark.parametrize("options", [tirana.tuned_options, tirana.tirana_only_options])
def test_a_flat_has_no_say_in_its_own_prediction(options, root):
    """Not in the fit, and not in the choice of inputs either."""
    flats, options = tuning_flats(), options(root)
    before = tirana.held_back_rate(flats, options)
    assert before.index.equals(flats.index)
    for _, fold in flats.groupby(cell_folds(flats)):
        changed = flats.copy()
        changed.loc[fold.index, "rate_usd"] = np.random.default_rng(0).uniform(1, 1e6, len(fold))
        after = tirana.held_back_rate(changed, options)
        pd.testing.assert_series_equal(after.loc[fold.index], before.loc[fold.index])
        assert not after.equals(before)


def test_the_typical_rate_counts_every_city_the_same():
    flats = pd.DataFrame(
        {
            "country": "A",
            "city": ["Big"] * 5 + ["Middle", "Small"],
            "rate_usd": [10.0, 10, 10, 10, 10, 60, 90],
        }
    )
    assert tirana.typical_rate(flats) == 60


def test_whole_cells_are_drawn():
    flats = tuning_flats()
    draws = tirana.draw_cells(flats)
    assert draws.shape == (tirana.DRAWS, len(flats))
    by_cell = pd.DataFrame(draws.T).groupby(flats["cell"].to_numpy())
    assert (by_cell.nunique() == 1).all().all()
    assert (by_cell.first().sum() == flats["cell"].nunique()).all()


def test_known_errors_and_gains():
    flats = pd.DataFrame(
        {"cell": ["a", "b"], "distance_zone": ["centre", "edge"], "rate_usd": [100.0, 50.0]}, index=[7, 3]
    )
    predicted = {
        "baseline": pd.Series([140.0, 30.0], index=[7, 3]),  # 40 and 20 dollars, 40% and 40%
        "other_cities_tuned": pd.Series([90.0, 60.0], index=[7, 3]),  # 10 and 10 dollars, 10% and 20%
    }
    scores = tirana.score_versions(flats, predicted, eur_per_usd=0.5)
    assert scores["versions"]["baseline"]["rate_error_percent"] == {"value": 40, "low": 40, "high": 40}
    tuned = scores["versions"]["other_cities_tuned"]
    assert tuned["rate_error_eur"]["value"] == 5
    assert tuned["rate_error_percent"] == {"value": 15, "low": 10, "high": 20}
    assert tuned["zones"]["edge"] == {"flats": 1, "rate_error_eur": 5, "rate_error_percent": 20}
    assert tuned["zones"]["middle"]["flats"] == 0
    assert scores["gain_of_tuning_over"] == {
        "baseline": {
            "rate_error_eur": {"value": 10, "low": 5, "high": 15},
            "rate_error_percent": {"value": 25, "low": 20, "high": 30},
        }
    }


def test_the_same_scores_twice_and_other_results_stay(root):
    scores = tirana.compare_versions(root)
    files = [root / BEST_PARAMS, root / VALIDATION]
    first = [file.read_text(encoding="utf-8") for file in files]
    tirana.compare_versions(root)
    assert [file.read_text(encoding="utf-8") for file in files] == first

    settings, saved = (json.loads(text) for text in first)
    assert settings["price"] == {"europe": 1}
    assert settings["price_tirana"]["other_cities_tuned"]["step_1"] == "europe"
    assert saved == {"baseline": {"flats": 1}, "price_tirana": scores}
    assert scores["typical_rate_other_cities_eur"] == {"europe": 75, "similar": 50}
    errors = {name: version["rate_error_percent"]["value"] for name, version in scores["versions"].items()}
    assert min(errors, key=errors.get) == "other_cities_tuned"


def test_the_saved_settings_are_among_the_options():
    saved = json.loads(BEST_PARAMS.read_text(encoding="utf-8"))["price_tirana"]
    options = {"tirana_only": tirana.tirana_only_options(), "other_cities_tuned": tirana.tuned_options()}
    assert set(saved) == set(options)
    for name, chosen in saved.items():
        assert chosen["alpha"] in tirana.ALPHAS
        assert {key: value for key, value in chosen.items() if key != "alpha"} in options[name]
