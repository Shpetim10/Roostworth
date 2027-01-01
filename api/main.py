"""Prediction service. Loads saved models at start-up and never trains."""

import json
import random
from contextlib import asynccontextmanager
from functools import lru_cache
from pathlib import Path
from typing import Annotated

from fastapi import Depends, FastAPI, Query, Request
from fastapi.exceptions import RequestValidationError
from fastapi.responses import JSONResponse

from api import schemas
from api.explain import Explainer, load_explainer
from api.schemas import ApiError, Health
from ml.contract import QUIZ
from ml.predict import Predictor
from ml.rent import NoRentEstimate, RentEstimator
from ml.similar import NoListings, SimilarFlats

ROOT = Path(__file__).resolve().parents[1]
EXAMPLES = Path(__file__).parent / "examples"  # made up, for tests and for building screens


@lru_cache
def get_predictor() -> Predictor:
    """Load the saved models once, independently of the server's working directory."""
    return Predictor(ROOT)


@asynccontextmanager
async def load_models(_: FastAPI):
    """Load before the first request. If a file is not the one we trained, the service does not start."""
    get_predictor()
    yield


app = FastAPI(title="Roostworth API", version="0.1.0", lifespan=load_models)


def _error(status: int, code: str, message: str, field: str | None = None) -> JSONResponse:
    return JSONResponse(ApiError(code=code, message=message, field=field).model_dump(), status_code=status)


@app.exception_handler(RequestValidationError)
async def invalid_input(_: Request, error: RequestValidationError) -> JSONResponse:
    """Name the first field that breaks the contract. The value itself is not repeated."""
    first = error.errors()[0]
    # Of text that is not JSON, only the position of the mistake is known. That is no field.
    path = [] if first["type"] == "json_invalid" else first["loc"][1:]
    field = ".".join(str(part) for part in path)
    return _error(422, "invalid_input", first["msg"], field or None)


@app.exception_handler(Exception)
async def unexpected(_: Request, __: Exception) -> JSONResponse:
    """The details are in the log of the service. The app only needs to know that there is no answer."""
    return _error(500, "service_error", "The prediction service could not answer.")


@app.get("/health")
def health(predictor: Annotated[Predictor, Depends(get_predictor)]) -> Health:
    return Health(status="ok", model_version=predictor.version, data_date=predictor.data_date)


@app.post(
    "/predict",
    summary="Price, nights and income of one flat",
    operation_id="endpoint_predict_post",
    response_model=schemas.PredictAnswer,
    responses={422: {"model": ApiError}},
)
def predict(
    request: schemas.FlatAtPin, predictor: Annotated[Predictor, Depends(get_predictor)]
) -> schemas.PredictAnswer:
    """Predict from the saved models, with the reasons, the upgrades and what we know about the area."""
    with predictor.one_thread():
        return predictor.predict(request)


@app.post(
    "/season",
    summary="The twelve months of one flat",
    operation_id="endpoint_season_post",
    response_model=schemas.SeasonAnswer,
    responses={422: {"model": ApiError}},
)
def season(
    request: schemas.FlatAtPin, predictor: Annotated[Predictor, Depends(get_predictor)]
) -> schemas.SeasonAnswer:
    """Divide the yearly figures of /predict into months. Their likely incomes add up to the yearly one."""
    with predictor.one_thread():
        return predictor.season(request)


@app.post(
    "/segment",
    summary="The group a flat competes with",
    operation_id="endpoint_segment_post",
    response_model=schemas.SegmentAnswer,
    responses={422: {"model": ApiError}},
)
def segment(
    request: schemas.SegmentRequest, predictor: Annotated[Predictor, Depends(get_predictor)]
) -> schemas.SegmentAnswer:
    """Place the flat in the closest market group, with the price that /predict gave it."""
    with predictor.one_thread():
        return predictor.segment(request)


@app.post(
    "/predict-grid",
    summary="The same flat in every hexagon",
    operation_id="endpoint_predict_grid_post",
    response_model=schemas.GridAnswer,
    responses={422: {"model": ApiError}},
)
def predict_grid(
    request: schemas.GridRequest, predictor: Annotated[Predictor, Depends(get_predictor)]
) -> schemas.GridAnswer:
    """Predict the flat at the centre of every hexagon of the map, with the dots of our real flats."""
    with predictor.one_thread():
        return predictor.predict_grid(request)


