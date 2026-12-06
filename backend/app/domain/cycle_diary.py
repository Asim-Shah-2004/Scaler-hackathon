from typing import Literal

from pydantic import BaseModel, Field, field_validator


class CycleDay(BaseModel):
    symptoms: list[str] = Field(default_factory=list, max_length=16)
    mood: Literal["calm", "low", "anxious", "irritable", "happy"] | None = None
    energy: int | None = Field(None, ge=1, le=5)
    sleep_hours: float | None = Field(None, ge=0, le=24)
    pain: int | None = Field(None, ge=0, le=10)
    flow: Literal["none", "spotting", "light", "medium", "heavy"] | None = None
    temperature_c: float | None = Field(None, ge=30, le=45)
    weight_kg: float | None = Field(None, gt=0, le=500)
    water_ml: int | None = Field(None, ge=0, le=30000)
    activity: str = Field("", max_length=200)
    medication: str = Field("", max_length=200)
    cervical_observation: str = Field("", max_length=200)
    ovulation_test: Literal["negative", "positive", "unclear"] | None = None
    pregnancy_test: Literal["negative", "positive", "unclear"] | None = None
    note: str = Field("", max_length=1000)

    @field_validator("symptoms")
    @classmethod
    def validate_symptoms(cls, symptoms: list[str]) -> list[str]:
        if any(not value.strip() or len(value) > 60 for value in symptoms):
            raise ValueError("Symptom labels must have between 1 and 60 characters")
        return list(dict.fromkeys(value.strip() for value in symptoms))
