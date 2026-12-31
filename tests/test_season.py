"""The twelve months of a flat, on made-up flats."""

import json

import numpy as np
import pandas as pd
import pytest

from ml import season
from ml.baseline import cell_folds
from ml.load import CALENDAR, SOURCES
from ml.season import DAYS, MONTHS, Months, Pattern

# Quiet in January, full in August. The average over the days is about 1.
NIGHTS = pd.Series([0.5, 0.7, 0.8, 0.9, 1.1, 1.3, 1.5, 1.6, 1.2, 1.0, 0.7, 0.7], index=MONTHS)
RATE = pd.Series(np.linspace(0.8, 1.2, 12), index=MONTHS)
SHAPE = Pattern(NIGHTS, RATE)
ONE_SOURCE = [{"id": "wide", "last_month": "2026-01"}]


def calendar_of(flats, sources):
    """Twelve months for each flat that follow NIGHTS and RATE with some luck, and the share of nights that
    they give. The luck of a flat depends only on its own values."""
    last = {source["id"]: pd.Period(source["last_month"], "M") for source in sources}
    rows = []
    for flat, source, share, rate in zip(
        flats["flat_id"], flats["source"], flats["nights_share"], flats["rate_usd"], strict=True
    ):
        random = np.random.default_rng(int(share * 1e9))
        for back in range(12):
            month = last[source] - back
            days = int(DAYS[month.month])
            booked = round(min(1.0, share * NIGHTS[month.month] * random.uniform(0.7, 1.3)) * days)
            revenue = booked * rate * RATE[month.month] * random.uniform(0.9, 1.1)
            rows.append((source, flat, month.to_timestamp().date(), booked, days - booked, revenue))
    names = ["source", "flat_id", "month", "reserved_days", "vacant_days", "revenue"]
    calendar = pd.DataFrame(rows, columns=names)
    booked = calendar.groupby("flat_id")["reserved_days"].sum()
    return calendar, (flats["flat_id"].map(booked) / DAYS.sum()).to_numpy()


@pytest.fixture
def flats():
    """Sixty flats in ten cells."""
    random = np.random.default_rng(1)
    return pd.DataFrame(
        {
            "flat_id": [f"flat-{number}" for number in range(60)],
            "source": "wide",
            "cell": [f"cell-{number % 10}" for number in range(60)],
            "rate_usd": random.uniform(30, 120, 60),
            "nights_share": random.uniform(0.05, 0.6, 60),
        },
        index=np.arange(60) * 2,  # not 0 to 59, as after a filter
    )


@pytest.fixture
def root(tmp_path, flats):
    calendar, flats["nights_share"] = calendar_of(flats, ONE_SOURCE)
    (tmp_path / CALENDAR).parent.mkdir(parents=True)
    calendar.to_parquet(tmp_path / CALENDAR, index=False)
    (tmp_path / SOURCES).write_text(json.dumps(ONE_SOURCE), encoding="utf-8")
    return tmp_path


def year_of(months):
    """The average nights, the income and the average rate that twelve months give together."""
    booked = months.nights * DAYS
    income = (booked * months.rate.fillna(0)).sum(axis=1)
    return booked.sum(axis=1) / 365, income, income / booked.sum(axis=1)


# The screens must agree


@pytest.mark.parametrize("share", [0.001, 0.2, 0.5, 0.7, 0.9, 0.99, 1.0])
def test_the_months_agree_with_the_year(share):
    """The average nights, no month above 100%, and the income within one euro."""
    rate, nights = pd.Series([55.0, 900.0]), pd.Series([share, share])
    months = season.spread_year(rate, nights, SHAPE)
    found, income, _ = year_of(months)
    assert found.to_numpy() == pytest.approx(nights.to_numpy(), abs=1e-9)
    assert (income - rate * nights * 365).abs().max() < 0.01
    assert months.nights.to_numpy().max() <= 1
    assert months.nights.to_numpy().min() >= 0


