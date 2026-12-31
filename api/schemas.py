"""The contract between the models and the app. docs/contract.md explains it in plain words.

Money is in euros. Shares run from 0 to 1. Every field is always sent, and null means "not known" or "does not
apply". Numbers are not rounded, the app does that. A field that is not listed here is refused.
"""

from datetime import date
from typing import Annotated, Literal, Self

from pydantic import AfterValidator, BaseModel, ConfigDict, Field, model_validator

Amenity = Literal[
    "wifi",
    "air_conditioning",
    "heating",
    "tv",
    "kitchen",
    "washer",
    "dryer",
    "dishwasher",
    "microwave",
    "oven",
    "coffee_maker",
    "hair_dryer",
    "iron",
    "dedicated_workspace",
    "elevator",
    "private_entrance",
    "patio_or_balcony",
    "backyard",
    "bbq_grill",
    "pool",
    "gym",
    "bathtub",
    "indoor_fireplace",
    "free_parking_on_premises",
    "paid_parking_on_premises",
    "free_street_parking",
    "crib",
    "high_chair",
    "pets_allowed",
    "long_term_stays_allowed",
]
DistanceZone = Literal["centre", "middle", "edge"]
RentType = Literal["studio", "1+1", "2+1", "3+1", "4+1 or larger"]
RentFeature = Literal[
    "unfurnished",
    "newly_renovated",
    "needs_work",
    "extra_bathroom",
    "one_bathroom_fewer",
    "under_5_years_old",
    "built_before_1990s",
    "no_elevator_floor_3_4",
    "no_elevator_floor_5_up",
    "own_parking",
    "no_air_conditioning",
    "large_terrace",
    "good_view",
    "sunny_most_of_day",
    "hardly_any_sun",
]
# Features that cannot both be true of one flat.
OPPOSITES = [
    {"newly_renovated", "needs_work"},
    {"extra_bathroom", "one_bathroom_fewer"},
    {"under_5_years_old", "built_before_1990s"},
    {"no_elevator_floor_3_4", "no_elevator_floor_5_up"},
    {"sunny_most_of_day", "hardly_any_sun"},
]
Cluster = Literal["A", "B", "C", "D", "E"]
Version = Literal["baseline", "tirana_only", "other_cities", "other_cities_tuned"]

DAYS = 365
POSITION_DECIMALS = 3


def _no_repeats(values: list) -> list:
    if len(set(values)) < len(values):
        raise ValueError("the same entry is listed twice")
    return values


def _rounded(value: float) -> float:
    if value != round(value, POSITION_DECIMALS):
        raise ValueError(f"a position of a real flat has at most {POSITION_DECIMALS} decimals")
    return value


Euros = Annotated[float, Field(ge=0)]
Share = Annotated[float, Field(ge=0, le=1)]
Count = Annotated[int, Field(ge=0)]
Cell = Annotated[str, Field(pattern="^88[0-9a-f]{13}$")]
# The area of the drawn map. Beyond it we have no places to count, so a prediction would be wrong.
Latitude = Annotated[float, Field(ge=41.290, le=41.354)]
Longitude = Annotated[float, Field(ge=19.773, le=19.861)]


class Schema(BaseModel):
    model_config = ConfigDict(extra="forbid", allow_inf_nan=False)


# Shared parts


class Flat(Schema):
    """What an owner knows about a flat."""

    bedrooms: int = Field(ge=0, le=6, description="Bedrooms. 0 is a studio")
    guests: int = Field(ge=1, le=16, description="Most guests allowed")
    beds: int = Field(ge=1, le=16, description="Beds")
    baths: float = Field(ge=0.5, le=6, multiple_of=0.5, description="Bathrooms, in steps of 0.5")
    amenities: Annotated[list[Amenity], AfterValidator(_no_repeats)] = Field(
        description="What the flat has. Anything not listed counts as missing"
    )
    min_nights: int | None = Field(ge=1, le=30, description="Shortest stay allowed, in nights")
    professional_management: bool | None = Field(
        description="Run by a professional manager. The form does not ask, so the app sends null"
    )
    cleaning_fee: float | None = Field(ge=0, le=200, description="Cleaning fee per stay, in euros")


class Pin(Schema):
    """A position on the drawn map of Tirana."""

    lat: Latitude = Field(description="Latitude in degrees")
    lng: Longitude = Field(description="Longitude in degrees")


