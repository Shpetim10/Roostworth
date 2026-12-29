"""Explain a predicted rate as euro steps from a typical Tirana flat to this flat.

The prediction adds two parts on the log scale: step 1 from the other cities and the Tirana correction. Both
are divided into one contribution per input, with SHAP for a tree model and exactly for Ridge. A contribution
says how far the input moves the rate away from the average of the tuning flats, so the base is the
prediction of a typical Tirana flat. The correction also has a slope on step 1 itself, which makes every
contribution of step 1 a little larger or smaller. The euro difference between base and rate is then shared
in proportion. All location inputs form one step.

The steps describe what the model does with the inputs. They do not prove that an input causes the price.

Upgrades answer another question: what would the same flat earn with one amenity more? The prediction is made
again for each amenity the flat lacks. The gains are differences between similar flats, not proof that buying
the item causes them.

Input: the step 1 model, the fitted correction with its option, the averages over the tuning half and one
flat. For upgrades also the nights model.
Output: a base and steps in euros that add up to the predicted rate, and the gain of each upgrade in euros.
"""

import json
from collections.abc import Callable
from pathlib import Path
from typing import NamedTuple

import numpy as np
import pandas as pd
import shap
from sklearn.linear_model import Ridge
from sklearn.pipeline import Pipeline

from ml.contract import CURRENCY
from ml.europe import BEST_PARAMS, train_price
from ml.features import AMENITY_COLUMNS, DISTANCES
from ml.income import likely_income
from ml.split import load_tuning
from ml.tirana import STEP_1, add_step_1, fit_rate, predict_rate
from ml.zones import nearest_zone, read_zones

LARGEST = 8
LOCATION = "location"
EVERYTHING_ELSE = "everything else"
NOT_GIVEN = " (not given)"
LABELS = {
    **{column: name.lower() for column, name in AMENITY_COLUMNS.items()},
    "min_nights": "shortest stay",
    "cleaning_fee_usd": "cleaning fee",
    "professional_management": "professional manager",
}


def label_of(name: str) -> str:
    """What the step of an input is called. Distance, nearby places and rent level are all location."""
    if name in [*DISTANCES, "zone_rent_level"] or name.startswith("places_"):
        return LOCATION
    return LABELS.get(name, name)


def input_order(pipeline: Pipeline) -> list[str]:
    """The inputs in the order in which the model gets them. The pipeline puts the long-tailed ones first."""
    parts = pipeline["columns"].transformers_
    return [name for part, _, columns in parts if part != "remainder" for name in columns]


class Averages(NamedTuple):
    """Where the reasons start, over the flats the correction learned from. No single flat is in it."""

    step_1: pd.Series  # the average part of each input in step 1
    correction: pd.Series  # the same in the correction
    rate: float  # the rate of a typical flat in dollars


def parts_of(pipeline: Pipeline, flats: pd.DataFrame) -> pd.DataFrame:
    """What each input adds to the prediction of each flat, up to a constant. One column per input."""
    model, prepared = pipeline[-1], pipeline[:-1].transform(flats)
    if isinstance(model, Ridge):
        parts = model.coef_ * prepared
    else:
        # The other way, "interventional", rounds the splits of the trees to 32 bits. Many Tirana flats have a
        # cleaning fee exactly on a split, so they took the wrong branch and the steps did not add up.
        parts = shap.TreeExplainer(model, feature_perturbation="tree_path_dependent").shap_values(prepared)
    return pd.DataFrame(parts, index=flats.index, columns=input_order(pipeline))


def averages_of(step_1: Pipeline, correction: Pipeline, option: dict, known: pd.DataFrame) -> Averages:
    """The averages over the flats the correction learned from. They need the column of step 1."""
    rate = float(np.exp(np.log(predict_rate(correction, known, option)).mean()))
    return Averages(parts_of(step_1, known).mean(), parts_of(correction, known).mean(), rate)


def rate_contributions(
    step_1: Pipeline, correction: Pipeline, option: dict, averages: Averages, flats: pd.DataFrame
) -> pd.DataFrame:
    """How far each input moves the logarithm of the rate of each flat away from the average, step 1 and the
    correction added up. One column per input. The columns add up to the whole difference. The flats need the
    column of step 1."""
    first = parts_of(step_1, flats) - averages.step_1
    second = parts_of(correction, flats) - averages.correction
    column = STEP_1[option["step_1"]]
    place = input_order(correction).index(column)
    slope = correction["model"].coef_[place] / correction["scale"].scale_[place]
    return (first * (1 + slope)).add(second.drop(columns=column), fill_value=0)


def euro_steps(base: float, parts: pd.Series) -> list[dict]:
    """The largest steps and everything else, from contributions on the log scale with their labels.

    One unit on the log scale is worth (rate - base) / log(rate / base) euros. That lies between base and
    rate, also if large contributions cancel. If they cancel completely it is the base.
    """
    total = parts.sum()
    euros = parts.groupby(level=0).sum() * base * (np.expm1(total) / total if total else 1.0)
    euros = euros.sort_values(key=lambda step: -step.abs(), kind="stable")
    steps = {**euros.iloc[:LARGEST], EVERYTHING_ELSE: euros.iloc[LARGEST:].sum()}
    return [{"label": label, "euros": float(step)} for label, step in steps.items()]


