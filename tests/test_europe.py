"""Step 1, learned from the other cities, on made-up flats."""

import json

import numpy as np
import pandas as pd
import pytest

import tune
from ml import europe
from ml.baseline import VALIDATION
from ml.contract import in_box
from ml.features import FEATURE_LIST, FEATURES
from ml.pipelines import MODELS, build_pipeline

INPUTS = ["bedrooms", "distance_km", "cleaning_fee_usd"]
SMALL_SEARCH = {
    "ridge": {"alpha": [1, 100]},
    "random_forest": {"min_samples_leaf": [2, 5]},
    "hist_gradient_boosting": {"max_iter": [5, 20]},
}
SETTINGS = {
    model: {name: values[0] for name, values in search.items()} for model, search in SMALL_SEARCH.items()
}
MODEL_NAMES = list(SMALL_SEARCH)


def same(one, other):
    """Equal up to rounding. A Random Forest adds up its trees in any order, which changes the last digit."""
    return np.allclose(one, other, rtol=0, atol=1e-12)


def city(name, country, price, flats, seed, source="wide", lat=50.0, lng=10.0):
    """Flats that cost more with more bedrooms. The price level of the city is its own."""
    random = np.random.default_rng(seed)
    bedrooms = random.integers(0, 4, flats).astype(float)
    return pd.DataFrame(
        {
            "flat_id": [f"{name}-{country}-{source}-{number}" for number in range(flats)],
            "source": source,
            "country": country,
            "city": name,
            "is_tirana": in_box(pd.Series([lat]), pd.Series([lng])).iloc[0],
            "lat": lat,
            "lng": lng,
            "bedrooms": np.where(random.random(flats) < 0.1, np.nan, bedrooms),
            "distance_km": random.random(flats) * 5,
            "cleaning_fee_usd": random.random(flats) * 60,
            "rate_usd": price * 1.3**bedrooms * random.uniform(0.9, 1.1, flats),
        }
    )


def other_cities():
    """Eight cities of 20 to 80 flats. "Town" is a city in two countries, and "Port" is in two sources."""
    return pd.concat(
        [
            city("Town", "A", 40, 20, 1),
            city("Town", "B", 300, 30, 2),
            city("Port", "A", 90, 25, 3),
            city("Port", "A", 140, 25, 4, source="city-file"),
            *(
                city(f"City {number}", "C", 50 + 30 * number, 40 + 10 * number, 5 + number)
                for number in range(5)
            ),
        ],
        ignore_index=True,
    )


@pytest.fixture
def root(tmp_path):
    """The files that step 1 reads. The Tirana flats have a wrong city name on purpose."""
    tirana = city("Town", "A", 5000, 30, 99, lat=41.33, lng=19.82)
    for path in (FEATURES, FEATURE_LIST, europe.SIMILAR_CITIES):
        (tmp_path / path).parent.mkdir(parents=True, exist_ok=True)
    pd.concat([tirana, other_cities()], ignore_index=True).to_parquet(tmp_path / FEATURES, index=False)
    (tmp_path / FEATURE_LIST).write_text(json.dumps({"every_city": INPUTS}), encoding="utf-8")
    similar = [("Town", "B"), ("Port", "A"), ("Not in the data", "A")]
    similar += [(f"City {number}", "C") for number in range(3)]
    (tmp_path / europe.SIMILAR_CITIES).write_text(
        json.dumps([{"city": name, "country": country} for name, country in similar]), encoding="utf-8"
    )
    return tmp_path


def test_no_tirana_flat_gets_in(root):
    versions = europe.load_versions(root)
    assert len(versions["europe"]) == len(other_cities())
    for flats in versions.values():
        assert not flats["is_tirana"].any()
        assert not in_box(flats["lat"], flats["lng"]).any()


def test_a_tirana_flat_stops_the_training():
    flats = other_cities()
    flats.loc[3, ["lat", "lng"]] = [41.33, 19.82]  # still called Town, and not marked as Tirana
    with pytest.raises(ValueError, match="Tirana"):
        europe.fit_price(flats, "ridge", SETTINGS["ridge"], INPUTS)


def test_the_similar_version_has_only_the_listed_cities(root):
    similar = europe.load_versions(root)["similar"]
    assert set(europe.city_of(similar)) == {"Town, B", "Port, A", "City 0, C", "City 1, C", "City 2, C"}


def test_no_city_is_in_two_folds():
    flats = other_cities()
    folds = europe.city_folds(flats)
    assert set(folds) == set(range(europe.FOLDS))
    assert (folds.groupby([flats["country"], flats["city"]]).nunique() == 1).all()


def test_the_folds_do_not_depend_on_the_row_order():
    flats = other_cities()
    mixed = flats.sample(frac=1, random_state=0)
    pd.testing.assert_series_equal(europe.city_folds(mixed).sort_index(), europe.city_folds(flats))


def test_the_rate_is_relative_to_the_same_city_and_source():
    flats = pd.DataFrame(
        {
            "country": ["A", "A", "A", "B", "A"],
            "city": "Town",
            "source": ["wide", "wide", "wide", "wide", "city-file"],
            "rate_usd": [50.0, 100.0, 120.0, 700.0, 80.0],
        }
    )
    assert europe.relative_rate(flats).tolist() == [0.5, 1.0, 1.2, 1.0, 1.0]


