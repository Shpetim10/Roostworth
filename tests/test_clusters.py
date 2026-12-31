"""Groups of flats by rhythm and by market, on made-up flats."""

import json

import numpy as np
import pandas as pd
import pytest

from ml import clusters
from ml.features import AMENITY_COLUMNS
from ml.load import CALENDAR, LISTINGS, SOURCES
from ml.season import DAYS, MONTHS, Months, average_pattern


def flats_of(count, zones=("centre", "middle", "edge")):
    """Every second flat is in Tirana."""
    return pd.DataFrame(
        {
            "city": ["Tirana" if number % 2 else "Elsewhere" for number in range(count)],
            "country": "C",
            "is_tirana": [bool(number % 2) for number in range(count)],
            "distance_zone": [zones[number % len(zones)] for number in range(count)],
            "nights_share": 0.4,
        }
    )


def summer_and_winter(count=60):
    """Half the flats are full in summer, the other half in winter, with a little luck."""
    luck = np.random.default_rng(1).uniform(0, 0.05, (count, 12))
    summer = np.array([month in clusters.SUMMER for month in MONTHS])
    is_summer = np.arange(count) < count // 2
    return pd.DataFrame(np.where(is_summer[:, None] == summer, 0.7, 0.2) + luck, columns=MONTHS)


def only_luck(count=60):
    return pd.DataFrame(np.random.default_rng(1).uniform(0, 1, (count, 12)), columns=MONTHS)


def test_a_rhythm_does_not_depend_on_how_full_a_flat_is():
    nights = pd.DataFrame([np.linspace(0.1, 0.4, 12), np.linspace(0.2, 0.8, 12)], columns=MONTHS)
    rhythms = clusters.rhythm(nights)
    assert rhythms.iloc[0].to_numpy() == pytest.approx(rhythms.iloc[1].to_numpy())
    assert (rhythms * DAYS).sum(axis=1).to_numpy() / 365 == pytest.approx([1, 1])


def test_the_summer_share_counts_nights_not_months():
    even = pd.DataFrame(1.0, index=[0], columns=MONTHS)
    assert clusters.summer_share(even).iloc[0] == pytest.approx(92 / 365)
    only_july = pd.DataFrame([[0.5 if month == 7 else 0.0 for month in MONTHS]], columns=MONTHS)
    assert clusters.summer_share(clusters.rhythm(only_july)).iloc[0] == pytest.approx(1)


@pytest.mark.parametrize("method", clusters.METHODS)
def test_real_groups_are_stable_and_luck_is_not(method):
    real = clusters.stability(clusters.rhythm(summer_and_winter()).to_numpy(), method, 2)
    luck = clusters.stability(clusters.rhythm(only_luck()).to_numpy(), method, 4)
    assert real == {"stability": 1.0, "resamples_at_0.8_percent": 100.0}
    assert luck["stability"] < clusters.STABLE


def test_clear_groups_are_found_and_kept_the_next_year():
    nights = summer_and_winter()
    scores = clusters.group_rhythms(flats_of(60), nights, nights.iloc[20:40])
    assert scores["stable"]
    least, most = scores["most_stable"]["groups"]
    assert (least["flats"], most["flats"]) == (30, 30)
    assert least["summer_share_percent"] < 25.2 < most["summer_share_percent"]
    later = scores["most_stable"]["next_year"]
    assert (later["flats"], later["same_group_percent"], later["adjusted_rand_index"]) == (20, 100, 1)
    assert later["summer_error_points_own_last_year"] == 0
    assert later["summer_error_points_city_last_year"] > 0


def test_flats_that_swap_their_rhythm_are_noticed():
    """Stable groups in one year say nothing about the next."""
    nights = summer_and_winter()
    swapped = nights.iloc[::-1].set_index(nights.index)
    later = clusters.group_rhythms(flats_of(60), nights, swapped)["most_stable"]["next_year"]
    assert later["same_group_percent"] == 0
    assert later["same_group_by_chance_percent"] == 50
    assert later["summer_error_points_own_last_year"] > later["summer_error_points_city_last_year"]


