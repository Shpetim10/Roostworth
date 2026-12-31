"""Groups of flats by rhythm, on made-up flats."""

import json

import numpy as np
import pandas as pd
import pytest

from ml import clusters
from ml.load import CALENDAR, SOURCES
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
