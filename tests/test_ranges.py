"""Ranges around the predictions, on made-up flats."""

import json

import numpy as np
import pandas as pd
import pytest

from ml import ranges, tirana
from ml.baseline import VALIDATION, cell_folds
from ml.contract import CURRENCY
from ml.europe import BEST_PARAMS
from ml.features import FEATURE_LIST
from ml.ranges import RANGES, REAL
from ml.split import DISTANCE_ZONES

INPUTS = ["bedrooms", "distance_km"]
SETTINGS = {"max_iter": 30, "min_samples_leaf": 20}


def other_cities(cities=6, flats=80):
    """Flats that are dearer with more bedrooms. Far from the centre, prices and nights differ more."""
    random = np.random.default_rng(1)
    total = cities * flats
    bedrooms, distance = random.integers(0, 4, total).astype(float), random.uniform(0, 5, total)
    return pd.DataFrame(
        {
            "source": "wide",
            "country": "A",
            "city": np.repeat([f"City {number}" for number in range(cities)], flats),
            "lat": 50.0,
            "lng": 10.0,
            "bedrooms": bedrooms,
            "distance_km": distance,
            "rate_usd": 60 * np.exp(0.2 * bedrooms + random.normal(0, 0.05 + 0.1 * distance)),
            "nights_share": (0.4 + random.normal(0, 0.02 + 0.04 * distance)).clip(0.03, 1),
        }
    )


def tirana_flats(flats=120, seed=0):
    """Flats in ten cells of different sizes, with an index that is not 0, 1, 2. Step 1 knows what bedrooms
    are worth. The real values are far more spread out than in the other cities."""
    random = np.random.default_rng(seed)
    cells = np.sort(np.r_[np.arange(10), random.integers(0, 10, flats - 10)])
    bedrooms = random.integers(0, 4, flats).astype(float)
    table = pd.DataFrame(
        {
            "cell": [f"cell-{cell}" for cell in cells],
            "distance_zone": [DISTANCE_ZONES[cell % 3] for cell in cells],
            "bedrooms": bedrooms,
            "distance_km": random.uniform(0, 5, flats),
            "zone_rent_level": random.uniform(0.8, 1.3, flats),
            "step_1_europe": 0.2 * bedrooms - 0.3,
            "step_1_similar": random.normal(0, 0.4, flats),
            "step_1_nights_europe": random.normal(0, 0.03, flats),
            "step_1_nights_similar": random.normal(0, 0.1, flats),
            "rate_usd": 50 * np.exp(0.2 * bedrooms + random.normal(0, 0.6, flats)),
            "nights_share": random.uniform(0.03, 0.95, flats),
        }
    )
    return table.set_index(table.index + 100)


@pytest.fixture
def root(tmp_path, monkeypatch):
    """The files that the ranges read. Step 1 is replaced by the columns of the made-up flats."""
    for path in (FEATURE_LIST, CURRENCY, VALIDATION):
        (tmp_path / path).parent.mkdir(parents=True, exist_ok=True)
    step_1 = {"best": "hist_gradient_boosting", "settings": {"hist_gradient_boosting": SETTINGS}}
    lists = {"every_city": INPUTS, "tirana_only": ["zone_rent_level"]}
    best = {"price": {"europe": step_1}, "nights": {"europe": step_1}}
    (tmp_path / FEATURE_LIST).write_text(json.dumps(lists), encoding="utf-8")
    (tmp_path / CURRENCY).write_text(json.dumps({"eur_per_usd": 0.5}), encoding="utf-8")
    (tmp_path / BEST_PARAMS).write_text(json.dumps(best), encoding="utf-8")
    (tmp_path / VALIDATION).write_text(json.dumps({"baseline": {"flats": 1}}), encoding="utf-8")
    monkeypatch.setattr(tirana, "ALPHAS", [10, 1000])  # fewer than in reality, to save time
    monkeypatch.setattr(ranges, "load_versions", lambda root: {"europe": other_cities()})
    monkeypatch.setattr(ranges, "load_tuning", lambda root: tirana_flats())
    for name in ("train_price", "train_nights"):
        monkeypatch.setattr(ranges, name, lambda root: {})
    for name in ("add_step_1", "add_step_1_nights"):
        monkeypatch.setattr(ranges, name, lambda flats, models: flats)
    return tmp_path


