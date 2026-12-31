"""Training and saving the models, on small made-up tables. The real data is not in Git."""

import json
import os
import pickle
import subprocess
import sys
from pathlib import Path

import joblib
import numpy as np
import pandas as pd
import pytest

import train
from ml import clusters, europe, ranges, season, split, tirana
from ml.baseline import VALIDATION, look_up_baseline, predict_baseline
from ml.contract import CURRENCY, TEST_CELLS
from ml.europe import BEST_PARAMS, SIMILAR_CITIES
from ml.features import AMENITY_COLUMNS, FEATURE_LIST, FEATURES
from ml.income import income_range, incomes_of_the_app
from ml.load import CALENDAR, LISTINGS, PLACES
from ml.reasons import explain_rate
from ml.split import DISTANCE_ZONES
from ml.trained import predict_ranges
from ml.zones import RENT_ZONES
from tests.test_europe import INPUTS, city
from tests.test_season import calendar_of

REPOSITORY = Path(__file__).resolve().parents[1]
EUR_PER_USD = 0.5
CLOSED = [f"cell-{number}" for number in range(8, 16)]
SOURCES = [
    {"id": "wide", "country": None, "city": None, "last_month": "2026-01"},
    {"id": "tirana-file", "country": "Albania", "city": "Tirana", "last_month": "2026-02"},
]
STEP_1 = {
    "best": "hist_gradient_boosting",
    "settings": {"hist_gradient_boosting": {"max_iter": 20, "min_samples_leaf": 20}},
}
SIMILAR = {"best": "random_forest", "settings": {"random_forest": {"min_samples_leaf": 5}}}
OPTION = {"step_1": "europe", "inputs": ["step_1_europe", "distance_km", "zone_rent_level"], "alpha": 10}
# What a new process does with the saved files. It gets the flats, and no other data.
NEW_PROCESS = """
import pickle, sys
from pathlib import Path
import pandas as pd
from tests.test_train import answers
found = answers(Path("models"), pd.read_parquet("asked.parquet"))
Path("answers.pickle").write_bytes(pickle.dumps(found))
"""


def with_guests_and_amenities(flats):
    """Two guests per bedroom, and more amenities in every second flat."""
    number, listed = np.arange(len(flats)), {}
    for place, name in enumerate(AMENITY_COLUMNS):
        listed[name] = ((number + place) % np.where(number % 2, 2, 5) == 0) * 1.0
    return flats.assign(guests=flats["bedrooms"].fillna(1) * 2 + 1, **listed)


def tirana_flats():
    """Sixteen cells of 8 flats, half of them closed."""
    flats = with_guests_and_amenities(city("Tirana", "Albania", 50, 128, 7, lat=41.33, lng=19.82))
    number = np.arange(len(flats)) % 16
    random = np.random.default_rng(3)
    return flats.assign(
        flat_id=[f"secret-{flat}" for flat in range(len(flats))],
        source=np.where(random.random(len(flats)) < 0.5, "wide", "tirana-file"),
        cell=[f"cell-{cell}" for cell in number],
        distance_zone=[DISTANCE_ZONES[cell % 3] for cell in number],
        zone_rent_level=random.uniform(0.8, 1.3, len(flats)),
        rate_usd=flats["rate_usd"] * np.exp(random.normal(0, 0.3, len(flats))),
        nights_share=random.uniform(0.05, 0.9, len(flats)),
    )


