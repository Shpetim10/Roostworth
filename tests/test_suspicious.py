"""Calendars that look blocked, on made-up flats."""

import json
from types import SimpleNamespace

import numpy as np
import pandas as pd
import pytest

from ml import suspicious, tirana
from ml.baseline import VALIDATION
from ml.contract import CURRENCY, FLATS
from ml.features import FEATURE_LIST
from ml.load import ID_MAP
from ml.suspicious import CHECK, TO_FILL_IN
from tests.test_ranges import tirana_flats

LONG_ID = 900719925474099312  # more digits than a decimal number can hold


def signs(nights_share, full_months, reviews):
    return {"nights_share": nights_share, "full_months": full_months, "reviews": reviews}


class World:
    """Tuning flats and flats elsewhere, none suspicious until `block` is called."""

    def __init__(self, root):
        self.root = root
        here = tirana_flats().reset_index(drop=True)
        elsewhere = tirana_flats(flats=40, seed=1).reset_index(drop=True)
        here["flat_id"] = [f"secret-{number}" for number in here.index]
        elsewhere["flat_id"] = [f"other-{number}" for number in elsewhere.index]
        self.tuning, self.others = here.assign(is_tirana=True), elsewhere.assign(is_tirana=False)
        ids = [*here["flat_id"], *elsewhere["flat_id"]]
        self.reviews = dict.fromkeys(ids, 30.0)
        self.full = dict.fromkeys(ids, 0)
        numbers = [str(LONG_ID + number) for number in range(len(ids))]
        self.links = {
            flat: f"https://www.airbnb.com/rooms/{number}" for flat, number in zip(ids, numbers, strict=True)
        }
        pd.DataFrame({"flat_id": ids, "listing_id": numbers}).to_parquet(root / ID_MAP)

    def block(self, flats, nights_share=0.95, reviews=0.0):
        """Give these flats an almost full calendar with almost no reviews."""
        for table in (self.tuning, self.others):
            table.loc[table["flat_id"].isin(flats), "nights_share"] = nights_share
        self.reviews.update(dict.fromkeys(flats, reviews))

    def months(self, flats, root):
        full = flats["flat_id"].map(self.full).to_numpy()[:, None]
        nights = np.where(np.arange(12) < full, 1.0, 0.99)
        return SimpleNamespace(nights=pd.DataFrame(nights, index=flats.index))

    def measure(self):
        table = pd.DataFrame({"flat_id": list(self.reviews), "num_reviews": list(self.reviews.values())})
        table.astype({"num_reviews": "Float64"}).to_parquet(self.root / FLATS)
        return suspicious.measure_suspicious(self.root)

    def listed(self):
        return pd.read_csv(self.root / CHECK, dtype=str)


@pytest.fixture
def world(tmp_path, monkeypatch):
    for path in (FEATURE_LIST, CURRENCY, VALIDATION, FLATS, ID_MAP, CHECK):
        (tmp_path / path).parent.mkdir(parents=True, exist_ok=True)
    lists = {"every_city": ["bedrooms", "distance_km"], "tirana_only": ["zone_rent_level"]}
    (tmp_path / FEATURE_LIST).write_text(json.dumps(lists), encoding="utf-8")
    (tmp_path / CURRENCY).write_text(json.dumps({"eur_per_usd": 0.5}), encoding="utf-8")
    (tmp_path / VALIDATION).write_text(json.dumps({"ranges": {"flats": 1}}), encoding="utf-8")
    made_up = World(tmp_path)
    monkeypatch.setattr(tirana, "ALPHAS", [10, 1000])  # fewer than in reality, to save time
    monkeypatch.setattr(suspicious, "load_tuning", lambda root: made_up.tuning.copy())
    monkeypatch.setattr(suspicious, "load_other_cities", lambda root: made_up.others.copy())
    monkeypatch.setattr(suspicious, "load_months", made_up.months)
    for name in ("train_price", "train_nights"):
        monkeypatch.setattr(suspicious, name, lambda root: {})
    for name in ("add_step_1", "add_step_1_nights"):
        monkeypatch.setattr(suspicious, name, lambda flats, models: flats)
    return made_up


@pytest.mark.parametrize(
    ("flat", "flagged"),
    [
        (signs(0.85, 0, 2), True),
        (signs(0.849, 0, 2), False),
        (signs(0.85, 0, 3), False),
        (signs(0.80, 10, 2), True),
        (signs(0.80, 9, 2), False),
        (signs(0.80, 10, 3), False),
        (signs(1.00, 12, 0), True),
        (signs(1.00, 12, 500), False),  # full because guests like it
        (signs(0.03, 0, 0), False),  # hardly rented at all
        (signs(1.00, 12, np.nan), False),  # nobody knows the reviews
    ],
)
def test_the_rule_at_its_limits(flat, flagged):
    assert suspicious.check_rule(pd.DataFrame([flat]))["flagged"].tolist() == [flagged]


