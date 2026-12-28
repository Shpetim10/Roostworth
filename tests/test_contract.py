"""The data rules, on a tiny made-up sample."""

import json

import h3
import pandas as pd
import pandera.errors
import pytest

from ml import contract, load
from ml.features import H3_RESOLUTION
from ml.split import TEST_CELLS

EUR_PER_USD = 0.5  # not the real rate, so that a rate written into the code would show
LONG_ID = "1234567890123456789"  # a float would lose its last digits
CENTRE = (41.3275, 19.8187)
SOURCES = [
    {"id": "wide", "country": None, "city": None, "last_month": "2026-01"},
    {"id": "tirana-file", "country": "Albania", "city": "Tirana", "last_month": "2026-11"},
    {"id": "town-file", "country": "Land", "city": "Town", "last_month": "2026-11"},
]
LAST = {source["id"]: source["last_month"] for source in SOURCES}


class Sample:
    """Listings and calendars. Every flat is a good one unless the test changes something."""

    def __init__(self):
        self.listings, self.months, self.test_cells = [], [], []

    def add(self, flat_id, source="wide", city="Town", rate=50.0, nights=10, months=12, **extra):
        lat, lng = extra.pop("position", CENTRE if city == "Tirana" else (50.0, 10.0))
        inside = bool(contract.in_box(pd.Series([lat]), pd.Series([lng]))[0])
        row = dict.fromkeys(load.COLUMNS) | {
            "flat_id": flat_id,
            "source": source,
            "is_tirana": inside,
            "listing_type": "Entire rental unit",
            "room_type": "entire_home",
            "country": "Albania" if city == "Tirana" else "Land",
            "city": city,
            "latitude": lat,
            "longitude": lng,
            "guests": 4,
            "bedrooms": 2,
            "beds": 2,
            "baths": 1.0,
            "amenities": "wifi",
            "instant_book": True,
            "professional_management": False,
            "min_nights": 2,
            "cleaning_fee": 10.0,
            "num_reviews": 5,
            "ttm_blocked_days": 0,
        }
        self.listings.append(row | extra)
        for month in pd.period_range(end=LAST[source], periods=12, freq="M")[12 - months :]:
            self.months.append(
                {
                    "flat_id": flat_id,
                    "source": source,
                    "month": month.to_timestamp().date(),
                    "revenue": float(rate * nights),
                    "reserved_days": nights,
                    "vacant_days": month.days_in_month - nights,
                }
            )
        return self

    def add_town(self, name="Town", flats=110):
        """Enough flats for a city to stay in. They cost 100, 101, 102 and so on."""
        for number in range(flats):
            self.add(f"{name}-{number:03}", city=name, rate=100.0 + number)
        return self

    def write(self, root):
        for path in (contract.LISTINGS, contract.CURRENCY, contract.ID_MAP):
            (root / path).parent.mkdir(parents=True, exist_ok=True)
        types = {name: "Int64" for name, kind in load.COLUMNS.items() if str(kind) == "int64"}
        types |= {name: "float64" for name, kind in load.COLUMNS.items() if str(kind) == "double"}
        types |= {name: "boolean" for name, kind in load.COLUMNS.items() if str(kind) == "bool"}
        pd.DataFrame(self.listings).astype(types).to_parquet(root / contract.LISTINGS)
        pd.DataFrame(self.months).to_parquet(root / contract.CALENDAR)
        (root / contract.SOURCES).write_text(json.dumps(SOURCES), encoding="utf-8")
        (root / contract.CURRENCY).write_text(json.dumps({"eur_per_usd": EUR_PER_USD}), encoding="utf-8")
        flats = sorted({row["flat_id"] for row in self.listings})
        ids = [str(int(LONG_ID) + number) for number in range(len(flats))]
        pd.DataFrame({"listing_id": ids, "flat_id": flats}).to_parquet(root / contract.ID_MAP)
        (root / TEST_CELLS).parent.mkdir(parents=True, exist_ok=True)
        (root / TEST_CELLS).write_text(json.dumps(self.test_cells), encoding="utf-8")
        return root


def build(root, sample):
    flats, counts, _ = contract.build_flats(sample.write(root))
    return flats.set_index("flat_id"), {
        group: {step["filter"]: step["dropped"] for step in steps} for group, steps in counts.items()
    }


@pytest.fixture
def good(tmp_path):
    """A valid table with one Tirana flat and one other city."""
    return build(tmp_path, Sample().add("t", city="Tirana").add_town())[0].reset_index()


def check(flats):
    return contract.schema(EUR_PER_USD).validate(flats, lazy=True)


def test_good_rows_pass(good):
    assert len(check(good)) == 107  # 110 without the two cheapest and two dearest, and one Tirana flat
    flat = good.set_index("flat_id").loc["t"]
    assert flat["rate_usd"] == 50
    assert flat["income_usd"] == 6000
    assert flat["nights_share"] == pytest.approx(120 / 365)