def test_luck_is_not_called_stable():
    nights = only_luck()
    scores = clusters.group_rhythms(flats_of(60), nights, nights)
    assert max(candidate["stability"] for candidate in scores["tried"]) < clusters.STABLE
    assert not scores["stable"]
    assert len(scores["tried"]) == 10


def test_exactly_the_limit_is_stable():
    tried = [{"stability": 0.799}, {"stability": 0.8}]
    assert clusters.choose(tried) == {"stability": 0.8}
    assert clusters.choose(tried[:1]) is None


def test_only_tirana_flats_are_counted_in_the_zones():
    nights = summer_and_winter()
    spread = clusters.group_rhythms(flats_of(60), nights, nights)["most_stable"]["tuning_flats"]
    counted = {area: sum(groups.values()) for area, groups in spread.items()}
    assert counted == {"tirana": 30, "centre": 10, "middle": 10, "edge": 10}


def test_the_summer_of_tirana_is_that_of_the_season_pattern():
    """The map, the year chart and this number must show the same summer."""
    tuning, nights = flats_of(60).assign(cell=[f"cell-{n % 7}" for n in range(60)]), summer_and_winter()
    tuning["nights_share"], tuning["rate_usd"] = (nights * DAYS).sum(axis=1) / 365, 50.0
    result = clusters.summer_of_tirana(tuning, nights)
    pattern = average_pattern(tuning, Months(nights, nights * 0 + 50.0)).nights
    expected = (pattern * DAYS)[clusters.SUMMER].sum() / 365 * 100
    found = result["tirana"]["summer_share_percent"]
    assert found["value"] == pytest.approx(expected, abs=0.05)
    assert found["low"] < found["value"] < found["high"]
    assert result["even_year_percent"] == 25.2
    assert [result[zone]["flats"] for zone in ("centre", "middle", "edge")] == [20, 20, 20]


def test_the_test_half_and_quiet_flats_stay_out(monkeypatch):
    tuning = flats_of(4).assign(is_tirana=True, nights_share=[0.05, 0.1, 0.3, 0.6])
    others = flats_of(2).assign(is_tirana=False, nights_share=[0.099, 0.2])
    monkeypatch.setattr(clusters, "load_tuning", lambda root: tuning)
    monkeypatch.setattr(clusters, "load_versions", lambda root: {"similar": others, "europe": None})
    flats = clusters.load_flats()
    assert flats["nights_share"].tolist() == [0.1, 0.3, 0.6, 0.2]
    assert flats["is_tirana"].tolist() == [True, True, True, False]


def test_the_next_year_has_only_known_flats_with_a_whole_year(tmp_path):
    """The flat "unknown" stands for a flat of the test half, which is in the same calendar."""
    sources = [
        {"id": "wide", "city": None, "last_month": "2026-01"},
        {"id": "city", "city": "Elsewhere", "last_month": "2026-11"},
    ]
    rows = [
        (source, flat, month.to_timestamp().date(), booked, 30 - booked)
        for source, flat, booked, months in (
            ("wide", "kept", 20, 12),
            ("city", "kept", 10, 12),
            ("city", "short", 10, 11),
            ("city", "quiet", 1, 12),
            ("city", "newer", 10, 12),
            ("city", "unknown", 10, 12),
        )
        for month in pd.period_range(
            end="2026-01" if source == "wide" else "2026-11", periods=months, freq="M"
        )
    ]
    names = ["source", "flat_id", "month", "reserved_days", "vacant_days"]
    (tmp_path / CALENDAR).parent.mkdir(parents=True)
    pd.DataFrame(rows, columns=names).to_parquet(tmp_path / CALENDAR, index=False)
    (tmp_path / SOURCES).write_text(json.dumps(sources), encoding="utf-8")
    flats = pd.DataFrame(
        {"flat_id": ["short", "newer", "quiet", "kept"], "source": ["wide", "city", "wide", "wide"]}
    )
    later = clusters.load_next_year(flats, tmp_path)
    assert later.index.tolist() == [3]
    assert later.loc[3].to_numpy() == pytest.approx(np.full(12, 1 / 3))