def test_full_months_pass_on_what_does_not_fit():
    months = season.spread_nights(pd.Series([0.3, 0.8]), NIGHTS)
    below, above = months.iloc[0], months.iloc[1]
    assert (below / NIGHTS).round(9).nunique() == 1  # nothing is full, so the pattern is unchanged
    assert above[8] == 1.0
    assert above[1] / above[2] == pytest.approx(NIGHTS[1] / NIGHTS[2])
    assert above[1] / 0.8 > below[1] / 0.3


def test_a_flat_without_bookings_still_has_a_rate():
    months = season.spread_year(pd.Series([50.0]), pd.Series([0.0]), SHAPE)
    assert (months.nights == 0).all(axis=None)
    assert months.rate.notna().all(axis=None)
    assert (months.rate * DAYS).sum(axis=1).iloc[0] / 365 == pytest.approx(50)


# The real months


def test_real_months_give_back_the_yearly_figures(root, flats):
    """Also with the factor for older prices, which only the yearly rate holds."""
    flats["rate_usd"] *= 1.116
    share, _, rate = year_of(season.load_months(flats, root))
    assert share.to_numpy() == pytest.approx(flats["nights_share"].to_numpy())
    assert rate.to_numpy() == pytest.approx(flats["rate_usd"].to_numpy())


def test_only_the_asked_flats_and_the_last_12_months_are_read(root, flats):
    expected = season.load_months(flats.iloc[:5], root)
    assert list(expected.nights.index) == list(flats.index[:5])
    calendar = pd.read_parquet(root / CALENDAR)
    older = calendar.assign(month=pd.Timestamp("2024-06-01").date(), reserved_days=30, vacant_days=0)
    older = older.drop_duplicates("flat_id")
    pd.concat([calendar, older]).to_parquet(root / CALENDAR, index=False)
    pd.testing.assert_frame_equal(season.load_months(flats.iloc[:5], root).nights, expected.nights)


def test_a_calendar_that_does_not_fit_stops_it(root, flats):
    with pytest.raises(ValueError, match="does not fit the yearly nights"):
        season.load_months(flats.assign(nights_share=0.9), root)
    with pytest.raises(ValueError, match="12 months"):
        season.load_months(flats.assign(flat_id="unknown"), root)


# The pattern


def test_the_average_month_is_found(root, flats):
    pattern = season.average_pattern(flats, season.load_months(flats, root))
    assert (pattern.nights * DAYS).sum() / 365 == pytest.approx(1)
    assert pattern.nights.to_numpy() == pytest.approx((NIGHTS / ((NIGHTS * DAYS).sum() / 365)), abs=0.12)
    assert pattern.rate.idxmax() in (11, 12)
    assert pattern.rate.idxmin() in (1, 2)


def test_flats_count_by_their_nights():
    """A flat with two bookings a year cannot move the pattern of a busy one."""
    flats = pd.DataFrame({"nights_share": [0.5, 0.005], "rate_usd": [50.0, 50.0]})
    busy, quiet = pd.Series(0.5, index=MONTHS), pd.Series(0.0, index=MONTHS)
    quiet[1] = 0.005 * 365 / 31
    real = Months(pd.DataFrame([busy, quiet]), pd.DataFrame(50.0, index=[0, 1], columns=MONTHS))
    pattern = season.average_pattern(flats, real)
    assert pattern.nights.to_numpy() == pytest.approx(np.ones(12), abs=0.15)
    assert pattern.rate.to_numpy() == pytest.approx(np.ones(12))


def test_a_perfect_first_prediction_needs_no_correction(root, flats):
    real = season.load_months(flats, root)
    values, _ = season.targets(flats, real)
    levels = season.month_levels(flats, real, values)
    assert levels.nights.to_numpy() == pytest.approx(np.zeros(12))
    assert levels.rate.to_numpy() == pytest.approx(np.zeros(12))


def test_the_model_is_used_only_if_its_gain_is_certain(root, flats):
    """Perfect knowledge of each flat wins. No knowledge is the same as the average month."""
    real = season.load_months(flats, root)
    perfect, _ = season.targets(flats, real)
    perfect = Pattern(perfect.nights, perfect.rate.fillna(0.0))
    scores = season.compare(flats, real, perfect)
    assert {scores[target]["used"] for target in season.UNITS} == {season.MODEL}
    scores = season.compare(flats, real, season.nothing(flats))
    for target in season.UNITS:
        assert scores[target]["used"] == season.PATTERN
        assert scores[target]["gain_of_the_model"]["value"] == 0