@pytest.mark.parametrize(
    "changes",
    [
        {"nights_share": 100},  # percent instead of a share
        {"rate_usd": 0.5},  # euros next to an income in dollars
        {"rate_usd": 85, "income_usd": 85},  # another currency
        {"blocked_days": 24},  # hours
    ],
)
def test_a_wrong_unit_fails(good, changes):
    good["blocked_days"] = good["blocked_days"].astype("Int64") + 10
    check(good)
    for name, factor in changes.items():
        good[name] = good[name] * factor
    with pytest.raises(pandera.errors.SchemaErrors):
        check(good)


def test_a_repeated_flat_fails(good):
    with pytest.raises(pandera.errors.SchemaErrors, match="flat_id"):
        check(pd.concat([good, good.tail(1)], ignore_index=True))


def test_a_share_above_1_fails(good):
    good.loc[0, "nights_share"] = 1.01
    good.loc[0, "income_usd"] = good.loc[0, "rate_usd"] * 1.01 * 365  # so that only the share is wrong
    with pytest.raises(pandera.errors.SchemaErrors, match="nights_share"):
        check(good)


def test_a_tirana_flat_hidden_in_another_city_fails(good):
    good.loc[good["flat_id"] == "t", "is_tirana"] = False
    with pytest.raises(pandera.errors.SchemaErrors, match="not marked as Tirana"):
        check(good)


def test_nothing_is_written_if_the_contract_fails(tmp_path):
    sample = Sample().add("t", city="Tirana", num_reviews=-1)
    with pytest.raises(pandera.errors.SchemaErrors):
        contract.build_flats(sample.write(tmp_path))
    assert not (tmp_path / contract.FLATS).exists()
    assert not (tmp_path / contract.CHECK_20).exists()


def test_a_tirana_flat_in_two_sources_counts_once(tmp_path):
    sample = Sample()
    sample.add("both", city="Tirana", rate=50, guests=2)
    sample.add("both", "tirana-file", city="Tirana", rate=60, guests=3)
    sample.add("short", city="Tirana", rate=50, months=11, guests=2)
    sample.add("short", "tirana-file", city="Tirana", rate=60, guests=3)
    flats, dropped = build(tmp_path, sample)
    assert len(flats) == 2
    # 12 months in the wide source win. Otherwise the city file does, and the values are never mixed.
    assert flats.loc["both", ["source", "rate_usd", "guests"]].to_list() == ["wide", 50, 2]
    assert flats.loc["short", ["source", "rate_usd", "guests"]].to_list() == ["tirana-file", 60, 3]
    assert dropped["tirana"]["one_row_per_flat"] == 2


def test_other_cities_come_from_the_wide_source_only(tmp_path):
    sample = Sample().add_town()
    sample.add("Town-050", "town-file", rate=1)
    sample.add("Town-051x", "town-file", rate=150)
    flats, dropped = build(tmp_path, sample)
    assert set(flats["source"]) == {"wide"}
    assert flats.loc["Town-050", "rate_usd"] == 150
    assert dropped["other_cities"]["only_in_a_city_file"] == 1


def test_older_tirana_prices_are_saved_without_the_factor(tmp_path):
    """The factor is measured on the tuning half, so the split applies it and not this step."""
    sample = Sample().add("old", city="Tirana", rate=50).add("new", "tirana-file", city="Tirana", rate=60)
    flats, _ = build(tmp_path, sample)
    assert flats["rate_usd"].to_dict() == {"old": 50, "new": 60}
    assert flats["income_usd"].to_dict() == {"old": 6000, "new": 7200}


def test_each_filter_drops_and_counts_its_flats(tmp_path):
    sample = Sample().add("good", city="Tirana")
    sample.add("room", city="Tirana", room_type="private_room")
    sample.add("short", city="Tirana", months=11)
    sample.add("empty", city="Tirana", nights=0)
    sample.add("limit", city="Tirana", ttm_blocked_days=180)
    sample.add("blocked", city="Tirana", ttm_blocked_days=181)
    sample.add("cheap", city="Tirana", rate=9.9)  # 4.95 euros
    sample.add("dear", city="Tirana", rate=1000.0)  # 500 euros, still allowed
    sample.add("dearer", city="Tirana", rate=1001.0)
    flats, dropped = build(tmp_path, sample)
    assert set(flats.index) == {"good", "limit", "dear"}
    assert dropped["tirana"] == {
        "rows_read": 0,
        "one_row_per_flat": 0,
        "not_an_entire_home": 1,
        "fewer_than_12_months": 1,
        "missing_rate_or_nights": 1,
        "blocked_more_than_180_days": 1,
        "rate_outside_5_to_500_euros": 2,
    }