def write(root, tirana_table):
    """Every file that train.py reads, except the scores."""
    others = [
        with_guests_and_amenities(city(f"City {number}", "C", 50 + 30 * number, 60, number))
        for number in range(6)
    ]
    table = pd.concat([tirana_table, *others], ignore_index=True)
    typical = table.groupby(["is_tirana", "country", "city"])["distance_km"].transform("median")
    table["distance_relative"] = table["distance_km"] / typical
    calendar, table["nights_share"] = calendar_of(table, SOURCES)
    table["income_usd"] = table["rate_usd"] * table["nights_share"] * 365
    files = {
        FEATURE_LIST: {"every_city": INPUTS, "tirana_only": ["zone_rent_level"]},
        CURRENCY: {"eur_per_usd": EUR_PER_USD},
        SIMILAR_CITIES: [{"city": f"City {number}", "country": "C"} for number in range(5)],
        BEST_PARAMS: {
            "price": {"europe": STEP_1, "similar": SIMILAR},
            "nights": {"europe": STEP_1, "similar": SIMILAR},
            "price_tirana": {"other_cities_tuned": OPTION},
        },
        TEST_CELLS: CLOSED,
        split.PRICE_FACTOR: {"factor": 1.1},
        train.SOURCES: SOURCES,
        train.RAW_MANIFEST: [
            {
                "source": source["id"],
                "snapshot_date": source["last_month"],
                "rows": 10 + number,
                "calendar": {"rows": 100 + number},
            }
            for number, source in enumerate(SOURCES)
        ],
    }
    for path, content in files.items():
        (root / path).parent.mkdir(parents=True, exist_ok=True)
        (root / path).write_text(json.dumps(content), encoding="utf-8")
    for path in (
        PLACES,
        RENT_ZONES,
        season.INSTAT,
    ):  # the real ones, they are in Git and say nothing about a flat
        (root / path).parent.mkdir(parents=True, exist_ok=True)
        (root / path).write_bytes((REPOSITORY / path).read_bytes())
    table.to_parquet(root / FEATURES, index=False)
    (root / CALENDAR).parent.mkdir(parents=True, exist_ok=True)
    calendar.to_parquet(root / CALENDAR, index=False)
    stay = 2 + np.arange(len(table)) % 5
    listings = table[["flat_id"]].assign(ttm_avg_length_of_stay=stay.astype(float))
    listings.to_parquet(root / LISTINGS, index=False)
    return root


def answers(models, flats):
    """Everything the saved files can say about these flats."""
    price, nights, around, months, groups = (joblib.load(models / file) for file in train.FILES.values())
    step_1 = price.step_1[price.option["step_1"]]
    reasons = [
        explain_rate(step_1, price.correction, price.option, price.averages, flats.loc[[number]], EUR_PER_USD)
        for number in flats.index
    ]
    steps = [{"base": base} | {step["label"]: step["euros"] for step in steps} for base, steps in reasons]
    year = predict_ranges(price, nights, around, flats)
    by_month = months.predict(year["rate"]["likely"], year["nights"]["likely"])
    placed = flats.assign(distance_relative=flats["distance_km"] / price.typical_km)
    return {
        **year,
        **{f"{name} {end}": table for name, ends in by_month.items() for end, table in ends.items()},
        "baseline": look_up_baseline(price.baseline, flats),
        "reasons": pd.DataFrame(steps),
        "groups": groups.predict(placed, year["rate"]["likely"]),
    }


def assert_same(one, other):
    """Equal up to rounding, because a Random Forest adds up its trees in any order."""
    assert set(one) == set(other)
    for name in one:
        pd.testing.assert_frame_equal(one[name], other[name], rtol=1e-9, atol=1e-9)


def closed(*_):
    raise AssertionError("the test half was opened")


@pytest.fixture(scope="module")
def few_alphas():
    with pytest.MonkeyPatch.context() as patch:
        patch.setattr(tirana, "ALPHAS", [10, 1000])  # fewer than in reality, to save time
        patch.setattr(season, "CANDIDATES", [("random_forest", {"min_samples_leaf": 100})])
        patch.setattr(clusters, "MARKET_RESAMPLES", 1)
        chosen = "{}_{}".format(*clusters.CHOSEN)  # as on the real flats
        patch.setattr(
            clusters,
            "recommend",
            lambda tried: next(one for one in tried if f"{one['method']}_{one['groups']}" == chosen),
        )
        patch.setattr(split, "load_test", closed)
        patch.delenv("FINAL_TEST", raising=False)
        yield


@pytest.fixture(scope="module")
def trained(tmp_path_factory, few_alphas):
    """A folder with the made-up tables, the measured ranges and the saved models."""
    root = write(tmp_path_factory.mktemp("trained"), tirana_flats())
    ranges.measure_coverage(root)
    season.measure_season(root)
    clusters.measure_market(root)
    train.train(root)
    return root