class RoundedPin(Schema):
    """The position of a real flat, rounded to about 100 m, so that it does not point at one door."""

    lat: Annotated[Latitude, AfterValidator(_rounded)] = Field(description="Latitude, 3 decimals")
    lng: Annotated[Longitude, AfterValidator(_rounded)] = Field(description="Longitude, 3 decimals")


class _InOrder(Schema):
    @model_validator(mode="after")
    def in_order(self) -> Self:
        if not self.low <= self.likely <= self.high:
            raise ValueError("low, likely and high must be in order")
        return self


class Range(_InOrder):
    """An amount in euros. If a model predicts it, about 8 of 10 real values should fall inside."""

    low: Euros = Field(description="Low end")
    likely: Euros = Field(description="Most likely value")
    high: Euros = Field(description="High end")


class ShareRange(_InOrder):
    """A predicted share of nights. About 8 of 10 real values should fall inside."""

    low: Share = Field(description="Low end, 0 to 1")
    likely: Share = Field(description="Most likely value, 0 to 1")
    high: Share = Field(description="High end, 0 to 1")


class ProfitRange(_InOrder):
    """A yearly profit in euros. It can be a loss, so below zero."""

    low: float = Field(description="Low end")
    likely: float = Field(description="Most likely value")
    high: float = Field(description="High end")


class Answer(Schema):
    """What every answer carries."""

    example: bool = Field(description="True while the numbers are made up")
    model_version: str = Field(min_length=1, description="Version of the saved models")
    data_date: date = Field(description="Last day covered by the data")


class FlatAtPin(Schema):
    """A flat and where it stands."""

    flat: Flat = Field(description="The flat")
    pin: Pin = Field(description="Where it stands")


class AreaFacts(Schema):
    """What we know about one hexagon."""

    cell: Cell = Field(description="H3 cell at resolution 8")
    distance_zone: DistanceZone = Field(
        description="Centre: under 1 km from Skanderbeg Square. Middle: up to 1.5 km. Edge: beyond"
    )
    zone_rent_level: float = Field(
        gt=0, description="Rent of the nearest rent zone divided by the middle of all zones. 1 is ordinary"
    )
    evidence: Count = Field(description="Real flats within 1 km")
    uncertain: bool = Field(description="True if few real flats are near")
    typical_error: float = Field(
        ge=0, description="Average price error in this distance zone, as a share of the real price"
    )
    typical_error_city: float = Field(
        ge=0, description="The same average over all zones, to tell whether this zone is worse than usual"
    )


class LearnedFrom(Schema):
    """How many real flats the models learned from."""

    tirana_flats: Count = Field(description="Tirana flats the models learned from. The test half is left out")
    other_city_flats: Count = Field(description="Flats in other cities")
    other_cities: Count = Field(description="Other cities")


class UsualSummer(Schema):
    """When the booked nights of our Tirana flats fall. The same for every flat and hexagon, because flats do
    not keep a rhythm of their own and the distance zones do not clearly differ."""

    share: Share = Field(description="Share of all booked nights that fall in June to August")
    low: Share = Field(description="Low end of its 95% interval, from drawing whole hexagons again")
    high: Share = Field(description="High end of its 95% interval")
    even_year: Share = Field(description="What the share would be if every day of the year were alike")

    @model_validator(mode="after")
    def in_order(self) -> Self:
        if not self.low <= self.share <= self.high:
            raise ValueError("low, share and high must be in order")
        return self


# POST /predict


class Reason(Schema):
    """One step from the typical Tirana price to the price of this flat."""

    label: str = Field(min_length=1, description="What the step is about, such as location")
    euros: float = Field(description="Euros per night it adds, or takes away if below zero")


class Upgrade(Schema):
    """Something the flat lacks. A difference between similar flats, not proof that buying it pays."""

    amenity: Amenity = Field(description="The missing amenity")
    rate_gain: float = Field(description="Change in price per night, in euros. Can be below zero")
    income_gain: float = Field(description="Change in yearly income, in euros. Can be below zero")


class Earnings(Schema):
    """Price, nights and income of one flat in one place."""

    rate: Range = Field(description="Price per booked night in euros, without cleaning fee")
    nights: ShareRange = Field(description="Share of all nights of the year that are booked")
    income: Range = Field(description="Income per year in euros, before costs and tax")

    @model_validator(mode="after")
    def income_fits(self) -> Self:
        if abs(self.income.likely - self.rate.likely * self.nights.likely * DAYS) > 1:
            raise ValueError("income.likely must be rate.likely x nights.likely x 365")
        return self


