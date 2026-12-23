from pydantic import BaseModel


class Health(BaseModel):
    status: str
    model_version: str | None
    data_date: str | None


class ApiError(BaseModel):
    code: str
    message: str
    field: str | None
