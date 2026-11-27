from pydantic import BaseModel, Field


class StreamEvent(BaseModel):
    event_id: str
    seq: int
    case_id: str
    event_type: str
    payload: dict[str, object] = Field(default_factory=dict)
