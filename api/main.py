"""Prediction service. Loads saved models at start-up and never trains."""

from fastapi import FastAPI, Request
from fastapi.responses import JSONResponse

from api.schemas import ApiError, Health

app = FastAPI(title="Roostworth API", version="0.1.0")

STUBS = {
    "/predict": 4,
    "/predict-grid": 4,
    "/season": 6,
    "/segment": 6,
    "/similar": 4,
    "/rent-estimate": 8,
    "/explain": 7,
}


@app.get("/health")
def health() -> Health:
    return Health(status="ok", model_version=None, data_date=None)


def _not_built(path: str, phase: int):
    async def endpoint(_: Request) -> JSONResponse:
        error = ApiError(code="not_built", message=f"{path} arrives in phase {phase}.", field=None)
        return JSONResponse(error.model_dump(), status_code=501)

    return endpoint


for _path, _phase in STUBS.items():
    app.add_api_route(
        _path, _not_built(_path, _phase), methods=["POST"], responses={501: {"model": ApiError}}
    )
app.add_api_route("/quiz", _not_built("/quiz", 7), methods=["GET"], responses={501: {"model": ApiError}})