def test_a_missing_value_drops_only_the_targets(tmp_path):
    sample = Sample().add("no-revenue", city="Tirana").add("no-bedrooms", city="Tirana", bedrooms=None)
    sample.months[3]["revenue"] = None
    flats, dropped = build(tmp_path, sample)
    assert list(flats.index) == ["no-bedrooms"]
    assert pd.isna(flats.loc["no-bedrooms", "bedrooms"]), "missing values are never filled"
    assert dropped["tirana"]["missing_rate_or_nights"] == 1


def test_flats_near_tirana_do_not_hide_in_other_cities(tmp_path):
    sample = Sample().add_town()
    edge = load.TIRANA_LATITUDE[1]
    for row in sample.listings:  # the town lies 33 km north, so that both flats can belong to it
        row |= {"latitude": edge + 0.3, "longitude": 19.8}
    sample.add("near", position=(edge + 0.08, 19.8), rate=150)  # about 9 km
    sample.add("far", position=(edge + 0.10, 19.8), rate=150)  # about 11 km
    flats, dropped = build(tmp_path, sample)
    assert "near" not in flats.index
    assert "far" in flats.index
    assert dropped["other_cities"]["within_10_km_of_the_tirana_box"] == 1


def test_a_flat_far_from_its_city_is_dropped(tmp_path):
    sample = Sample().add_town()  # at 50 degrees north, one degree is about 111 km
    sample.add("outskirts", position=(50.89, 10.0), rate=150)  # about 99 km
    sample.add("elsewhere", position=(50.91, 10.0), rate=150)  # about 101 km
    flats, dropped = build(tmp_path, sample)
    assert "outskirts" in flats.index and "elsewhere" not in flats.index
    assert dropped["other_cities"]["over_100_km_from_the_city"] == 1


def test_a_city_is_trimmed_first_and_then_needs_100_flats(tmp_path):
    flats, dropped = build(tmp_path, Sample().add_town("Large", 104).add_town("Small", 103))
    assert flats["city"].value_counts().to_dict() == {"Large": 100}
    assert flats["rate_usd"].agg(["min", "max"]).to_list() == [102, 201]
    # The 1% line of both lies between the second and the third flat, so two go at each end.
    assert dropped["other_cities"]["cheapest_and_dearest_1_percent"] == 8
    assert dropped["other_cities"]["city_with_fewer_than_100_flats"] == 99


def test_running_twice_gives_the_same_files(tmp_path):
    sample = Sample().add_town()
    for number in range(30):
        sample.add(f"t{number}", city="Tirana", rate=50.0 + number)
    paths = [tmp_path / path for path in (contract.FLATS, contract.FILTERS, contract.CHECK_20)]
    build(tmp_path, sample)
    first = [path.read_bytes() for path in paths]
    sample.listings.reverse()
    sample.months.reverse()
    build(tmp_path, sample)
    assert [path.read_bytes() for path in paths] == first


def test_the_check_file_keeps_every_digit_and_the_answers(tmp_path):
    sample = Sample()
    for number in range(25):
        sample.add(f"t{number:02}", city="Tirana", rate=80.0)
    build(tmp_path, sample)
    path = tmp_path / contract.CHECK_20
    table = pd.read_csv(path, dtype=str)
    known = {str(int(LONG_ID) + number) for number in range(25)}
    assert len(table) == 20
    assert set(table["airbnb"].str.rsplit("/", n=1).str[1]) <= known
    assert set(table["rate_eur"].astype(float)) == {40.0}
    assert table["map"].str.contains("mlat=41.3275&mlon=19.8187").all()
    assert table[contract.CHECK_COLUMNS].isna().all(axis=None)

    table.loc[0, "note"] = "looks right"
    table.to_csv(path, index=False)
    build(tmp_path, sample)
    assert pd.read_csv(path, dtype=str).loc[0, "note"] == "looks right"


def test_the_check_file_never_shows_a_flat_of_the_test_half(tmp_path):
    far = (41.35, 19.85)
    sample = Sample()
    for number in range(15):
        sample.add(f"tuning{number:02}", city="Tirana", rate=80.0)
        sample.add(f"test{number:02}", city="Tirana", rate=90.0, position=far)
    sample.test_cells = [h3.latlng_to_cell(*far, H3_RESOLUTION)]
    build(tmp_path, sample)
    table = pd.read_csv(tmp_path / contract.CHECK_20, dtype=str)
    assert len(table) == 15
    assert set(table["rate_eur"].astype(float)) == {40.0}


def test_without_halves_there_is_no_check_file(tmp_path):
    """Nobody can tell yet which flats have to stay closed."""
    root = Sample().add("t", city="Tirana").write(tmp_path)
    (root / TEST_CELLS).unlink()
    assert contract.build_flats(root)[2] is False
    assert not (root / contract.CHECK_20).exists()