# Groups by market


def market_of(count=90):
    """Three kinds of flats in two cities, one of them twice as dear. Every third flat is of the same kind."""
    random, kind = np.random.default_rng(1), np.arange(count) % 3
    tirana = np.arange(count) % 2 == 0
    price = np.array([0.6, 1.0, 2.0])[kind] * random.uniform(0.95, 1.05, count)
    amenities = {name: (np.array([8, 20, 14])[kind] > n) * 1.0 for n, name in enumerate(AMENITY_COLUMNS)}
    return pd.DataFrame(
        {
            "flat_id": [f"flat-{number}" for number in range(count)],
            "city": np.where(tirana, "Tirana", "Elsewhere"),
            "country": "C",
            "is_tirana": tirana,
            "rate_usd": price * np.where(tirana, 50, 100),
            "bedrooms": np.array([1.0, 1.0, 3.0])[kind],
            "guests": np.array([2.0, 4.0, 7.0])[kind],
            "distance_km": 1.0,
            "distance_relative": random.uniform(0.9, 1.1, count),
            **amenities,
        }
    )


@pytest.fixture
def few_resamples(monkeypatch):
    monkeypatch.setattr(clusters, "MARKET_RESAMPLES", 10)


def test_the_price_is_relative_to_the_city():
    flats = market_of()
    price = np.exp(clusters.market_inputs(flats)["price"])
    assert price.groupby(flats["city"]).median().to_numpy() == pytest.approx([1, 1])
    doubled = clusters.market_inputs(flats, flats["rate_usd"] * 2)["price"]
    assert np.exp(doubled).to_numpy() == pytest.approx(2 * price.to_numpy())


def test_unknown_values_and_the_very_centre_are_allowed():
    flats = market_of()
    flats.loc[0, ["bedrooms", "guests"]], flats.loc[1, "distance_relative"] = np.nan, 0.0
    inputs = clusters.market_inputs(flats)
    assert np.isfinite(clusters.fit_scale(inputs).transform(inputs)).all()
    assert clusters.bedroom_groups(flats)[0] == 2


def test_bedrooms_are_counted_up_to_three():
    flats = pd.DataFrame({"bedrooms": [0.0, 1.0, 2.0, 3.0, 8.0]})
    assert clusters.bedroom_groups(flats).tolist() == [1, 2, 3, 4, 4]


def test_groups_that_only_count_bedrooms_are_not_recommended():
    bedrooms = {"stability": 0.99, "like_bedroom_count": 1.0}
    market, shaky = (
        {"stability": 0.8, "like_bedroom_count": 0.3},
        {"stability": 0.79, "like_bedroom_count": 0.3},
    )
    assert clusters.recommend([bedrooms, shaky, market]) == market
    assert clusters.recommend([bedrooms, shaky]) is None


def test_clear_market_groups_are_found(few_resamples):
    flats = market_of()
    stay = pd.Series(np.where(flats["is_tirana"], 3.0, 9.0)).where(flats.index < 60)
    scores, groups = clusters.group_market(flats, stay, 0.5)
    assert groups.tolist() == [1, 2, 3] * 30  # the cheapest first
    assert scores["recommended"].endswith("_3")
    cheap, _, dear = scores["groups"]
    assert (cheap["flats"], cheap["tuning_flats"]) == (30, 15)
    assert cheap["tirana"]["rate_eur"] == pytest.approx(0.6 * 50 * 0.5, abs=1)  # Tirana only
    assert (cheap["tirana"]["stay_nights"], cheap["tirana"]["flats_with_known_stay"]) == (3.0, 10)
    assert dear["apart"]["bedrooms"] > 1 > cheap["apart"]["bedrooms"]
    assert clusters.check_predicted_price(flats, groups, flats["rate_usd"])["same_group_percent"] == 100


