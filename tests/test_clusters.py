"""Groups of flats by rhythm, on made-up flats."""

import numpy as np
import pandas as pd
import pytest

from ml import clusters
from ml.season import DAYS, MONTHS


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


def test_the_rule_cuts_at_an_even_year():
    nights = pd.DataFrame(0.5, index=["winter", "summer"], columns=MONTHS)
    nights.loc["winter", 1], nights.loc["summer", 7] = 0.9, 0.9
    assert clusters.apply_rule(clusters.rhythm(nights)).to_dict() == {"winter": 1, "summer": 2}


@pytest.mark.parametrize("method", clusters.METHODS)
def test_real_groups_are_stable_and_luck_is_not(method):
    real = clusters.stability(clusters.rhythm(summer_and_winter()).to_numpy(), method, 2)
    luck = clusters.stability(clusters.rhythm(only_luck()).to_numpy(), method, 4)
    assert real == {"stability": 1.0, "resamples_at_0.8_percent": 100.0}
    assert luck["stability"] < clusters.STABLE


def test_clear_groups_are_found_and_used():
    scores = clusters.group_rhythms(flats_of(60), summer_and_winter())
    assert scores["used"] == "kmeans_2"
    least, most = scores["most_stable"]["groups"]
    assert (least["flats"], most["flats"]) == (30, 30)
    assert least["summer_share_percent"] < 25.2 < most["summer_share_percent"]


def test_without_stable_groups_the_rule_is_used():
    scores = clusters.group_rhythms(flats_of(60), only_luck())
    assert max(candidate["stability"] for candidate in scores["tried"]) < clusters.STABLE
    assert scores["used"] == clusters.RULE
    assert len(scores["tried"]) == 10


def test_exactly_the_limit_is_stable():
    tried = [{"stability": 0.799}, {"stability": 0.8}]
    assert clusters.choose(tried) == {"stability": 0.8}
    assert clusters.choose(tried[:1]) is None


def test_only_tirana_flats_are_counted_in_the_zones():
    flats = flats_of(60)
    scores = clusters.group_rhythms(flats, summer_and_winter())
    for part in ("most_stable", clusters.RULE):
        spread = {area: sum(groups.values()) for area, groups in scores[part]["tuning_flats"].items()}
        assert spread == {"tirana": 30, "centre": 10, "middle": 10, "edge": 10}


def test_the_test_half_and_quiet_flats_stay_out(monkeypatch):
    tuning = flats_of(4).assign(is_tirana=True, nights_share=[0.05, 0.1, 0.3, 0.6])
    others = flats_of(2).assign(is_tirana=False, nights_share=[0.099, 0.2])
    monkeypatch.setattr(clusters, "load_tuning", lambda root: tuning)
    monkeypatch.setattr(clusters, "load_versions", lambda root: {"similar": others, "europe": None})
    flats = clusters.load_flats()
    assert flats["nights_share"].tolist() == [0.1, 0.3, 0.6, 0.2]
    assert flats["is_tirana"].tolist() == [True, True, True, False]