@pytest.mark.parametrize("target", ["rate", "nights"])
@pytest.mark.parametrize("widen_by", [-5.0, -0.1, 0.0, 0.1, 5.0])
def test_500_flats_have_their_range_in_order(target, widen_by, root):
    flats = tirana_flats(500, seed=7)
    distance = ranges.distances(flats, ranges.train_percentiles(root)[target], target)
    random = np.random.default_rng(8)
    predicted = {"rate": np.exp(random.normal(4, 1, 500)), "nights": random.uniform(0, 1, 500)}
    likely = pd.Series(predicted[target], index=flats.index)
    likely.iloc[:2] = {"rate": [1.0, 5000.0], "nights": [0.0, 1.0]}[target]

    result = RANGES[target](likely, distance, widen_by)
    assert len(result) == 500
    assert not result.isna().any().any()
    assert (result["low"] <= result["likely"]).all()
    assert (result["likely"] <= result["high"]).all()
    pd.testing.assert_series_equal(result["likely"], likely, check_names=False)
    assert (result["low"] >= 0).all()
    if target == "nights":
        assert (result["high"] <= 1).all()


def test_percentiles_on_the_wrong_side_still_give_a_range_in_order():
    crossed = pd.DataFrame({"below": [-0.3, 0.1], "above": [0.1, -0.3]})
    for make in RANGES.values():
        result = make(pd.Series([0.5, 0.5]), crossed, 0.0)
        assert (result["low"] <= result["likely"]).all()
        assert (result["likely"] <= result["high"]).all()


def test_the_percentiles_come_from_the_other_cities_and_hold_there(root, monkeypatch):
    models = ranges.train_percentiles(root)
    flats = other_cities()
    low, high = (models["rate"][end].predict(flats) for end in ("low", "high"))
    relative = np.log(ranges.relative_rate(flats))
    assert ((relative >= low) & (relative <= high)).mean() == pytest.approx(0.8, abs=0.05)
    near, far = flats["distance_km"] < 1, flats["distance_km"] > 4
    assert (high - low)[far].mean() > 2 * (high - low)[near].mean()  # less certain, so wider

    in_tirana = other_cities().assign(lat=41.33, lng=19.82)
    monkeypatch.setattr(ranges, "load_versions", lambda root: {"europe": in_tirana})
    with pytest.raises(ValueError, match="Tirana"):
        ranges.train_percentiles(root)


def test_the_real_price_does_not_change_the_range_of_nights(root):
    flats, models = tirana_flats(), ranges.train_percentiles(root)["nights"]
    before = ranges.distances(flats, models, "nights")
    after = ranges.distances(flats.assign(rate_usd=1.0, nights_share=0.5), models, "nights")
    pd.testing.assert_frame_equal(before, after)


def test_known_widening():
    # Of 9 flats, 80% of 10 must fall inside: the 8th in order.
    assert ranges.find_widening(pd.Series([9.0, 1, 2, 3, 4, 5, 6, 7, 8])) == 8
    assert ranges.find_widening(pd.Series(np.arange(9) - 20.0)) == -13  # narrower
    with pytest.raises(ValueError, match="too few"):
        ranges.find_widening(pd.Series([1.0, 2, 3]))


def test_widening_by_the_distance_outside_just_reaches_the_real_value():
    likely, distance = pd.Series([100.0]), pd.DataFrame({"below": [0.2], "above": [0.1]})
    for real in (50.0, 300.0):
        outside = ranges.outside_by(pd.Series([real]), likely, distance, "rate")
        ends = ranges.rate_range(likely, distance, outside)
        assert real == pytest.approx(ends["low" if real < 100 else "high"].iloc[0])
    outside = ranges.outside_by(pd.Series([0.9]), pd.Series([0.4]), distance, "nights")
    assert outside.iloc[0] == pytest.approx(0.4)
    assert ranges.outside_by(likely, likely, distance, "rate").iloc[0] == pytest.approx(-0.1)


