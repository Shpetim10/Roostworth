"""Prediction service. Loads saved models at start-up and never trains."""

from fastapi import FastAPI, Request
from fastapi.exceptions import RequestValidationError
from fastapi.responses import JSONResponse

from api import schemas
from api.schemas import ApiError, Health

app = FastAPI(title="Roostworth API", version="0.1.0")

# Path: what it does, what it is sent, what it answers.
POST_STUBS = {
    "/predict": ("Price, nights and income of one flat", schemas.FlatAtPin, schemas.PredictAnswer),
    "/predict-grid": ("The same flat in every hexagon", schemas.GridRequest, schemas.GridAnswer),
    "/season": ("The twelve months of one flat", schemas.FlatAtPin, schemas.SeasonAnswer),
    "/segment": ("The group a flat competes with", schemas.SegmentRequest, schemas.SegmentAnswer),
    "/similar": ("The most similar real flats", schemas.FlatAtPin, schemas.SimilarAnswer),
    "/rent-estimate": ("Long-term rent of one flat", schemas.RentRequest, schemas.RentAnswer),
    "/explain": ("Finished numbers in plain words", schemas.ExplainRequest, schemas.ExplainAnswer),
}


def _error(status: int, code: str, message: str, field: str | None = None) -> JSONResponse:
    return JSONResponse(ApiError(code=code, message=message, field=field).model_dump(), status_code=status)


@app.exception_handler(RequestValidationError)
async def invalid_input(_: Request, error: RequestValidationError) -> JSONResponse:
    """Name the first field that breaks the contract. The value itself is not repeated."""
    first = error.errors()[0]
    field = ".".join(str(part) for part in first["loc"][1:])
    return _error(422, "invalid_input", first["msg"], field or None)


@app.get("/health")
def health() -> Health:
    return Health(status="ok", model_version=None, data_date=None)


def _not_built(path: str, sent: type | None = None):
    if sent is None:

        async def endpoint() -> JSONResponse:
            return _error(501, "not_built", f"{path} is not built yet.")
    else:

        async def endpoint(_: sent) -> JSONResponse:
            return _error(501, "not_built", f"{path} is not built yet.")

    return endpoint


for _path, (_summary, _sent, _answer) in POST_STUBS.items():
    app.add_api_route(
        _path,
        _not_built(_path, _sent),
        methods=["POST"],
        summary=_summary,
        response_model=_answer,
        responses={422: {"model": ApiError}, 501: {"model": ApiError}},
    )
app.add_api_route(
    "/quiz",
    _not_built("/quiz"),
    methods=["GET"],
    summary="One real flat to guess",
    response_model=schemas.QuizAnswer,
    responses={501: {"model": ApiError}},
)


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
