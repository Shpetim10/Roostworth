"""Yearly income from price and nights, on made-up flats."""

import json

import numpy as np
import pandas as pd
import pytest

from ml import income, tirana
from ml.baseline import VALIDATION, cell_folds, predict_baseline
from ml.contract import CURRENCY
from ml.features import FEATURE_LIST
from tests.test_ranges import tirana_flats as flats_without_income

EUR_PER_USD = 0.5


def tirana_flats():
    """The made-up flats of the ranges, with an id and the income that belongs to price and nights."""
    flats = flats_without_income()
    return flats.assign(
        flat_id=[f"secret-{number}" for number in range(len(flats))],
        income_usd=flats["rate_usd"] * flats["nights_share"] * 365,
    )


def errors_of(flats=60, seed=3):
    random = np.random.default_rng(seed)
    return pd.DataFrame({"rate": random.normal(0, 0.3, flats), "nights": random.normal(0, 0.2, flats)})


def settle_baseline(column):
    return lambda _: lambda known, unseen: predict_baseline(known, unseen)[column]


@pytest.fixture
def root(tmp_path, monkeypatch):
    """The files that the income reads. Step 1 is replaced by the columns of the made-up flats."""
    for path in (FEATURE_LIST, CURRENCY, VALIDATION):
        (tmp_path / path).parent.mkdir(parents=True, exist_ok=True)
    lists = {"every_city": ["bedrooms", "distance_km"], "tirana_only": ["zone_rent_level"]}
    (tmp_path / FEATURE_LIST).write_text(json.dumps(lists), encoding="utf-8")
    (tmp_path / CURRENCY).write_text(json.dumps({"eur_per_usd": EUR_PER_USD}), encoding="utf-8")
    (tmp_path / VALIDATION).write_text(json.dumps({"ranges": {"flats": 1}}), encoding="utf-8")
    monkeypatch.setattr(tirana, "ALPHAS", [10, 1000])  # fewer than in reality, to save time
    monkeypatch.setattr(income, "load_tuning", lambda root: tirana_flats())
    for name in ("train_price", "train_nights"):
        monkeypatch.setattr(income, name, lambda root: {})
    # Without a third argument, so a real price ratio could not get in.
    for name in ("add_step_1", "add_step_1_nights"):
        monkeypatch.setattr(income, name, lambda flats, models: flats)
    return tmp_path


def test_500_flats_have_their_income_in_order():
    random = np.random.default_rng(8)
    rate, nights = pd.Series(np.exp(random.normal(4, 1, 500))), pd.Series(random.uniform(0, 1, 500))
    nights.iloc[:2] = [0.0, 1.0]
    one_sided = pd.DataFrame({"rate": [0.5, 0.6], "nights": [0.1, 0.2]})  # every real value was higher
    for errors in (errors_of(), one_sided, -one_sided):
        result = income.income_range(rate, nights, errors)
        assert not result.isna().any().any()
        assert (result["low"] >= 0).all()
        assert (result["low"] <= result["likely"]).all()
        assert (result["likely"] <= result["high"]).all()
        assert result["likely"].to_numpy() == pytest.approx((rate * nights * 365).to_numpy())


def test_known_income():
    rate, nights = pd.Series([100.0], index=[7]), pd.Series([0.5], index=[7])
    # Two pairs, each drawn about half of the time: 50 dollars at 0.4, and 200 dollars at 0.6.
    errors = pd.DataFrame({"rate": np.log([0.5, 2.0]), "nights": [-0.1, 0.1]})
    result = income.income_range(rate, nights, errors).loc[7]
    assert result.tolist() == pytest.approx([50 * 0.4 * 365, 100 * 0.5 * 365, 200 * 0.6 * 365])
    # More than every night of the year is not possible.
    full = income.income_range(rate, nights, pd.DataFrame({"rate": [0.0], "nights": [0.9]})).loc[7]
    assert full["high"] == pytest.approx(100 * 365)


def test_the_errors_of_one_flat_stay_together():
    """Twice the price with half the nights, or half the price with twice the nights: the same income."""
    errors = pd.DataFrame({"rate": np.log([2.0, 0.5]), "nights": [-0.25, 0.5]})
    result = income.income_range(pd.Series([100.0]), pd.Series([0.5]), errors).iloc[0]
    assert result.tolist() == pytest.approx([100 * 0.5 * 365] * 3)


def test_the_range_is_narrower_than_multiplying_the_two_lows_and_the_two_highs():
    errors = errors_of()
    result = income.income_range(pd.Series([100.0]), pd.Series([0.5]), errors).iloc[0]
    low, high = errors.quantile(0.1), errors.quantile(0.9)
    assert result["low"] > 100 * np.exp(low["rate"]) * (0.5 + low["nights"]) * 365
    assert result["high"] < 100 * np.exp(high["rate"]) * (0.5 + high["nights"]) * 365