@lru_cache
def get_rent_estimator() -> RentEstimator:
    """Load the reference snapshot once, independently of the server's working directory."""
    return RentEstimator(ROOT)


@app.post(
    "/rent-estimate",
    summary="Long-term rent of one flat",
    description=(
        "Reference estimate from published asking rents, not signed rental contracts or a trained model."
    ),
    operation_id="endpoint_rent_estimate_post",
    response_model=schemas.RentAnswer,
    responses={422: {"model": ApiError}},
)
def rent_estimate(
    request: schemas.RentRequest, estimator: Annotated[RentEstimator, Depends(get_rent_estimator)]
) -> schemas.RentAnswer | JSONResponse:
    """Estimate supported apartments, or explain why the reference formula cannot cover the type."""
    try:
        return estimator.estimate(request)
    except NoRentEstimate as error:
        return _error(422, "no_estimate", str(error), "type")


@lru_cache
def get_similar_flats() -> SimilarFlats:
    """Load the tuning half once. Without the listing data only /similar has no answer."""
    return SimilarFlats(ROOT)


@app.exception_handler(NoListings)
async def no_listings(_: Request, error: NoListings) -> JSONResponse:
    return _error(503, "not_built", str(error))


@app.post(
    "/similar",
    summary="The most similar real flats",
    operation_id="endpoint_similar_post",
    response_model=schemas.SimilarAnswer,
    responses={422: {"model": ApiError}, 503: {"model": ApiError}},
)
def similar(
    request: schemas.FlatAtPin,
    predictor: Annotated[Predictor, Depends(get_predictor)],
    flats: Annotated[SimilarFlats, Depends(get_similar_flats)],
) -> schemas.SimilarAnswer:
    """The 15 most similar flats of the half the models may learn from, with their real price and nights."""
    return flats.answer(request, predictor)


@lru_cache
def get_explainer() -> Explainer:
    """Read the key once. Without one, every summary is our own text."""
    return load_explainer()


@app.post(
    "/explain",
    summary="Finished numbers in plain words",
    operation_id="endpoint_explain_post",
    response_model=schemas.ExplainAnswer,
    responses={422: {"model": ApiError}},
)
async def explain(
    request: schemas.ExplainRequest,
    predictor: Annotated[Predictor, Depends(get_predictor)],
    explainer: Annotated[Explainer, Depends(get_explainer)],
) -> schemas.ExplainAnswer:
    """Three or four sentences by an AI service, or our standard text if none comes that passes our check."""
    text, source = await explainer.explain(request)
    return schemas.ExplainAnswer(
        example=False,
        model_version=predictor.version,
        data_date=predictor.data_date,
        text=text,
        source=source,
    )


@lru_cache
def get_quiz() -> list[schemas.QuizAnswer]:
    """Read the flats of the final test once. Before that test there are none."""
    if not (ROOT / QUIZ).exists():
        raise NoListings(
            f"{QUIZ} is missing. The final test writes it, and it is not in Git, because it holds real "
            "listings. After the test, get it from your teammate"
        )
    return [schemas.QuizAnswer(**flat) for flat in json.loads((ROOT / QUIZ).read_text(encoding="utf-8"))]


@app.get(
    "/quiz",
    summary="One real flat to guess",
    operation_id="endpoint_quiz_get",
    response_model=schemas.QuizAnswer,
    responses={422: {"model": ApiError}, 503: {"model": ApiError}},
)
def quiz(
    flats: Annotated[list[schemas.QuizAnswer], Depends(get_quiz)],
    number: Annotated[
        int | None, Query(ge=1, description="Which flat, from 1 to total. Left out: any of them")
    ] = None,
) -> schemas.QuizAnswer | JSONResponse:
    """A flat of the final test with its real price, our prediction and the simple rule."""
    if number is None:
        return random.choice(flats)
    if number > len(flats):
        return _error(422, "invalid_input", f"The quiz has {len(flats)} flats.", "number")
    return flats[number - 1]


def describe() -> dict:
    """The API description, plus ModelReport. The app reads that from a file, so no endpoint mentions it."""
    if app.openapi_schema is None:
        report = schemas.ModelReport.model_json_schema(
            mode="serialization", ref_template="#/components/schemas/{model}"
        )
        parts = FastAPI.openapi(app)["components"]["schemas"]
        parts.update(report.pop("$defs"), ModelReport=report)
    return app.openapi_schema


app.openapi = describe
