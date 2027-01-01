"""The final test, on made-up flats. The real test half is never opened here."""

import json
import os
import shutil

import numpy as np
import pandas as pd
import pytest
from fastapi.testclient import TestClient

import train
from api import main, schemas
from api.main import app, get_predictor, get_quiz
from ml import clusters, evaluate, ranges, season
from ml.baseline import VALIDATION, cell_folds
from ml.contract import QUIZ, TEST_CELLS
from ml.evaluate import DRY_RUN, FINAL_TEST, REPORT, SHIPPED, Refused
from ml.features import AMENITY_COLUMNS, FEATURES
from ml.predict import WrongModels
from ml.split import DISTANCE_ZONES, load_tuning
from tests.test_train import EUR_PER_USD, few_alphas, tirana_flats, write  # noqa: F401

NAMES = [path.name for path in (QUIZ, REPORT, FINAL_TEST)]
SUSPICIOUS = {
    "flats": 64,
    "flagged": 0,
    "all_flats": {"rate_error_eur": 14.69, "rate_error_percent": 21.2, "nights_error_points": 18.9},
    "without_flagged": {"rate_error_eur": 14.69, "rate_error_percent": 21.2, "nights_error_points": 18.9},
}


def flats_with_details():
    """The flats of test_train with every detail the form asks for. Each cell reaches into every zone."""
    flats = tirana_flats()
    number, random = np.arange(len(flats)), np.random.default_rng(8)
    return flats.assign(
        distance_zone=[DISTANCE_ZONES[place // 16 % 3] for place in number],
        lat=random.uniform(41.30, 41.35, len(flats)),
        lng=random.uniform(19.78, 19.86, len(flats)),
        beds=flats["bedrooms"].fillna(1) + 1,
        baths=1.5,
        min_nights=np.where(number % 7, 2.0, np.nan),
        professional_management=np.where(number % 3, 0.0, np.nan),
    )


@pytest.fixture(scope="module")
def trained(tmp_path_factory, few_alphas):  # noqa: F811
    """A folder with the made-up tables, every score the report needs, and the saved models."""
    root = write(tmp_path_factory.mktemp("trained"), flats_with_details())
    ranges.measure_coverage(root)
    season.measure_season(root)
    clusters.measure_market(root)
    scores = json.loads((root / VALIDATION).read_text(encoding="utf-8"))
    (root / VALIDATION).write_text(json.dumps({**scores, "suspicious": {"scores": SUSPICIOUS}}), "utf-8")
    train.train(root)
    return root


@pytest.fixture
def root(tmp_path, trained, monkeypatch):
    monkeypatch.delenv("FINAL_TEST", raising=False)
    shutil.copytree(trained, tmp_path, dirs_exist_ok=True)
    return tmp_path


@pytest.fixture(scope="module")
def dry(tmp_path_factory, trained):
    """A folder after a dry run."""
    root = tmp_path_factory.mktemp("dry")
    shutil.copytree(trained, root, dirs_exist_ok=True)
    evaluate.evaluate(root)
    return root


@pytest.fixture(scope="module")
def tested(tmp_path_factory, trained):
    """A folder after the final test."""
    root = tmp_path_factory.mktemp("tested")
    shutil.copytree(trained, root, dirs_exist_ok=True)
    evaluate.evaluate(root, final=True, ask=lambda _: "YES")
    return root


def must_not_be_called(*_):
    raise AssertionError("this must not be called")


def read(path):
    return json.loads(path.read_text(encoding="utf-8"))


def files_of(root):
    return {path.relative_to(root): path.read_bytes() for path in root.rglob("*") if path.is_file()}


def change_flats(root, change):
    table = pd.read_parquet(root / FEATURES)
    change(table).to_parquet(root / FEATURES, index=False)


# Known answers


def tiny_test():
    """Six flats in three cells, one cell per zone. Every flat costs 100 dollars and is booked half the year.
    The shipped version is 10, 20 and 30% too dear, and 10, 0 and 20 points off."""
    flats = pd.DataFrame(
        {
            "cell": np.repeat(["a", "b", "c"], 2),
            "distance_zone": np.repeat(DISTANCE_ZONES, 2),
            "lat": np.repeat([41.33, 41.34, 41.35], 2),
            "lng": 19.82,
            "rate_usd": 100.0,
            "nights_share": 0.5,
            "income_usd": 100 * 0.5 * 365,
        },
        index=np.arange(6) + 50,
    )

    def column(*values):
        return pd.Series(np.repeat(np.array(values, dtype=float), 2), index=flats.index)

    rate, nights = column(110, 120, 130), column(0.6, 0.5, 0.3)
    predicted = {
        "baseline": (column(150, 150, 150), column(0.5, 0.5, 0.5)),
        "tirana_only": (column(140, 140, 140), column(0.5, 0.5, 0.5)),
        "other_cities": (column(200, 200, 200), column(0.9, 0.9, 0.9)),
        SHIPPED: (rate, nights),
    }
    everything = pd.DataFrame({"low": 0.0, "likely": 0.5, "high": 1e9}, index=flats.index)
    around = {
        "rate": pd.DataFrame({"low": rate * 0.85, "likely": rate, "high": rate * 1.15}),
        "nights": everything,
        "income": everything,
    }
    known = pd.DataFrame({"lat": [41.331], "lng": [19.82]})  # 111 m from cell a, 1 km from cell b
    return flats, predicted, around, known


@pytest.fixture
def scores():
    flats, predicted, around, known = tiny_test()
    return evaluate.score(flats, predicted, around, known, 0.5)[0]


def test_known_errors(scores):
    shipped, baseline = scores["versions"][SHIPPED], scores["versions"]["baseline"]
    assert shipped["rate_error_percent"] == {"value": 20, "low": 10, "high": 30}
    assert shipped["rate_error_eur"] == {"value": 10, "low": 5, "high": 15}
    assert shipped["nights_error_points"]["value"] == 10
    # 110 x 0.6, 120 x 0.5 and 130 x 0.3 against 100 x 0.5, times 365 nights and 0.5 euros.
    assert shipped["income_error_eur"]["value"] == pytest.approx((16 + 10 + 11) / 3 * 365 * 0.5, abs=0.01)
    assert baseline["rate_error_percent"] == {"value": 50, "low": 50, "high": 50}
    assert baseline["income_error_eur"]["value"] == 25 * 365 * 0.5


def test_known_gains(scores):
    gains = scores["gain_of_shipped_over"]
    assert gains["baseline"]["rate_error_percent"] == {"value": 30, "low": 20, "high": 40}
    assert gains["tirana_only"]["rate_error_percent"] == {"value": 20, "low": 10, "high": 30}
    assert gains["baseline"]["nights_error_points"]["value"] == -10


def test_known_shares_inside_the_ranges(scores):
    assert scores["ranges"]["rate"]["coverage_percent"]["value"] == 33.33  # only the flats of cell a
    assert scores["ranges"]["rate"]["below_the_range_percent"] == 66.7
    for target in ("nights", "income"):
        assert scores["ranges"][target]["coverage_percent"] == {"value": 100, "low": 100, "high": 100}


def test_known_errors_per_zone(scores):
    zones = scores["zones_of_shipped"]
    assert [(zone["flats"], zone["cells"]) for zone in zones.values()] == [(2, 1)] * 3
    found = {name: zone["rate_error_percent"] for name, zone in zones.items()}
    assert found == {
        zone: {"value": off, "low": off, "high": off}
        for zone, off in zip(DISTANCE_ZONES, (10, 20, 30), strict=True)
    }


def test_flats_close_to_a_known_one_are_left_out_of_a_second_score(scores):
    far = scores["without_flats_near_known_ones"]
    assert (far["left_out"], far["flats"]) == (2, 4)
    assert far["versions"][SHIPPED]["rate_error_percent"]["value"] == 25
    assert far["gain_of_shipped_over"]["baseline"]["rate_error_percent"]["value"] == 25


def test_if_every_flat_is_close_there_is_no_second_score():
    flats, predicted, around, _ = tiny_test()
    far = evaluate.score(flats, predicted, around, flats, 0.5)[0]["without_flats_near_known_ones"]
    assert far == {"closer_than_km": 0.2, "left_out": 6, "flats": 0}


def test_known_pass_marks(scores):
    assert list(scores["pass_marks"]["rate"].values()) == [True, True, False]
    assert list(scores["pass_marks"]["nights"].values()) == [False, False, False]


# The dry run


def test_the_dry_run_never_opens_the_test_half(root, monkeypatch):
    monkeypatch.setattr(evaluate, "load_test", must_not_be_called)
    before = files_of(root)
    evaluate.evaluate(root, ask=must_not_be_called)
    after = files_of(root)
    assert set(after) - set(before) == {DRY_RUN / name for name in NAMES}
    assert {path: after[path] for path in before} == before
    assert "FINAL_TEST" not in os.environ


def test_nothing_is_missing_in_the_dry_run(dry, tested):
    """The dry run has every part of the final test, so a part that breaks is found before the real one."""

    def parts(value):
        """Every name in the file, however deep. Of a list only the first entry."""
        if isinstance(value, list):
            return [parts(value[0])] if value and isinstance(value[0], dict) else "list"
        if isinstance(value, dict):
            return {name: parts(entry) for name, entry in value.items()}
        return "value"

    for path in (QUIZ, REPORT, FINAL_TEST):
        assert parts(read(dry / DRY_RUN / path.name)) == parts(read(tested / path))
    result = read(dry / DRY_RUN / FINAL_TEST.name)
    assert result["dry_run"] is True
    assert result["model_version"] == "dry run"


def test_in_the_dry_run_the_fold_has_no_say_in_its_own_prediction(dry, root, monkeypatch):
    tuning = load_tuning(root)
    _, played = evaluate.dry_run_halves(tuning)
    assert set(played["distance_zone"]) == set(DISTANCE_ZONES)
    assert cell_folds(tuning).loc[played.index].nunique() == 1

    def dearer(table):
        here = table["flat_id"].isin(played["flat_id"])
        return table.assign(
            rate_usd=table["rate_usd"].mask(here, table["rate_usd"] * 3),
            nights_share=table["nights_share"].mask(here, 0.99),
        )

    change_flats(root, dearer)
    monkeypatch.setattr(evaluate, "check_shipped", lambda *_: None)  # the saved models know the old prices
    evaluate.evaluate(root)
    for one, other in zip(read(dry / DRY_RUN / QUIZ.name), read(root / DRY_RUN / QUIZ.name), strict=True):
        assert other["real_rate"] == pytest.approx(3 * one["real_rate"], abs=0.02)
        for name in ("predicted_rate", "baseline_rate"):
            assert other[name] == pytest.approx(one[name])


def test_a_dry_run_needs_a_fold_with_every_zone(root):
    tuning = load_tuning(root)
    with pytest.raises(ValueError, match="every distance zone"):
        evaluate.dry_run_halves(tuning[tuning["distance_zone"] != "edge"])


def test_the_dry_run_does_not_score_the_saved_models(dry):
    """They have learned from the fold that plays the test half."""
    _, played = evaluate.dry_run_halves(load_tuning(dry))
    likely = evaluate.predict_ranges(*evaluate.load_shipped(dry), played)["rate"]["likely"]
    saved = (likely / played["rate_usd"] - 1).abs().mean() * 100
    found = read(dry / DRY_RUN / FINAL_TEST.name)["versions"][SHIPPED]["rate_error_percent"]["value"]
    assert abs(found - saved) > 0.1


# The final test


def test_the_final_test_scores_the_test_half_with_the_saved_models(tested, trained, monkeypatch):
    result = read(tested / FINAL_TEST)
    closed = flats_with_details()
    closed = closed[closed["cell"].isin(read(tested / TEST_CELLS))]
    assert result["dry_run"] is False
    assert (result["flats"], result["cells"]) == (len(closed), closed["cell"].nunique())
    assert result["flats_learned_from"] == len(flats_with_details()) - len(closed)
    assert not (tested / DRY_RUN).exists()

    monkeypatch.setenv("FINAL_TEST", "1")
    flats = evaluate.load_test(tested)
    price, nights, around = evaluate.load_shipped(trained)
    found = evaluate.predict_ranges(price, nights, around, flats)
    off = (found["rate"]["likely"] / flats["rate_usd"] - 1).abs() * 100
    assert result["versions"][SHIPPED]["rate_error_percent"]["value"] == pytest.approx(off.mean(), abs=0.01)
    off = (found["income"]["likely"] - flats["income_usd"]).abs() * EUR_PER_USD
    assert result["versions"][SHIPPED]["income_error_eur"]["value"] == pytest.approx(off.mean(), abs=0.01)
    inside = (flats["rate_usd"] >= found["rate"]["low"]) & (flats["rate_usd"] <= found["rate"]["high"])
    assert result["ranges"]["rate"]["coverage_percent"]["value"] == pytest.approx(
        inside.mean() * 100, abs=0.01
    )


def test_the_test_half_is_locked_again_afterwards(root):
    evaluate.evaluate(root, final=True, ask=lambda _: "YES")
    assert "FINAL_TEST" not in os.environ
    with pytest.raises(PermissionError, match="locked"):
        evaluate.load_test(root)


def test_a_second_run_is_refused(tested, monkeypatch):
    monkeypatch.setattr(evaluate, "load_test", must_not_be_called)
    before = files_of(tested)
    with pytest.raises(Refused, match="runs once"):
        evaluate.evaluate(tested, final=True, ask=must_not_be_called)
    assert files_of(tested) == before


def test_after_the_final_test_a_dry_run_changes_nothing_in_it(tested):
    before = files_of(tested)
    evaluate.evaluate(tested)
    after = files_of(tested)
    shutil.rmtree(tested / DRY_RUN)
    assert {path: after[path] for path in before} == before


@pytest.mark.parametrize("answer", ["", "yes", "Y", "NO", "YES please"])
def test_without_a_yes_the_test_half_stays_closed(root, monkeypatch, answer):
    monkeypatch.setattr(evaluate, "load_test", must_not_be_called)
    before = files_of(root)
    with pytest.raises(Refused, match="still closed"):
        evaluate.evaluate(root, final=True, ask=lambda _: answer)
    assert files_of(root) == before


@pytest.mark.parametrize("column", ["rate_usd", "nights_share"])
def test_models_that_do_not_fit_the_data_stop_the_test_before_it_opens(root, monkeypatch, column):
    monkeypatch.setattr(evaluate, "load_test", must_not_be_called)
    change_flats(root, lambda table: table.assign(**{column: table[column].mask(table["is_tirana"], 0.7)}))
    with pytest.raises(WrongModels, match="train.py"):
        evaluate.evaluate(root, final=True, ask=must_not_be_called)
    assert not (root / FINAL_TEST).exists()


def test_a_crash_before_the_end_writes_nothing(root, monkeypatch):
    """So the test is not locked with half a result."""
    monkeypatch.setattr(evaluate, "make_quiz", must_not_be_called)
    before = files_of(root)
    with pytest.raises(AssertionError):
        evaluate.evaluate(root, final=True, ask=lambda _: "YES")
    assert files_of(root) == before
    assert "FINAL_TEST" not in os.environ


@pytest.mark.parametrize("arguments", [[], ["--dry-run", "--final"]])
def test_a_person_has_to_say_which_run(monkeypatch, arguments):
    monkeypatch.setattr("sys.argv", ["evaluate", *arguments])
    monkeypatch.setattr(evaluate, "evaluate", must_not_be_called)
    with pytest.raises(SystemExit):
        evaluate.main()


# What is written


def test_the_report_fits_the_contract_and_agrees_with_itself(tested):
    report = schemas.ModelReport.model_validate(read(tested / REPORT))
    result = read(tested / FINAL_TEST)
    assert report.example is False
    assert report.model_version == get_manifest_version(tested)
    errors = {version.version: version.errors for version in report.versions}
    assert list(errors) == evaluate.VERSIONS
    for gain, other in (
        (report.gain_over_baseline, "baseline"),
        (report.gain_over_tirana_only, "tirana_only"),
    ):
        for measure in schemas.Measures.model_fields:
            expected = getattr(errors[other], measure).value - getattr(errors[SHIPPED], measure).value
            assert getattr(gain, measure).value == pytest.approx(expected, abs=0.011)
    # Shares in the contract, percent and points in the other file.
    percent = result["versions"][SHIPPED]["rate_error_percent"]["value"]
    assert errors[SHIPPED].rate_share.value == pytest.approx(percent / 100)
    assert 0 <= report.coverage.nights.low <= report.coverage.nights.high <= 1
    assert sum(zone.flats for zone in report.zones) == report.test_flats == result["flats"]
    assert report.learned_from.tirana_flats == result["flats_learned_from"]
    assert report.suspicious_calendars.all_flats.rate_share == 0.212
    assert report.suspicious_calendars.all_flats.nights == 0.189


def get_manifest_version(root):
    return evaluate.short_version(read(root / train.MANIFEST)["code_version"])


def test_the_worst_flats_are_the_worst_in_percent(tested):
    result, report = read(tested / FINAL_TEST), read(tested / REPORT)
    off = [
        abs(flat["predicted_rate"]["likely"] / flat["real_rate"] - 1) * 100 for flat in result["worst_flats"]
    ]
    assert len(off) == 10
    assert off == sorted(off, reverse=True)
    assert off == pytest.approx([flat["rate_error_percent"] for flat in result["worst_flats"]], abs=0.15)
    for one, other in zip(report["worst_flats"], result["worst_flats"], strict=True):
        assert one == {name: other[name] for name in one}


def test_no_id_and_no_exact_position_is_written(tested):
    for path in (QUIZ, REPORT, FINAL_TEST):
        text = (tested / path).read_text(encoding="utf-8")
        assert "secret" not in text  # every flat_id
        assert "cell-" not in text
    for path in (REPORT, FINAL_TEST):
        assert '"lat"' not in (tested / path).read_text(encoding="utf-8")


def test_the_quiz_has_only_flats_the_form_can_describe(tested):
    quiz = [schemas.QuizAnswer(**flat) for flat in read(tested / QUIZ)]
    closed = flats_with_details()
    closed = closed[closed["cell"].isin(read(tested / TEST_CELLS))]
    assert closed["bedrooms"].isna().any()
    assert len(quiz) == min(evaluate.QUIZ_FLATS, closed["bedrooms"].notna().sum())
    assert [flat.number for flat in quiz] == list(range(1, len(quiz) + 1))
    assert {flat.total for flat in quiz} == {len(quiz)}
    assert any(flat.flat.min_nights is None for flat in quiz)


def quiz_of(flats):
    rate = pd.DataFrame({"low": 1.0, "likely": 2.0, "high": 3.0}, index=flats.index)
    about = {"example": False, "model_version": "test", "data_date": "2026-11-30"}
    return evaluate.make_quiz(flats, rate, rate["likely"], EUR_PER_USD, about)


def test_the_quiz_stops_at_60_flats_and_prices_have_no_say():
    flats = flats_with_details().dropna(subset=["bedrooms"])
    quiz = quiz_of(flats)
    assert len(flats) > len(quiz) == 60
    other = quiz_of(flats.assign(rate_usd=flats["rate_usd"][::-1].to_numpy()))
    assert [flat.pin for flat in other] == [flat.pin for flat in quiz]


@pytest.mark.parametrize(
    "change",
    [
        {"guests": np.nan},
        {"baths": 1.3},
        {"min_nights": 90},
        {"lat": 42.0},
        {next(iter(AMENITY_COLUMNS)): np.nan},
    ],
)
def test_a_flat_that_does_not_fit_the_form_is_not_in_the_quiz(change):
    flats = flats_with_details().dropna(subset=["bedrooms"]).head(3)
    assert len(quiz_of(flats)) == 3
    for name, value in change.items():
        flats.loc[flats.index[1], name] = value
    assert len(quiz_of(flats)) == 2


# GET /quiz


@pytest.fixture
def client(tested, monkeypatch):
    predictor = get_predictor()  # before the root changes
    app.dependency_overrides[get_predictor] = lambda: predictor
    monkeypatch.setattr(main, "ROOT", tested)
    get_quiz.cache_clear()
    yield TestClient(app)
    app.dependency_overrides.clear()
    get_quiz.cache_clear()


def test_the_quiz_answers_with_each_flat_by_its_number(client, tested):
    for flat in read(tested / QUIZ):
        response = client.get("/quiz", params={"number": flat["number"]})
        assert response.status_code == 200
        assert response.json() == flat


def test_without_a_number_the_quiz_answers_with_any_flat(client, tested):
    numbers = {client.get("/quiz").json()["number"] for _ in range(40)}
    assert len(numbers) > 5
    assert numbers <= {flat["number"] for flat in read(tested / QUIZ)}


@pytest.mark.parametrize("number", ["0", "1000", "one"])
def test_a_number_that_is_not_in_the_quiz_is_named(client, number):
    response = client.get("/quiz", params={"number": number})
    assert response.status_code == 422
    assert (response.json()["code"], response.json()["field"]) == ("invalid_input", "number")


def test_before_the_final_test_only_the_quiz_has_no_answer(client, tested, tmp_path, monkeypatch):
    monkeypatch.setattr(main, "ROOT", tmp_path)
    response = client.get("/quiz")
    assert response.status_code == 503
    assert response.json()["code"] == "not_built"
    assert client.get("/health").status_code == 200
    (tmp_path / QUIZ).parent.mkdir(parents=True)
    shutil.copyfile(tested / QUIZ, tmp_path / QUIZ)  # the final test has run, without a new start
    assert client.get("/quiz").status_code == 200