@pytest.fixture
def root(tmp_path, trained):
    """The same folder before training, to change something in it."""
    write(tmp_path, tirana_flats())
    (tmp_path / VALIDATION).parent.mkdir()
    (tmp_path / VALIDATION).write_bytes((trained / VALIDATION).read_bytes())
    return tmp_path


@pytest.fixture(scope="module")
def asked():
    """New flats, without a price or nights. One has unknown bedrooms, one more than any known flat."""
    flats = tirana_flats().iloc[::9].drop(columns=["rate_usd", "nights_share"])
    flats.iloc[0, flats.columns.get_loc("bedrooms")] = np.nan
    flats.iloc[1, flats.columns.get_loc("bedrooms")] = 6.0
    return flats


def nothing_saved(root):
    return not [file for file in (root / train.MODELS).iterdir() if file.name != VALIDATION.name]


def test_training_twice_gives_the_same_predictions(root, trained, asked):
    train.train(root)
    assert_same(answers(root / train.MODELS, asked), answers(trained / train.MODELS, asked))


def test_the_saved_files_work_alone_in_a_new_process(tmp_path, trained, asked):
    (tmp_path / train.MODELS).mkdir()
    for file in train.FILES.values():
        (tmp_path / train.MODELS / file).write_bytes((trained / train.MODELS / file).read_bytes())
    asked.to_parquet(tmp_path / "asked.parquet")
    environment = {**os.environ, "PYTHONPATH": str(REPOSITORY)}
    subprocess.run([sys.executable, "-c", NEW_PROCESS], cwd=tmp_path, env=environment, check=True)
    found = pickle.loads((tmp_path / "answers.pickle").read_bytes())
    assert_same(found, answers(trained / train.MODELS, asked))


def test_the_test_half_stays_closed(root, trained, asked):
    """load_test() is never called, and other prices and nights in the test half change nothing."""
    flats = tirana_flats()
    in_test = flats["cell"].isin(CLOSED)
    assert in_test.sum() == 64
    changed = {"rate_usd": flats["rate_usd"].mask(in_test, 1e6)}
    changed["nights_share"] = flats["nights_share"].mask(in_test, 0.99)
    write(root, flats.assign(**changed))
    train.train(root)
    assert_same(answers(root / train.MODELS, asked), answers(trained / train.MODELS, asked))


def test_the_saved_models_are_the_measured_ones(trained, asked):
    """The same predictions as the functions behind the scores, and the ranges with the same widening."""
    price, nights, around, *_ = (joblib.load(trained / train.MODELS / file) for file in train.FILES.values())
    # With both versions of step 1, because the errors come from folds that choose between them again.
    known = tirana.add_step_1(split.load_tuning(trained), europe.train_price(trained))
    known = tirana.add_step_1_nights(known, europe.train_nights(trained))
    new = nights.add_step_1(price.add_step_1(asked))
    expected = tirana.predict_rate(tirana.fit_rate(known, OPTION), new, OPTION)
    pd.testing.assert_series_equal(price.predict(new), expected)
    pd.testing.assert_series_equal(nights.predict(new), tirana.predict_level(known, new))
    pd.testing.assert_frame_equal(
        look_up_baseline(price.baseline, new), predict_baseline(known, new), check_names=False
    )

    scores = json.loads((trained / VALIDATION).read_text(encoding="utf-8"))["ranges"]
    for target, version in train.SHIPPED.items():
        assert round(around.widen_by[target], 4) == scores[target][version]["widen_by"]
    # The errors give back the ranges behind the income scores.
    versions = ranges.versions(trained)
    settle_rate, settle_nights = (versions[target][name] for target, name in train.SHIPPED.items())
    app, _ = incomes_of_the_app(known, settle_rate, settle_nights)
    rate = known["rate_usd"].to_numpy() / np.exp(around.errors["rate"])
    share = known["nights_share"].to_numpy() - around.errors["nights"]
    again = income_range(rate, share, around.errors)
    assert again.to_numpy() == pytest.approx(app.to_numpy())