class PredictAnswer(Answer, Earnings):
    """The prediction for one flat."""

    baseline_rate: Euros = Field(
        description="Price per night of the simple rule: the middle price of flats with as many bedrooms in "
        "the same distance zone"
    )
    base_rate: Euros = Field(description="Price per night of a typical Tirana flat, where the reasons start")
    reasons: list[Reason] = Field(
        max_length=9, description="Steps that lead from base_rate to rate.likely, eight and everything else"
    )
    upgrades: list[Upgrade] = Field(description="One entry per amenity the flat lacks")
    area: AreaFacts = Field(description="The hexagon around the pin")

    @model_validator(mode="after")
    def reasons_add_up(self) -> Self:
        total = self.base_rate + sum(reason.euros for reason in self.reasons)
        if round(abs(total - self.rate.likely), 6) > 0.01:
            raise ValueError("base_rate and the reasons must add up to rate.likely")
        return self


# POST /predict-grid


class GridRequest(Schema):
    """One flat, to be placed in every hexagon."""

    flat: Flat = Field(description="The flat")


class GridCell(AreaFacts, Earnings):
    """The described flat, if it stood in this hexagon."""

    typical_rent: Euros | None = Field(
        description="Long-term rent in euros per month. Null if there is no estimate"
    )


class GridAnswer(Answer):
    """The map."""

    cells: list[GridCell] = Field(description="Every hexagon with its centre on the drawn map")
    flats: list[RoundedPin] = Field(description="All our real Tirana flats, for the dots")
    learned_from: LearnedFrom = Field(
        description="Counts for the line under the map, next to the number of dots"
    )
    usual_summer: UsualSummer = Field(description="The usual rhythm, for the panel of a hexagon")


# POST /season


class Month(Schema):
    """One calendar month."""

    month: int = Field(ge=1, le=12, description="1 is January")
    nights: ShareRange = Field(description="Share of the nights of this month that are booked")
    rate: Range = Field(description="Price per booked night in euros")
    income: Range = Field(description="Income of the month in euros")


class SeasonAnswer(Answer):
    """The year of one flat. The likely incomes of the months add up to income.likely of /predict."""

    months: list[Month] = Field(min_length=12, max_length=12, description="January to December")
    winter_income: Range = Field(description="Income of December, January and February, in euros")
    summer_income: Range = Field(description="Income of June, July and August, in euros")
    usual_summer: UsualSummer = Field(description="The usual rhythm, for the text at the chart")

    @model_validator(mode="after")
    def january_to_december(self) -> Self:
        if [entry.month for entry in self.months] != list(range(1, 13)):
            raise ValueError("months must run from 1 to 12")
        return self


# POST /segment


class SegmentRequest(FlatAtPin):
    """A flat with the price that /predict gave it."""

    rate: float = Field(gt=0, description="rate.likely from /predict, in euros")


class SegmentAnswer(Answer):
    """The group of flats this flat competes with."""

    name: str = Field(min_length=1, description="Name of the group")
    size: Count = Field(description="Flats in the group, in Tirana and similar cities")
    typical_rate: Euros = Field(description="Middle price per night of its Tirana flats, in euros")
    typical_stay: float | None = Field(
        ge=1,
        description="Middle length of a stay in nights, in all its cities. Null if none is known",
    )
    description: str = Field(min_length=1, description="What sets the group apart, in one sentence")


# POST /similar


class SimilarFlat(Schema):
    """A real flat with its real price and nights."""

    position: RoundedPin = Field(description="Rounded position")
    bedrooms: Count | None = Field(description="Bedrooms. 0 is a studio. Null if the source has none")
    guests: Count | None = Field(description="Most guests allowed. Null if the source has none")
    rate: Euros = Field(description="Real price per booked night, in euros")
    nights: Share = Field(description="Real share of nights booked")
    distance: float = Field(ge=0, description="Kilometres from the pin, in a straight line")


class SimilarAnswer(Answer):
    """The most similar real flats, only from the half the models may learn from."""

    flats: list[SimilarFlat] = Field(min_length=15, max_length=15, description="Most similar first")


# GET /quiz


