from pydantic import BaseModel, Field


class WebhookClientRegisterRequest(BaseModel):
    name: str = Field(..., min_length=2, max_length=100)
    source: str = Field(..., min_length=2, max_length=100)
