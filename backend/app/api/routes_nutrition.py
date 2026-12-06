import asyncio
import json
import re
from typing import Literal

from fastapi import APIRouter, HTTPException
from pydantic import BaseModel, Field, ValidationError

from app.agent.prompt import model_options
from app.api.deps import ContainerDep, UserDep
from app.core.ratelimit import TokenBucket
from app.providers.errors import ProviderNotConfigured, ProviderUnavailable

router = APIRouter(prefix="/v1/nutrition", tags=["nutrition"])
LIMIT = TokenBucket(capacity=5, refill_per_second=0.08)
Slot = Literal["breakfast", "lunch", "snack", "dinner"]
Food = Literal["oats", "dal", "chana", "rice", "egg", "curd", "tofu", "peanuts"]


class Request(BaseModel):
    brief: str = Field(min_length=3, max_length=420, pattern=r"\S")
    diet: Literal["vegetarian", "vegan", "eggs"]
    focus: Literal["balanced", "cycle", "pregnancy", "protein"]
    slot: Slot | None = None
    language: str = Field(max_length=12)
    current: dict[Slot, dict[Food, int]] = Field(default_factory=dict, max_length=4)


class Recipe(BaseModel):
    title: str = Field(min_length=3, max_length=100)
    preparation: str = Field(min_length=3, max_length=300)
    ingredients: dict[Food, int] = Field(min_length=1, max_length=8)


class Draft(BaseModel):
    meals: dict[Slot, Recipe]


@router.post("/plan")
async def plan(body: Request, user: UserDep, c: ContainerDep) -> Draft:
    if not LIMIT.allow(user["id"]):
        raise HTTPException(429, "Please wait before creating another plan")
    model = c.settings.llm_model
    allowed = {"oats", "dal", "chana", "rice", "tofu", "peanuts"}
    if body.diet != "vegan":
        allowed.add("curd")
    if body.diet == "eggs":
        allowed.add("egg")
    names = {
        "oats": "oats?|oatmeal",
        "peanuts": "peanuts?|groundnuts?",
        "egg": "eggs?",
        "curd": "curd|yogurt|yoghurt|dairy",
        "tofu": "tofu|soy|soya",
        "dal": "dal|lentils?",
        "chana": "chana|chickpeas?",
        "rice": "rice",
    }
    for key, aliases in names.items():
        if re.search(rf"\b(?:without|no|avoid|allerg(?:y|ic) to) (?:any )?(?:{aliases})\b", body.brief, re.I):
            allowed.discard(key)
    expected = {body.slot} if body.slot else {"breakfast", "lunch", "snack", "dinner"}
    instructions = (
        "Create practical meal ideas only, never medical treatment or nutrient targets. "
        "Respect exclusions and dietary requirements in the request. If they cannot be met return "
        '{"meals":{}}. Never claim meals are safe for an allergy. Write titles and preparation '
        "in the requested language. Use only the supplied ingredient keys in both the title and "
        "recipe (water and seasonings are fine if the request allows them). Oats weight is dry. "
        "All other weights are edible ready-to-eat grams. Cook eggs thoroughly, use pasteurized "
        "curd and cook beans, lentils and rice thoroughly. Even for pregnancy use these same rules. "
        "Keep changes to the requested slot if one is specified. Output JSON only, as "
        '{"meals":{"lunch":{"title":"…","preparation":"…","ingredients":{"dal":150}}}}. '
        "Use these ingredient keys only: " + ", ".join(sorted(allowed)) + ". "
        "Return exactly these slots: " + ", ".join(sorted(expected)) + "."
    )
    messages = [
        {"role": "system", "content": instructions},
        {"role": "user", "content": json.dumps(body.model_dump(), ensure_ascii=False)},
    ]
    draft = None
    for candidate in (model, c.settings.llm_fallback_model or model):
        try:
            async with asyncio.timeout(10):
                raw = await c.groq.complete(
                    {
                        "model": candidate,
                        "messages": messages,
                        **model_options(candidate),
                        "temperature": 0.2,
                        "max_completion_tokens": 2200,
                        "response_format": {"type": "json_object"},
                    }
                )
            draft = Draft.model_validate_json(raw)
            break
        except (ValidationError, ProviderUnavailable, TimeoutError):
            continue
        except ProviderNotConfigured:
            break
    if draft is None:
        raise HTTPException(503, "Meal planner could not create a draft")
    if set(draft.meals) != expected or any(
        not set(meal.ingredients) <= allowed or any(not 1 <= grams <= 500 for grams in meal.ingredients.values())
        for meal in draft.meals.values()
    ):
        raise HTTPException(422, "No draft matched the requested ingredients")
    return draft