class QuizAnswer(Answer):
    """One real flat of the test half, to guess its price."""

    number: int = Field(ge=1, description="Number of this flat in the quiz, so that none comes up twice")
    total: int = Field(ge=1, description="Flats in the quiz")
    flat: Flat = Field(description="The flat")
    pin: RoundedPin = Field(description="Rounded position")
    real_rate: Euros = Field(description="Real price per booked night, in euros")
    predicted_rate: Range = Field(description="Price per night the model predicts, in euros")
    baseline_rate: Euros = Field(description="Price per night of the simple rule, in euros")


# POST /rent-estimate


class RentRequest(Schema):
    """A flat to rent out for the long term."""

    type: RentType = Field(description="2+1 is two bedrooms and a living room. The largest has no estimate")
    m2: float | None = Field(ge=10, le=500, description="Size in square metres")
    pin: Pin = Field(description="Where it stands")
    features: Annotated[list[RentFeature], AfterValidator(_no_repeats)] = Field(
        description="What makes the rent higher or lower"
    )

    @model_validator(mode="after")
    def no_opposites(self) -> Self:
        for pair in OPPOSITES:
            if pair <= set(self.features):
                raise ValueError(f"{' and '.join(sorted(pair))} cannot both be true")
        return self


class RentStep(Schema):
    """One line of the calculation."""

    label: str = Field(min_length=1, description="What the step is about")
    factor: float = Field(gt=0, description="What the rent is multiplied by. 1 in the first step")
    rent: Euros = Field(description="Rent after this step, in euros per month")


class RentCluster(Schema):
    """The same flat in another part of Tirana."""

    cluster: Cluster = Field(description="Group of rent zones, A is the dearest")
    zones: list[str] = Field(min_length=1, description="Names of its zones")
    rent: Range = Field(description="Rent in euros per month")


class RentAnswer(Answer):
    """A long-term rent from a formula on published asking rents. No model learned it."""

    rent: Range = Field(description="Rent in euros per month")
    cluster: Cluster = Field(description="Group of rent zones the pin belongs to, A is the dearest")
    steps: list[RentStep] = Field(
        min_length=1, description="From the starting rent of the cluster to rent.likely"
    )
    other_clusters: list[RentCluster] = Field(max_length=4, description="The same flat elsewhere")


# POST /explain


class ExplainRequest(Schema):
    """Finished numbers only. No pin, address, name, free text, purchase price or costs."""

    language: Literal["en", "sq"] = Field(description="English or Albanian")
    bedrooms: int = Field(ge=0, le=6, description="Bedrooms. 0 is a studio")
    distance_zone: DistanceZone = Field(description="Where the flat stands")
    uncertain: bool = Field(description="True if few real flats are near")
    rate: Range = Field(description="Price per night in euros")
    nights: ShareRange = Field(description="Share of nights booked")
    income: Range = Field(description="Airbnb income per year in euros")
    summer_income: Euros | None = Field(description="Likely income of June to August, in euros")
    winter_income: Euros | None = Field(description="Likely income of December to February, in euros")
    airbnb_profit: ProfitRange = Field(description="Airbnb profit per year in euros")
    monthly_rent: Euros | None = Field(description="Long-term rent per month in euros. Null without a rent")
    rent_profit: float | None = Field(description="Profit per year with a tenant, in euros")
    profit_difference: float | None = Field(
        description="airbnb_profit.likely minus rent_profit, in euros per year"
    )
    winner: Literal["airbnb", "tenant", "about_equal"] | None = Field(
        description="The better option, decided by the app"
    )
    break_even_nights: float | None = Field(
        ge=0, description="Share of nights from which Airbnb wins. Above 1 means never"
    )
    airbnb_payback_years: float | None = Field(
        gt=0, description="Years until Airbnb has paid the flat. Null without a purchase price or a profit"
    )
    rent_payback_years: float | None = Field(gt=0, description="The same with a tenant")


class ExplainAnswer(Answer):
    """The finished numbers in three or four sentences."""

    text: str = Field(min_length=1, description="The summary")
    source: Literal["llm", "template"] = Field(description="Written by AI, or our standard text")


# models/model_report.json


class Estimate(Schema):
    """A test result with its 95% interval, from drawing whole hexagons again."""

    value: float = Field(description="The result")
    low: float = Field(description="Low end of the 95% interval")
    high: float = Field(description="High end of the 95% interval")

    @model_validator(mode="after")
    def in_order(self) -> Self:
        if self.low > self.high:
            raise ValueError("low must not be above high")
        return self