@pytest.fixture
def three_kinds(monkeypatch):
    """The made-up flats as the data behind train_market(). Only the first 60 have a known stay."""
    flats = market_of()
    stay = pd.Series(np.where(flats["is_tirana"], 3.0, 9.0)).where(flats.index < 60)
    monkeypatch.setattr(clusters, "load_market", lambda root: (flats, stay, 0.5))
    return flats


def test_the_app_gets_the_groups_of_the_scores(three_kinds):
    groups, usual_rate, about, described = clusters.train_market()
    tirana = three_kinds[three_kinds["is_tirana"]]
    assert usual_rate == tirana["rate_usd"].median()
    assert groups.place(clusters.market_inputs(three_kinds)).tolist() == [1, 2, 3] * 30
    assert about.index.tolist() == [group["group"] for group in described] == [1, 2, 3]
    assert about["size"].tolist() == [30, 30, 30]
    cheap = three_kinds.index % 3 == 0
    assert about.loc[1, "typical_rate"] == three_kinds[cheap & three_kinds["is_tirana"]]["rate_usd"].median()
    assert about.loc[1, "typical_stay"] == 6.0  # Tirana's stays of 3 and the 9 elsewhere, ten of each


def test_a_new_flat_goes_where_its_price_and_size_belong(three_kinds):
    """It is described as the app does, so without a city or a real price."""
    groups, usual_rate, _, _ = clusters.train_market()
    new = three_kinds.iloc[[0, 1, 2]].drop(columns=["rate_usd", "city", "country", "is_tirana"])
    relative = pd.Series([0.6, 1.0, 2.0])
    assert groups.place(clusters.describe_flats(new, relative)).tolist() == [1, 2, 3]
    between = new.iloc[[1]].assign(bedrooms=2.0, guests=5.0)
    dear, cheap = (
        groups.place(clusters.describe_flats(between, pd.Series([rate], index=between.index))).iloc[0]
        for rate in (4.0, 0.5)
    )
    assert (dear, cheap) == (3, 2)


def test_every_chosen_group_has_a_name():
    method, count = clusters.CHOSEN
    assert (method in clusters.MARKET_METHODS, list(clusters.NAMES)) == (True, list(range(1, count + 1)))
    for name, description in clusters.NAMES.values():
        assert "central" not in f"{name} {description}".lower()  # all three lie 0.9 km out in Tirana


def test_a_wrong_price_can_move_a_flat():
    flats = market_of()
    groups = pd.Series([1, 2, 3] * 30)
    found = clusters.check_predicted_price(flats, groups, flats["rate_usd"] * 20)
    assert found["same_group_percent"] < 100
    others = flats["rate_usd"].where(flats["is_tirana"], 0.01)  # only Tirana gets a predicted price
    assert clusters.check_predicted_price(flats, groups, others)["same_group_percent"] == 100


def test_without_a_good_candidate_the_bedrooms_count(few_resamples, monkeypatch):
    monkeypatch.setattr(clusters, "recommend", lambda tried: None)
    flats = market_of()
    scores, groups = clusters.group_market(flats, pd.Series(np.nan, index=flats.index), 0.5)
    assert scores["recommended"] == "bedroom_count"
    assert groups.tolist() == [2, 2, 4] * 30
    assert scores["groups"] == scores["bedroom_count"]
    assert scores["groups"][0]["stay_nights"] is None


def test_the_length_of_a_stay_is_read_for_the_asked_flats_only(tmp_path):
    listings = pd.DataFrame(
        {"flat_id": ["b", "b", "a", "test"], "ttm_avg_length_of_stay": [np.nan, 4.5, np.nan, 9.0]}
    )
    (tmp_path / LISTINGS).parent.mkdir(parents=True)
    listings.to_parquet(tmp_path / LISTINGS, index=False)
    stay = clusters.load_stay(pd.DataFrame({"flat_id": ["a", "b"]}, index=[5, 7]), tmp_path)
    assert stay.isna().to_dict() == {5: True, 7: False}
    assert stay[7] == 4.5
