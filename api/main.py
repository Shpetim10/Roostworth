"""Prediction service. Loads saved models at start-up and never trains."""

from fastapi import FastAPI, Request
from fastapi.responses import JSONResponse

from api.schemas import ApiError, Health

app = FastAPI(title="Roostworth API", version="0.1.0")

POST_STUBS = [
    "/predict",
    "/predict-grid",
    "/season",
    "/segment",
    "/similar",
    "/rent-estimate",
    "/explain",
]


@app.get("/health")
def health() -> Health:
    return Health(status="ok", model_version=None, data_date=None)


def _not_built(path: str):
    async def endpoint(_: Request) -> JSONResponse:
        error = ApiError(code="not_built", message=f"{path} is not built yet.", field=None)
        return JSONResponse(error.model_dump(), status_code=501)

    return endpoint


for _path in POST_STUBS:
    app.add_api_route(_path, _not_built(_path), methods=["POST"], responses={501: {"model": ApiError}})
app.add_api_route("/quiz", _not_built("/quiz"), methods=["GET"], responses={501: {"model": ApiError}})