class Measures(Schema):
    """Average errors, up or down, with every flat counting the same. For a gain: how much smaller."""

    rate_eur: Estimate = Field(description="Price per night, in euros")
    rate_share: Estimate = Field(description="Price per night, as a share of the real price")
    nights: Estimate = Field(description="Nights booked, as a share of the year. 0.2 is 20 points")
    income_eur: Estimate = Field(description="Income per year, in euros")


class VersionResult(Schema):
    """One of the four versions on the same test flats."""

    version: Version = Field(description="Which version")
    errors: Measures = Field(description="Its errors")


class Coverage(Schema):
    """Share of real values inside the predicted range. The aim is 0.8."""

    rate: Estimate = Field(description="Price per night")
    nights: Estimate = Field(description="Nights booked")
    income: Estimate = Field(description="Income per year")


class ZoneResult(Schema):
    """Errors of the shipped version in one distance zone."""

    distance_zone: DistanceZone = Field(description="Which zone")
    flats: Count = Field(description="Test flats in it")
    errors: Measures = Field(description="Its errors")


class WorstFlat(Schema):
    """One flat the shipped version got badly wrong, in percent of its real price. No id and no position."""

    bedrooms: Count | None = Field(description="Bedrooms. 0 is a studio. Null if the source has none")
    guests: Count | None = Field(description="Most guests allowed. Null if the source has none")
    distance_zone: DistanceZone = Field(description="Where it stands")
    real_rate: Euros = Field(description="Real price per night, in euros")
    predicted_rate: Range = Field(description="Predicted price per night, in euros")
    baseline_rate: Euros = Field(description="Price per night of the simple rule, in euros")


class PlainErrors(Schema):
    """Average errors without intervals."""

    rate_eur: Euros = Field(description="Price per night, in euros")
    rate_share: float = Field(ge=0, description="Price per night, as a share of the real price")
    nights: Share = Field(description="Nights booked, as a share of the year")


class SuspiciousCalendars(Schema):
    """Does the score change without flats whose booked nights may be blocked ones? On the tuning half."""

    flats: Count = Field(description="Flats scored")
    flagged: Count = Field(description="Of these, flats with a suspicious calendar")
    all_flats: PlainErrors = Field(description="Errors with every flat")
    without_flagged: PlainErrors = Field(description="Errors without the flagged flats")


class ModelReport(Answer):
    """The result of the final test, read by the Accuracy page from models/model_report.json."""

    shipped: Version = Field(description="The version the app uses, chosen before the test")
    versions: list[VersionResult] = Field(min_length=4, max_length=4, description="Each version once")
    gain_over_baseline: Measures = Field(description="Errors of the baseline minus the shipped version")
    gain_over_tirana_only: Measures = Field(description="Errors of Tirana only minus the shipped version")
    coverage: Coverage = Field(description="How often the ranges of the shipped version hold")
    zones: list[ZoneResult] = Field(min_length=3, max_length=3, description="Each distance zone once")
    worst_flats: list[WorstFlat] = Field(
        min_length=10,
        max_length=10,
        description="Largest price errors in percent first, in the same order as docs/failures.md",
    )
    suspicious_calendars: SuspiciousCalendars = Field(description="Result with and without flagged flats")
    learned_from: LearnedFrom = Field(description="Flats and cities the shipped models learned from")
    test_flats: Count = Field(description="Tirana flats in the final test")
    limits: list[str] = Field(min_length=1, description="What the numbers cannot tell, one sentence each")

    @model_validator(mode="after")
    def each_once(self) -> Self:
        _no_repeats([result.version for result in self.versions])
        _no_repeats([result.distance_zone for result in self.zones])
        return self


# GET /health and errors


class Health(Schema):
    """Is the service running, and with which models?"""

    status: str = Field(description="ok while the service runs")
    model_version: str | None = Field(description="Version of the saved models. Null before they are loaded")
    data_date: date | None = Field(description="Last day covered by the data. Null before they are loaded")


class ApiError(Schema):
    """What every endpoint sends when it has no answer."""

    code: str = Field(
        description="For the app to act on: invalid_input, no_estimate, not_built, service_error, or "
        "service_unavailable from the app itself while the service does not run"
    )
    message: str = Field(description="What went wrong, in one sentence")
    field: str | None = Field(description="The field that caused it, such as flat.guests")
