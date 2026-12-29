"""The baseline, on made-up flats."""

import json

import numpy as np
import pandas as pd
import pytest

from ml import baseline, split

EUR_PER_USD = 0.5  # not the real rate, so that a rate written into the code would show


def flats(*groups):
    """Each group is (zone, bedrooms, rates). The share of nights is a hundredth of the rate."""
    return pd.DataFrame(
        [
            {"distance_zone": zone, "bedrooms": bedrooms, "rate_usd": rate, "nights_share": rate / 100}
            for zone, bedrooms, rates in groups
            for rate in rates
        ]
    )


def predict(known, zone, bedrooms):
    new = pd.DataFrame({"distance_zone": [zone], "bedrooms": [bedrooms]})
    return baseline.predict_baseline(known, new).iloc[0].tolist()


def test_five_similar_flats_in_the_zone_are_enough():
    known = flats(("centre", 1.0, [10, 20, 30, 40, 90]), ("edge", 1.0, [1] * 9), ("centre", 2.0, [99] * 9))
    assert predict(known, "centre", 1.0) == [30, 0.3]


def test_with_four_the_same_bedrooms_in_the_whole_city_count():
    known = flats(("centre", 1.0, [10, 20, 30, 40]), ("edge", 1.0, [50]), ("centre", 2.0, [99] * 9))
    assert predict(known, "centre", 1.0) == [30, 0.3]
    assert predict(known, "middle", 1.0) == [30, 0.3]


def test_without_the_same_bedrooms_the_closest_number_counts():
    known = flats(("centre", 1.0, [10] * 9), ("edge", 3.0, [70, 80, 90]))
    assert predict(known, "centre", 6.0) == [80, 0.8]


def test_unknown_bedrooms_get_the_median_of_the_city():
    known = flats(("centre", 1.0, [10, 20]), ("edge", 3.0, [30]), ("edge", np.nan, [40, 50]))
    assert predict(known, "centre", np.nan) == [30, 0.3]


def test_the_saved_medians_give_the_same_baseline():
    """For every zone and size, also unknown, between two known sizes, and larger than any known flat."""
    known = flats(
        ("centre", 1.0, [10, 20, 30, 40, 90]),
        ("edge", 1.0, [50, 70]),
        ("edge", 4.0, [80, 95]),
        ("middle", 2.0, [60]),
        ("middle", np.nan, [15]),
    )
    asked = pd.DataFrame(
        [
            {"distance_zone": zone, "bedrooms": bedrooms}
            for zone in split.DISTANCE_ZONES
            for bedrooms in (np.nan, 0.0, 1.0, 2.0, 3.0, 4.0, 5.0, 6.0, 20.0)
        ]
    ).sample(frac=1, random_state=0)
    found = baseline.look_up_baseline(baseline.baseline_medians(known), asked)
    pd.testing.assert_frame_equal(found, baseline.predict_baseline(known, asked))


def tuning_flats():
    """Seven cells of 2 to 8 flats, with an index that is not 0, 1, 2."""
    rows = []
    for cell in range(7):
        group = flats((split.DISTANCE_ZONES[cell % 3], 1.0, [40 + 10 * cell] * (cell + 2)))
        rows.append(group.assign(cell=f"cell-{cell}"))
    table = pd.concat(rows, ignore_index=True)
    return table.set_index(table.index + 100)


def test_no_cell_is_in_two_folds():
    table = tuning_flats()
    folds = baseline.cell_folds(table)
    assert set(folds) == set(range(5))
    assert (folds.groupby(table["cell"]).nunique() == 1).all()


def test_the_row_order_changes_nothing():
    table = tuning_flats()
    mixed = table.sample(frac=1, random_state=0)
    pd.testing.assert_series_equal(baseline.cell_folds(mixed).sort_index(), baseline.cell_folds(table))
    pd.testing.assert_frame_equal(
        baseline.held_back_baseline(mixed).sort_index(), baseline.held_back_baseline(table)
    )


def test_a_flat_is_never_predicted_from_its_own_fold():
    table = tuning_flats()
    before = baseline.held_back_baseline(table)
    for _, fold in table.groupby(baseline.cell_folds(table)):
        changed = table.copy()
        changed.loc[fold.index, baseline.TARGETS] = 1e6
        after = baseline.held_back_baseline(changed)
        pd.testing.assert_frame_equal(after.loc[fold.index], before.loc[fold.index])
        assert not after.equals(before)


def test_known_errors():
    real = pd.DataFrame({"rate_usd": [100.0, 50.0], "nights_share": [0.5, 0.2]}, index=[7, 3])
    predicted = pd.DataFrame({"rate_usd": [80.0, 60.0], "nights_share": [0.4, 0.5]}, index=[7, 3])
    assert baseline.mean_errors(real, predicted, EUR_PER_USD) == {
        "rate_error_eur": 7.5,  # 20 and 10 dollars
        "rate_error_percent": 20.0,  # 20% and 20%
        "nights_error_points": 20.0,  # 10 and 30 points
    }


def test_the_score_uses_the_currency_file_and_keeps_other_scores(tmp_path, monkeypatch):
    table = tuning_flats()
    monkeypatch.setattr(baseline, "load_tuning", lambda root: table)
    (tmp_path / baseline.CURRENCY).parent.mkdir(parents=True)
    (tmp_path / baseline.CURRENCY).write_text(json.dumps({"eur_per_usd": EUR_PER_USD}), encoding="utf-8")
    baseline.save_scores(tmp_path, "other", {"flats": 1})

    scores = baseline.score_baseline(tmp_path)
    saved = (tmp_path / baseline.VALIDATION).read_text(encoding="utf-8")
    assert json.loads(saved) == {"other": {"flats": 1}, "baseline": scores}
    assert (scores["flats"], scores["cells"], scores["folds"]) == (len(table), 7, 5)
    predicted = baseline.held_back_baseline(table)
    in_dollars = (predicted["rate_usd"] - table["rate_usd"]).abs().mean()
    assert scores["rate_error_eur"] == pytest.approx(in_dollars * EUR_PER_USD, abs=0.005)

    baseline.score_baseline(tmp_path)
    assert (tmp_path / baseline.VALIDATION).read_text(encoding="utf-8") == saved