def test_a_month_is_full_only_if_every_night_is_booked(world):
    world.full.update({"secret-0": 10, "secret-1": 9})
    world.measure()
    flats = suspicious.add_signs(world.tuning, world.root)
    assert flats["full_months"].tolist() == [10, 9] + [0] * 118


def test_the_forest_flags_the_same_number_and_only_flats_with_known_reviews():
    random = np.random.default_rng(0)
    flats = pd.DataFrame(signs(random.uniform(0.3, 0.6, 300), 0, random.integers(20, 60, 300).astype(float)))
    flats.index += 1000
    flats.loc[[1005, 1040], ["nights_share", "full_months", "reviews"]] = [1.0, 12, 0]
    flats.loc[1077, ["nights_share", "full_months", "reviews"]] = [1.0, 12, np.nan]
    for number in (0, 2, 10):
        found = suspicious.second_opinion(flats, number)
        assert found.index.equals(flats.index)
        assert found.sum() == number
        assert not found[1077]
    assert suspicious.second_opinion(flats, 2)[[1005, 1040]].all()


def test_without_a_flagged_flat_there_is_nothing_to_compare(world):
    scores, written = world.measure()
    assert scores["tuning"]["flagged"] == scores["other_cities"]["flagged"] == 0
    assert scores["isolation_forest"] == {"flagged": 0, "flagged_by_both": 0, "agreement_percent": None}
    assert scores["scores"]["all_flats"] == scores["scores"]["without_flagged"]
    assert written
    assert world.listed().empty
    assert list(world.listed())[0] == "airbnb"


def test_flagged_flats_are_counted_and_left_out_of_the_second_score(world):
    here, elsewhere = [f"secret-{number}" for number in range(0, 60, 10)], ["other-1", "other-2"]
    world.block([*here, *elsewhere])
    world.reviews["secret-3"] = np.nan
    scores, _ = world.measure()
    assert (scores["tuning"]["flats"], scores["tuning"]["flagged"]) == (120, 6)
    assert scores["tuning"]["unknown_reviews"] == 1
    assert (scores["other_cities"]["flats"], scores["other_cities"]["flagged"]) == (40, 2)
    forest = scores["isolation_forest"]
    assert forest["flagged"] == 8
    assert forest["agreement_percent"] == pytest.approx(forest["flagged_by_both"] / 8 * 100, abs=0.05)

    both = scores["scores"]
    assert (both["flats"], both["flagged"]) == (120, 6)
    assert both["all_flats"] != both["without_flagged"]
    # The second score is the one these flats would get if the flagged ones had never been there.
    world.tuning = world.tuning[~world.tuning["flat_id"].isin(here)]
    again, _ = world.measure()
    assert again["scores"]["all_flats"] == both["without_flagged"]


def test_the_number_of_reviews_never_reaches_the_models(world):
    before, _ = world.measure()
    random = np.random.default_rng(5)
    world.reviews = {flat: float(random.integers(3, 900)) for flat in world.reviews}
    after, _ = world.measure()
    assert after["scores"] == before["scores"]


def test_the_list_shows_the_20_fullest_flagged_flats_of_the_tuning_half(world):
    flats = [f"secret-{number}" for number in range(25)]
    for number, flat in enumerate(flats):
        world.block([flat], nights_share=0.86 + number / 1000)
    world.block(["other-1"], nights_share=1.0)
    world.measure()
    listed = world.listed()
    assert listed["airbnb"].tolist() == [world.links[flat] for flat in reversed(flats[5:])]
    assert listed[TO_FILL_IN].isna().all(axis=None)


def test_a_list_that_a_person_has_started_is_kept(world):
    world.block(["secret-1", "secret-2"])
    world.measure()
    listed = world.listed()
    listed.loc[0, "looks_blocked"] = "yes"
    listed.to_csv(world.root / CHECK, index=False)
    world.block(["secret-3"])
    scores, written = world.measure()
    assert not written
    assert scores["tuning"]["flagged"] == 3
    pd.testing.assert_frame_equal(world.listed(), listed)


def test_the_same_result_twice_without_any_flat_and_other_results_stay(world):
    world.block(["secret-1", "secret-2", "other-1"])
    scores, _ = world.measure()
    first = (world.root / VALIDATION).read_text(encoding="utf-8")
    world.measure()
    assert (world.root / VALIDATION).read_text(encoding="utf-8") == first
    assert json.loads(first) == {"ranges": {"flats": 1}, "suspicious": scores}
    for private in ("secret", "other-", "airbnb.com", str(LONG_ID)[:12]):
        assert private not in first