def test_every_city_has_the_same_weight():
    flats = other_cities()
    weights = europe.city_weights(flats)
    assert weights.groupby(europe.city_of(flats)).sum().to_numpy() == pytest.approx(len(flats) / 8)
    assert weights.mean() == pytest.approx(1)


@pytest.mark.parametrize("model", MODEL_NAMES)
def test_the_weights_reach_the_model(model, monkeypatch):
    flats = other_cities()
    before = europe.predict_relative_rate(europe.fit_price(flats, model, SETTINGS[model], INPUTS), flats)
    one_city = (europe.city_of(flats) == "Town, A") * 1.0 + 1e-6
    monkeypatch.setattr(europe, "city_weights", lambda flats: one_city)
    after = europe.predict_relative_rate(europe.fit_price(flats, model, SETTINGS[model], INPUTS), flats)
    assert not np.allclose(before, after)


def test_every_city_counts_the_same_in_the_error():
    flats = pd.DataFrame(
        {"country": "A", "city": ["Big"] * 9 + ["Small"], "source": "wide", "rate_usd": [100.0] * 10}
    )
    predicted = pd.Series([1.1] * 9 + [0.7])  # 10% too high in the big city, 30% too low in the small one
    assert europe.error_percent(flats, predicted) == pytest.approx(20)


@pytest.mark.parametrize("model", MODEL_NAMES)
def test_a_flat_is_never_predicted_from_its_own_city(model):
    flats = other_cities()
    before = europe.held_back_price(flats, model, SETTINGS[model], INPUTS)
    for _, fold in flats.groupby(europe.city_folds(flats)):
        changed = flats.copy()
        changed.loc[fold.index, "rate_usd"] = np.random.default_rng(0).uniform(1, 1e6, len(fold))
        after = europe.held_back_price(changed, model, SETTINGS[model], INPUTS)
        pd.testing.assert_series_equal(after.loc[fold.index], before.loc[fold.index])
        assert not after.equals(before)


@pytest.mark.parametrize("model", MODEL_NAMES)
def test_a_model_sees_only_its_inputs(model):
    """The price, the city and every column that is not in the list can change without any effect."""
    flats = other_cities()
    pipeline = europe.fit_price(flats, model, SETTINGS[model], INPUTS)
    changed = flats.assign(rate_usd=1.0, city="Elsewhere", rating=5.0)
    assert same(pipeline.predict(changed), pipeline.predict(flats))
    assert same(pipeline.predict(flats[INPUTS]), pipeline.predict(flats))


def test_an_empty_value_counts_as_the_median():
    flats = other_cities()
    pipeline = europe.fit_price(flats, "ridge", SETTINGS["ridge"], INPUTS)
    empty, median = (
        flats.head(1).assign(bedrooms=np.nan),
        flats.head(1).assign(bedrooms=flats["bedrooms"].median()),
    )
    assert pipeline.predict(empty) == pytest.approx(pipeline.predict(median))


@pytest.mark.parametrize("model", MODEL_NAMES)
def test_the_models_learn_what_makes_a_flat_dearer_than_usual(model):
    flats = other_cities()
    predicted = europe.held_back_price(flats, model, SETTINGS[model], INPUTS)
    always_typical = pd.Series(1.0, index=flats.index)
    assert europe.error_percent(flats, predicted) < europe.error_percent(flats, always_typical)


def test_the_same_scores_twice(root, monkeypatch):
    monkeypatch.setattr(tune, "SEARCH", SMALL_SEARCH)
    (root / VALIDATION).parent.mkdir(parents=True, exist_ok=True)
    (root / VALIDATION).write_text(json.dumps({"baseline": {"flats": 1}}), encoding="utf-8")
    tune.tune_price(root)
    files = [root / europe.BEST_PARAMS, root / VALIDATION]
    first = [file.read_text(encoding="utf-8") for file in files]
    tune.tune_price(root)
    assert [file.read_text(encoding="utf-8") for file in files] == first
    assert json.loads(first[1])["baseline"] == {"flats": 1}

    models = europe.train_price(root)
    assert set(models) == {"europe", "similar"}
    flats = other_cities()
    for version, model in europe.train_price(root).items():
        assert same(model.predict(flats), models[version].predict(flats))


def test_the_settings_with_the_lowest_error_win(monkeypatch):
    flats = other_cities()
    monkeypatch.setattr(tune, "SEARCH", {"ridge": {"alpha": [1e9, 1, 1e8]}})
    settings, predicted = tune.tune_model(flats, "ridge", INPUTS)
    assert settings == {"alpha": 1}
    pd.testing.assert_series_equal(predicted, europe.held_back_price(flats, "ridge", {"alpha": 1}, INPUTS))


def test_the_saved_settings_fit_the_search():
    best = json.loads(europe.BEST_PARAMS.read_text(encoding="utf-8"))["price"]
    inputs = europe.read_inputs()
    assert set(best) == {"europe", "similar"}
    for version in best.values():
        assert set(version["settings"]) == set(MODELS) == set(tune.SEARCH)
        assert version["best"] in MODELS
        for model, settings in version["settings"].items():
            assert all(value in tune.SEARCH[model][name] for name, value in settings.items())
            build_pipeline(model, settings, inputs)