def test_the_saved_distance_gives_a_new_flat_its_relative_distance(trained):
    """It is the middle distance of all Tirana flats, as in the table the models learned from."""
    price = joblib.load(trained / train.MODELS / train.FILES["price"])
    assert price.typical_km == pytest.approx(tirana_flats()["distance_km"].median())
    known = split.load_tuning(trained)
    relative = known["distance_km"] / price.typical_km
    assert relative.to_numpy() == pytest.approx(known["distance_relative"].to_numpy())


def test_a_flat_at_the_very_centre_counts_as_far_as_our_closest_one(trained, asked):
    groups = joblib.load(trained / train.MODELS / train.FILES["groups"])
    assert groups.closest == split.load_tuning(trained)["distance_relative"].min() > 0
    rate = pd.Series(60.0, index=asked.index)

    def placed(distance):
        return groups.predict(asked.assign(distance_relative=distance), rate)

    pd.testing.assert_frame_equal(placed(0.0), placed(groups.closest))
    # Farther out nothing is held back.
    away = asked.assign(distance_relative=groups.closest * 3)
    found = groups.groups.place(clusters.describe_flats(away, rate / groups.usual_rate))
    assert placed(groups.closest * 3)["name"].tolist() == groups.about.loc[found, "name"].tolist()


def test_ranges_are_in_order(trained, asked):
    found = answers(trained / train.MODELS, asked)
    for target in ("rate", "nights", "income"):
        assert (found[target]["low"] <= found[target]["likely"]).all()
        assert (found[target]["likely"] <= found[target]["high"]).all()
    income = found["rate"]["likely"] * found["nights"]["likely"] * 365
    assert found["income"]["likely"].to_numpy() == pytest.approx(income.to_numpy())


def test_no_single_flat_is_saved(trained):
    price, nights, around, _, groups = (
        joblib.load(trained / train.MODELS / file) for file in train.FILES.values()
    )
    for saved in (price, nights, around, groups):
        assert b"secret-" not in pickle.dumps(saved)
    assert len(groups.about) == len(groups.groups.centres) == 3
    assert not {"flat_id", "cell", "lat", "lng", "rate_usd"} & set(around.errors)
    assert list(around.errors.index) == list(range(64))


def test_the_manifest_describes_the_files(trained):
    manifest = json.loads((trained / train.MANIFEST).read_text(encoding="utf-8"))
    assert manifest["data_date"] == "2026-02-28"  # the last day of the latest month
    assert manifest["sources"] == [
        {"source": "wide", "last_month": "2026-01", "listings": 10, "calendar_months": 100},
        {"source": "tirana-file", "last_month": "2026-02", "listings": 11, "calendar_months": 101},
    ]
    assert manifest["scikit_learn_version"] == train.sklearn.__version__
    assert manifest["code_version"]
    assert set(manifest["sha256"]) == set(train.SAVED)
    for file, fingerprint in manifest["sha256"].items():
        content = (trained / train.MODELS / file).read_bytes()
        assert train.hashlib.sha256(content).hexdigest() == fingerprint


def test_the_hexagons_count_the_flats_of_both_halves(trained):
    table = pd.read_parquet(trained / train.MODELS / train.HEX_TABLE)
    dots = pd.read_parquet(trained / train.MODELS / train.DOTS)
    assert not {"flat_id", "rate_usd", "nights_share", "income_usd"} & {*table, *dots}
    assert table["evidence"].max() == len(dots) == len(tirana_flats())
    assert (table["uncertain"] == (table["evidence"] < 10)).all()
    assert list(dots) == ["lat", "lng"]


def test_missing_tirana_settings_stop_it_with_a_clear_message(root, monkeypatch):
    settings = json.loads((root / BEST_PARAMS).read_text(encoding="utf-8"))
    del settings["price_tirana"]  # what tune.py does
    (root / BEST_PARAMS).write_text(json.dumps(settings), encoding="utf-8")
    monkeypatch.setattr(train, "train_price", closed)  # it stops before any training
    monkeypatch.chdir(root)
    with pytest.raises(SystemExit, match="no settings for Tirana.*python -m ml.tirana"):
        train.main()
    assert nothing_saved(root)