def explain_rate(
    step_1: Pipeline,
    correction: Pipeline,
    option: dict,
    averages: Averages,
    flat: pd.DataFrame,
    eur_per_usd: float,
) -> tuple[float, list[dict]]:
    """The rate of a typical Tirana flat in euros, and the steps from there to the rate of this flat. The flat
    is a table with one row.

    An input the user left empty is filled in by the pipeline, which can move the rate. Its label says so.
    """
    flat = add_step_1(flat, {option["step_1"]: step_1})
    base = averages.rate * eur_per_usd
    parts = rate_contributions(step_1, correction, option, averages, flat).iloc[0]
    empty = flat.iloc[0][parts.index].isna()
    labels = [label_of(name) + NOT_GIVEN * bool(empty[name]) for name in parts.index]
    return base, euro_steps(base, parts.set_axis(labels))


def upgrades(
    step_1: Pipeline,
    correction: Pipeline,
    option: dict,
    predict_nights: Callable[[pd.DataFrame], pd.Series],
    flat: pd.DataFrame,
    eur_per_usd: float,
) -> list[dict]:
    """The change in rate and in yearly income, in euros, for each amenity the flat lacks. Each one is
    switched on alone, so the gains of two amenities do not simply add up. They can be below zero.

    These are differences between similar flats, not proof that buying the item causes the gain. Flats with a
    dishwasher may also be better in ways the data does not show.

    The flat is a table with one row. The nights are predicted again too, from flats that have the column of
    step 1, because a nights model can use the amenities and the predicted price.
    """
    lacking = [name for name in AMENITY_COLUMNS if flat[name].iloc[0] == 0]
    # Row 0 is the flat as it is, row 1 has the first missing amenity, and so on.
    flats = pd.concat([flat] * (len(lacking) + 1), ignore_index=True)
    for row, name in enumerate(lacking, start=1):
        flats.loc[row, name] = 1.0
    flats = add_step_1(flats, {option["step_1"]: step_1})
    rate = predict_rate(correction, flats, option) * eur_per_usd
    income = likely_income(rate, predict_nights(flats))
    return [
        {
            "amenity": name.removeprefix("amenity_"),
            "rate_gain": float(rate[row] - rate[0]),
            "income_gain": float(income[row] - income[0]),
        }
        for row, name in enumerate(lacking, start=1)
    ]


def in_words(flat: pd.Series, base: float, steps: list[dict]) -> str:
    """The steps as plain sentences. The cleaning fee is in dollars, as in the inputs of the model."""
    columns = {label: column for column, label in LABELS.items()}
    lines = [f"A typical Tirana flat costs {base:.2f} euros per night."]
    for step in steps:
        label, euros = step["label"], step["euros"]
        column = columns.get(label, label)
        if column in AMENITY_COLUMNS:
            about = f"{'With' if flat[column] else 'Without'} {label}"
        elif column in flat:
            unit = " dollars" if column == "cleaning_fee_usd" else ""
            about = f"{label.capitalize()} {flat[column]:g}{unit}"
        else:
            about = label.capitalize()
        lines.append(f"{about}: {'adds' if euros >= 0 else 'takes away'} {abs(euros):.2f} euros.")
    lines.append(f"Together: {base + sum(step['euros'] for step in steps):.2f} euros per night.")
    return "\n  ".join(lines)


def show_reasons(root: Path = Path(".")) -> None:
    """Three very different tuning flats: the lowest and the highest predicted rate, and the farthest out."""
    settings = json.loads((root / BEST_PARAMS).read_text(encoding="utf-8"))
    option = settings["price_tirana"]["other_cities_tuned"]
    eur_per_usd = json.loads((root / CURRENCY).read_text(encoding="utf-8"))["eur_per_usd"]
    models = train_price(root)
    known = add_step_1(load_tuning(root), models)
    correction = fit_rate(known, option)
    averages = averages_of(models[option["step_1"]], correction, option, known)
    rate = predict_rate(correction, known, option)
    chosen = {
        "Lowest predicted rate": rate.idxmin(),
        "Farthest from the centre": known["distance_km"].idxmax(),
        "Highest predicted rate": rate.idxmax(),
    }
    for name, number in chosen.items():
        flat = known.loc[[number]]
        base, steps = explain_rate(models[option["step_1"]], correction, option, averages, flat, eur_per_usd)
        row = flat.iloc[0]
        zone = nearest_zone(flat["lat"], flat["lng"], read_zones(root))["zone"].iloc[0]
        print(
            f"\n{name}. Bedrooms: {row['bedrooms']:g}, guests: {row['guests']:g}, "
            f"{row['distance_km']:.1f} km from Skanderbeg Square, nearest rent zone: {zone}"
        )
        print("  " + in_words(row, base, steps))


if __name__ == "__main__":
    show_reasons()