def test_a_flat_gets_the_same_range_alone_and_among_others():
    flats, errors = tirana_flats(), errors_of()
    together = income.income_range(flats["rate_usd"], flats["nights_share"], errors)
    one = flats.iloc[[5]]
    alone = income.income_range(one["rate_usd"], one["nights_share"], errors)
    pd.testing.assert_frame_equal(alone, together.iloc[[5]])


def test_the_own_error_leads_back_to_the_real_income():
    flats = tirana_flats()
    rate, nights = pd.Series(80.0, index=flats.index), pd.Series(0.4, index=flats.index)
    errors = income.paired_errors(flats, rate, nights)
    again = 80 * np.exp(errors["rate"]) * (0.4 + errors["nights"]) * 365
    assert again.to_numpy() == pytest.approx(flats["income_usd"].to_numpy())


def test_a_flat_has_no_say_in_its_own_range(root):
    """Not in the likely income, not in the choice of options, and not in the errors."""
    flats, candidates = tirana_flats(), income.versions(root)
    settle_rate = candidates["rate"][income.PRICE_VERSION]
    for settle_nights in candidates["nights"].values():
        before = income.held_back_incomes(flats, settle_rate, settle_nights)
        assert before.index.equals(flats.index)
        for _, fold in flats.groupby(cell_folds(flats)):
            changed, random = flats.copy(), np.random.default_rng(0)
            changed.loc[fold.index, "rate_usd"] = random.uniform(5, 500, len(fold))
            changed.loc[fold.index, "nights_share"] = random.uniform(0, 1, len(fold))
            after = income.held_back_incomes(changed, settle_rate, settle_nights)
            pd.testing.assert_frame_equal(after.loc[fold.index], before.loc[fold.index])
            assert not after.equals(before)


def test_the_less_strict_way_leaves_out_only_the_errors_of_the_own_fold():
    flats, folds = tirana_flats(), cell_folds(tirana_flats())
    settle_rate, settle_nights = settle_baseline("rate_usd"), settle_baseline("nights_share")
    app, less_strict = income.incomes_of_the_app(flats, settle_rate, settle_nights)

    simple = income.held_back_baseline(flats)
    rate, nights = simple["rate_usd"], simple["nights_share"]
    errors = income.paired_errors(flats, rate, nights)
    pd.testing.assert_frame_equal(app, income.income_range(rate, nights, errors))
    assert less_strict.index.equals(flats.index)
    for fold in range(income.FOLDS):
        own = folds == fold
        expected = income.income_range(rate[own], nights[own], errors[~own])
        pd.testing.assert_frame_equal(less_strict[own], expected)


def test_known_errors_per_zone():
    flats = pd.DataFrame(
        {"cell": ["a", "a", "b", "c"], "distance_zone": ["centre", "centre", "middle", "edge"]}
    )
    scores = income.score_errors(pd.Series([10.0, 20, 30, 40]), flats, tirana.draw_cells(flats))
    assert scores["income_error_eur"]["value"] == 25
    assert [zone["income_error_eur"] for zone in scores["zones"].values()] == [15, 30, 40]


def test_the_same_scores_twice_and_other_results_stay(root):
    scores, flats, incomes = income.measure_income(root)
    first = (root / VALIDATION).read_text(encoding="utf-8")
    income.measure_income(root)
    assert (root / VALIDATION).read_text(encoding="utf-8") == first
    assert json.loads(first) == {"ranges": {"flats": 1}, "income": scores}

    simple = income.held_back_baseline(flats)
    off = (simple["rate_usd"] * simple["nights_share"] * 365 - flats["income_usd"]).abs() * EUR_PER_USD
    baseline = scores["baseline"]["income_error_eur"]["value"]
    assert baseline == pytest.approx(off.mean(), abs=0.01)
    versions = scores["tuned_price_with_nights_from"]
    assert income.NIGHTS_VERSION in versions
    assert set(versions) == set(incomes) == {"baseline", "other_cities_level", "other_cities_tuned"}
    for version in versions.values():
        gain = version["gain_over_baseline_eur"]["value"]
        assert gain == pytest.approx(baseline - version["income_error_eur"]["value"], abs=0.02)
        assert version["coverage_percent"]["value"] == pytest.approx(80, abs=12)


def test_ten_flats_from_low_to_high_income_without_their_ids():
    flats = tirana_flats()
    ranges = income.income_range(flats["rate_usd"], flats["nights_share"], errors_of())
    shown = income.show_flats(flats, ranges, EUR_PER_USD)
    assert len(shown) == 10
    assert shown["real"].is_monotonic_increasing
    # Here the prediction is the real value, so euros and dollars must not be mixed up.
    assert shown["likely"].to_numpy() == pytest.approx(shown["real"].to_numpy())
    assert (shown["inside"] == "yes").all()
    assert "secret" not in shown.to_string()