def test_a_flat_has_no_say_in_its_own_range(root):
    """Not in the likely value, not in the choice of options, and not in the widening."""
    flats, models = tirana_flats(), ranges.train_percentiles(root)
    for target, candidates in ranges.versions(root).items():
        distance = ranges.distances(flats, models[target], target)
        for settle in candidates.values():
            before, _ = ranges.held_back_ranges(flats, distance, settle, target)
            assert before.index.equals(flats.index)
            for _, fold in flats.groupby(cell_folds(flats)):
                changed = flats.copy()
                changed.loc[fold.index, REAL[target]] = np.random.default_rng(0).uniform(0, 1, len(fold))
                after, _ = ranges.held_back_ranges(changed, distance, settle, target)
                pd.testing.assert_frame_equal(after.loc[fold.index], before.loc[fold.index])
                assert not after.equals(before)


def test_every_choice_is_made_without_the_unseen_flats():
    seen = []

    def settle(known):
        seen.append(set(known.index))
        return lambda known, unseen: pd.Series(0.5, index=unseen.index)

    flats = tirana_flats()
    distance = pd.DataFrame({"below": 0.0, "above": 0.0}, index=flats.index)
    ranges.learn_widening(flats, distance, ranges.settle_again(settle), "nights")
    folds = cell_folds(flats)
    assert seen == [set(flats.index[folds != fold]) for fold in range(ranges.FOLDS)]


def test_the_less_strict_way_leaves_out_only_the_errors_of_the_own_fold():
    flats = tirana_flats()
    distance = pd.DataFrame({"below": 0.0, "above": 0.0}, index=flats.index)

    def settle(known):
        return lambda known, unseen: pd.Series(0.5, index=unseen.index)

    widen_by, app, less_strict = ranges.ranges_of_the_app(flats, distance, settle, "nights")
    outside, folds = (flats["nights_share"] - 0.5).abs(), cell_folds(flats)
    assert widen_by == pytest.approx(ranges.find_widening(outside))
    assert (app["high"] - 0.5).to_numpy() == pytest.approx(widen_by)
    assert ranges.is_inside(flats["nights_share"], app).mean() >= 0.8
    for fold in range(ranges.FOLDS):
        expected = ranges.find_widening(outside[folds != fold])
        assert (less_strict["high"] - 0.5)[folds == fold].to_numpy() == pytest.approx(expected)


def test_known_coverage():
    flats = pd.DataFrame(
        {"cell": ["a", "a", "b", "c"], "distance_zone": ["centre", "centre", "middle", "edge"]}
    )
    predicted = pd.DataFrame({"low": 0.2, "likely": 0.3, "high": 0.4}, index=flats.index)
    scores = ranges.score_ranges(pd.Series([0.2, 0.1, 0.4, 0.5]), predicted, flats)
    assert scores["coverage_percent"]["value"] == 50  # the ends count as inside
    assert scores["below_the_range_percent"] == scores["above_the_range_percent"] == 25
    assert scores["zones"] == {
        "centre": {"flats": 2, "coverage_percent": 50},
        "middle": {"flats": 1, "coverage_percent": 100},
        "edge": {"flats": 1, "coverage_percent": 0},
    }


def test_the_same_coverage_twice_and_other_results_stay(root):
    scores = ranges.measure_coverage(root)
    first = (root / VALIDATION).read_text(encoding="utf-8")
    ranges.measure_coverage(root)
    assert (root / VALIDATION).read_text(encoding="utf-8") == first
    assert json.loads(first) == {"baseline": {"flats": 1}, "ranges": scores}

    assert set(scores["rate"]) == {"other_cities_tuned"}
    assert set(scores["nights"]) == {"baseline", "other_cities_level", "other_cities_tuned"}
    for version in [*scores["rate"].values(), *scores["nights"].values()]:
        assert version["widen_by"] > 0  # Tirana is more spread out here than the other cities
        assert version["coverage_before_widening_percent"] < 60
        assert version["coverage_percent"]["value"] == pytest.approx(80, abs=12)