def test_ranges_that_were_not_measured_are_not_saved(root):
    scores = json.loads((root / VALIDATION).read_text(encoding="utf-8"))
    scores["ranges"]["nights"]["other_cities_level"]["widen_by"] += 0.01
    (root / VALIDATION).write_text(json.dumps(scores), encoding="utf-8")
    with pytest.raises(ValueError, match="ranges for nights.*python -m ml.ranges"):
        train.train(root)
    assert nothing_saved(root)


def test_months_that_were_not_measured_are_not_saved(root):
    scores = json.loads((root / VALIDATION).read_text(encoding="utf-8"))
    scores["season"]["pattern"]["nights"][0] += 0.01
    (root / VALIDATION).write_text(json.dumps(scores), encoding="utf-8")
    with pytest.raises(ValueError, match="months for nights.*python -m ml.season"):
        train.train(root)
    assert nothing_saved(root)


@pytest.mark.parametrize(
    ("change", "message"),
    [
        (lambda scores: scores.pop("season"), "no scores of the season.*python -m ml.season"),
        (
            lambda scores: scores["season"]["if_the_year_is_known"]["rate"].update(used="other_cities"),
            "the model of the season beats the average month",
        ),
    ],
)
def test_a_season_that_cannot_be_saved_stops_it(root, monkeypatch, change, message):
    scores = json.loads((root / VALIDATION).read_text(encoding="utf-8"))
    change(scores)
    (root / VALIDATION).write_text(json.dumps(scores), encoding="utf-8")
    monkeypatch.setattr(train, "train_price", closed)  # it stops before any training
    with pytest.raises(ValueError, match=message):
        train.train(root)
    assert nothing_saved(root)


def test_groups_that_were_not_measured_are_not_saved(root):
    scores = json.loads((root / VALIDATION).read_text(encoding="utf-8"))
    scores["market"]["groups"][0]["flats"] += 1
    (root / VALIDATION).write_text(json.dumps(scores), encoding="utf-8")
    with pytest.raises(ValueError, match="market groups differ.*python -m ml.clusters"):
        train.train(root)
    assert nothing_saved(root)


@pytest.mark.parametrize(
    ("change", "message"),
    [
        (lambda scores: scores.pop("market"), "no market groups.*python -m ml.clusters"),
        (lambda scores: scores["market"].update(recommended="kmeans_4"), "kmeans_4.*task 52"),
    ],
)
def test_groups_without_our_names_stop_it(root, monkeypatch, change, message):
    scores = json.loads((root / VALIDATION).read_text(encoding="utf-8"))
    change(scores)
    (root / VALIDATION).write_text(json.dumps(scores), encoding="utf-8")
    monkeypatch.setattr(train, "train_price", closed)  # it stops before any training
    with pytest.raises(ValueError, match=message):
        train.train(root)
    assert nothing_saved(root)


def test_a_source_that_was_not_loaded_again_stops_it(root):
    newer = [SOURCES[0], {**SOURCES[1], "last_month": "2026-06"}]
    (root / train.SOURCES).write_text(json.dumps(newer), encoding="utf-8")
    with pytest.raises(ValueError, match="tirana-file.*python -m ml.load"):
        train.train(root)
    assert nothing_saved(root)


def test_the_saved_settings_are_used_and_not_searched(root):
    """77 is not among the values that a search would try."""
    settings = json.loads((root / BEST_PARAMS).read_text(encoding="utf-8"))
    settings["price_tirana"]["other_cities_tuned"]["alpha"] = 77
    (root / BEST_PARAMS).write_text(json.dumps(settings), encoding="utf-8")
    train.train(root)
    price = joblib.load(root / train.MODELS / train.FILES["price"])
    assert price.correction["model"].alpha == 77
    assert price.step_1["europe"]["model"].max_iter == 20