def test_a_tirana_flat_never_teaches_the_model(root, flats):
    real = season.load_months(flats, root)
    here = flats.assign(city="Elsewhere", country="C", lat=41.33, lng=19.82, bedrooms=1.0)
    with pytest.raises(ValueError, match="Tirana"):
        season.fit_season(here, real, "nights", "random_forest", {}, ["bedrooms"])


# The ranges


def test_ranges_are_in_order_and_seasons_add_up(root, flats):
    real = season.load_months(flats, root)
    predict = {
        "rate": lambda known, unseen: pd.Series(known["rate_usd"].median(), index=unseen.index),
        "nights": lambda known, unseen: pd.Series(known["nights_share"].median(), index=unseen.index),
    }
    errors = season.season_errors(flats, real, predict["rate"], predict["nights"])
    likely = season.spread_year(pd.Series([60.0, 80.0]), pd.Series([0.05, 0.9]), SHAPE)
    ranges = season.season_ranges(likely, errors)
    for ends in ranges.values():
        assert (ends["low"] <= ends["likely"]).all(axis=None)
        assert (ends["likely"] <= ends["high"]).all(axis=None)
        assert ends["low"].min(axis=None) >= 0
    assert ranges["nights"]["high"].max(axis=None) <= 1
    income = ranges["income"]["likely"]
    assert income.sum(axis=1).to_numpy() == pytest.approx([60 * 0.05 * 365, 80 * 0.9 * 365])
    winter, summer = income[[12, 1, 2]].sum(axis=1), income[[6, 7, 8]].sum(axis=1)
    pd.testing.assert_series_equal(ranges["seasons"]["likely"]["winter"], winter, check_names=False)
    pd.testing.assert_series_equal(ranges["seasons"]["likely"]["summer"], summer, check_names=False)


def test_the_errors_of_a_flat_come_from_folds_without_it(root, flats):
    """Other months in one fold change nothing in the predictions for it."""
    real, folds = season.load_months(flats, root), cell_folds(flats)
    seen = []

    def settle(name):
        def choose(known):
            seen.append(set(known.index))
            return lambda known, unseen: pd.Series(known[name].median(), index=unseen.index)

        return choose

    ranges = season.held_back_seasons(flats, real, settle("rate_usd"), settle("nights_share"))
    for number, fold in enumerate(range(5)):
        assert not seen[2 * number] & set(flats.index[folds == fold])

    own = flats.index[folds == 0]
    nights, rate = real.nights.copy(), real.rate.copy()
    nights.loc[own], rate.loc[own] = 0.5, 999.0
    again = season.held_back_seasons(flats, Months(nights, rate), settle("rate_usd"), settle("nights_share"))
    for name, ends in ranges.items():
        for end, table in ends.items():
            pd.testing.assert_frame_equal(again[name][end].loc[own], table.loc[own])


def test_months_without_bookings_have_no_rate_but_an_income_of_zero():
    real = Months(pd.DataFrame([[0.0] * 11 + [0.5]], columns=MONTHS), pd.DataFrame([[np.nan] * 11 + [40.0]]))
    real.rate.columns = MONTHS
    values = season.real_values(real)
    assert values["income"].iloc[0].tolist() == [0.0] * 11 + [0.5 * 31 * 40]
    assert values["seasons"].iloc[0].to_dict() == {"winter": 0.5 * 31 * 40, "summer": 0.0}


def test_instat_is_compared_by_day(tmp_path):
    """The same number of nights every day gives the same value in long and short months."""
    record = {"nights": {f"2025-{month:02}": 1000 * int(DAYS[month]) for month in MONTHS}}
    (tmp_path / season.INSTAT).parent.mkdir(parents=True)
    (tmp_path / season.INSTAT).write_text(json.dumps(record), encoding="utf-8")
    result = season.compare_with_instat(NIGHTS, tmp_path)
    assert result["albania"] == [1.0] * 12
    assert result["summer_share_percent"]["albania"] == pytest.approx(92 / 365 * 100, abs=0.1)
