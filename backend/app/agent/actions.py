from datetime import date
from typing import Annotated, Literal

from pydantic import BaseModel, ConfigDict, Field, TypeAdapter, ValidationError, field_validator, model_validator

from app.domain.cycle_diary import CycleDay
from app.domain.insights import InsightTopic

Specialty = Literal["gynaecology", "obstetrics", "endocrinology", "fertility", "mental_health", "nutrition", "general"]
Barrier = Literal["transport", "distance", "childcare", "cost", "family", "work", "language", "stigma", "other"]


class _Action(BaseModel):
    model_config = ConfigDict(extra="ignore")

    agreed: bool = Field(False, exclude=True)


class LogConcern(_Action):
    type: Literal["log_concern"]
    summary: str = Field(max_length=400)
    symptoms: list[str] = Field(default_factory=list, max_length=12)
    duration: str | None = None
    severity: int = Field(2, ge=1, le=5)
    specialty: Specialty = "gynaecology"
    region: "BodyRegion | None" = None


class BookAppointment(_Action):
    type: Literal["book_appointment"]
    specialty: Specialty = "gynaecology"
    facility_id: str | None = None
    preferred_date: str | None = None
    preferred_time: str | None = None
    mode: Literal["in_person", "teleconsult"] = "in_person"
    female_doctor: bool | None = None
    reason: str | None = Field(None, max_length=300)


class SetReminder(_Action):
    type: Literal["set_reminder"]
    kind: Literal["medicine", "appointment", "test", "water", "other"] = "medicine"
    title: str = Field(max_length=120)
    times: list[str] = Field(default_factory=lambda: ["09:00"], max_length=6)
    days: int | None = Field(None, ge=1, le=365)
    notes: str | None = Field(None, max_length=200)


class LogPeriod(_Action):
    type: Literal["log_period"]
    start_date: str
    end_date: str | None = None
    flow: Literal["light", "medium", "heavy"] | None = None
    pain: int | None = Field(None, ge=0, le=10)
    notes: str | None = Field(None, max_length=200)


class RecordBarrier(_Action):
    type: Literal["record_barrier"]
    barrier: Barrier = "other"
    note: str | None = Field(None, max_length=300)


class RequestCallback(_Action):
    type: Literal["request_callback"]
    reason: str = Field(max_length=300)
    preferred_time: str | None = None


class ReferNearer(_Action):
    type: Literal["refer_nearer"]
    specialty: Specialty = "gynaecology"
    facility_id: str | None = None
    reason: str | None = Field(None, max_length=300)


class UpdateProfile(_Action):
    type: Literal["update_profile"]
    name: str | None = Field(None, max_length=60)
    age: int | None = Field(None, ge=10, le=100)
    city: str | None = Field(None, max_length=60)
    pregnant: bool | None = None
    due_date: str | None = None
    gender: Literal["female", "male", "other", "undisclosed"] | None = None
    period_alias: str | None = Field(None, max_length=32, pattern=r"^[^\r\n]*$")
    profile_preferences: list[Annotated[str, Field(min_length=1, max_length=240)]] | None = Field(None, max_length=10)
    state: str | None = Field(None, max_length=40)
    children: int | None = Field(None, ge=0, le=15)
    low_income: bool | None = None


class ShowInfo(_Action):
    type: Literal["show_info"]
    title: str = Field(max_length=100)
    points: list[str] = Field(default_factory=list, max_length=6)


class Emergency(_Action):
    type: Literal["emergency"]
    reason: str = Field(max_length=200)
    helplines: list[str] = Field(default_factory=lambda: ["ambulance", "emergency"])


class ConfirmCard(_Action):
    type: Literal["confirm_card"]
    card_id: str


class CancelCard(_Action):
    type: Literal["cancel_card"]
    card_id: str


Screen = Literal[
    "home",
    "visits",
    "reminders",
    "cycle",
    "care",
    "clinics",
    "profile",
    "chat",
    "workspace",
    "nutrition",
    "watch",
    "benefits",
    "doctor",
]
BodyRegion = Literal[
    "head",
    "neck",
    "chest",
    "upper_abdomen",
    "lower_abdomen",
    "pelvis",
    "left_side",
    "right_side",
    "upper_back",
    "lower_back",
    "arm",
    "leg",
    "other",
]
WorkspacePanel = Literal["body", "documents", "research", "providers", "summary"]
LessonTopic = Literal[
    "fibroids",
    "pcos",
    "anaemia",
    "endometriosis",
    "menopause",
    "cycle",
    "pelvis",
    "urinary",
    "pregnancy",
    "breast",
    "screening",
]
AnatomyModel = Literal[
    "overview",
    "pelvis",
    "uterus",
    "cervix",
    "ovaries",
    "tubes",
    "bladder",
    "urinary",
    "placenta",
    "breast",
    "heart",
    "blood",
]


class ShowBodyMap(_Action):
    type: Literal["show_body_map"]
    region: BodyRegion | None = None


class EditBodyMap(_Action):
    type: Literal["edit_body_map"]
    operation: Literal["up", "down", "left", "right", "undo", "redo", "zoom_in", "zoom_out"]


class OpenDocumentReview(_Action):
    type: Literal["open_document_review"]
    upload_kind: Literal["report", "prescription", "bill"] | None = None


class DocumentSection(BaseModel):
    heading: str = Field(min_length=1, max_length=100)
    text: str = Field("", max_length=1200)
    columns: list[Annotated[str, Field(max_length=70)]] = Field(default_factory=list, max_length=3)
    rows: list[list[Annotated[str, Field(max_length=160)]]] = Field(default_factory=list, max_length=12)

    @model_validator(mode="before")
    @classmethod
    def fold_wide_tables(cls, data: object) -> object:
        if not isinstance(data, dict):
            return data

        def fold(cells: object) -> object:
            if not isinstance(cells, list) or len(cells) <= 3:
                return cells
            return [*cells[:2], " · ".join(str(cell) for cell in cells[2:])]

        columns, rows = data.get("columns") or [], data.get("rows") or []
        return {
            **data,
            "columns": fold(columns),
            "rows": [fold(row) for row in rows][:12] if isinstance(rows, list) else rows,
        }

    @field_validator("rows")
    @classmethod
    def row_width(cls, rows: list[list[str]]) -> list[list[str]]:
        if any(len(row) > 3 for row in rows):
            raise ValueError("Table rows support at most three columns")
        return rows


class DocumentDraft(BaseModel):
    title: str = Field(min_length=1, max_length=100)
    sections: list[DocumentSection] = Field(min_length=1, max_length=6)

    @model_validator(mode="before")
    @classmethod
    def unwrap(cls, data: object) -> object:
        data = data[0] if isinstance(data, list) and len(data) == 1 else data
        if isinstance(data, dict) and isinstance(data.get("sections"), list):
            data = {**data, "sections": [item for item in data["sections"] if isinstance(item, dict)]}
        return data


class DraftDocument(_Action):
    type: Literal["draft_document"]
    document: DocumentDraft


class OpenResearch(_Action):
    type: Literal["open_research"]
    topic: LessonTopic | None = None
    step: (
        Literal[
            "previous",
            "next",
            "read",
            "open",
            "rotate",
            "zoom_in",
            "zoom_out",
            "mark",
            "mark_bladder",
            "mark_uterus",
            "mark_ovaries",
        ]
        | None
    ) = None


class OpenCareSummary(_Action):
    type: Literal["open_care_summary"]


class FindProviders(_Action):
    type: Literal["find_providers"]
    specialty: Specialty = "gynaecology"
    city: str | None = Field(None, max_length=75)


class OpenProviderDetails(_Action):
    type: Literal["open_provider_details"]
    index: int = Field(-1, ge=-1, le=9)


class MinimiseApp(_Action):
    type: Literal["minimise_app"]


class OpenWhatsApp(_Action):
    type: Literal["open_whatsapp"]


class DraftProviderMessage(_Action):
    type: Literal["draft_provider_message"]
    draft: str = Field("", max_length=1800)


class UndoLast(_Action):
    type: Literal["undo_last"]


class CompleteVoiceSetup(_Action):
    type: Literal["complete_voice_setup"]


class Navigate(_Action):
    type: Literal["navigate"]
    screen: Screen
    tour: Literal["start", "next", "previous", "end"] | None = None
    city: str | None = Field(None, min_length=2, max_length=75)
    meal: Literal["breakfast", "lunch", "snack", "dinner"] | None = None
    diet: Literal["vegetarian", "vegan", "eggs"] | None = None

    reminder_title: str | None = Field(None, min_length=1, max_length=120)
    reminder_day: date | None = None
    reminder_time: str | None = Field(None, pattern=r"^(?:[01][0-9]|2[0-3]):[0-5][0-9]$")

    meal_brief: str | None = Field(None, max_length=420)
    nutrition_goal: Literal["balanced", "cycle", "pregnancy", "protein"] | None = None
    plan_day: date | None = None
    plan_action: Literal["next", "previous", "edit", "pick"] | None = None
    plan_option: int | None = Field(None, ge=1, le=5)
    portions: float | None = Field(None, ge=0.25, le=4)
    protein_target: int | None = Field(None, ge=0, le=300)


class OpenPeriodLog(_Action):
    type: Literal["open_period_log"]
    day: date | None = None
    end: date | None = None
    flow: Literal["light", "medium", "heavy"] | None = None
    pain: int | None = Field(None, ge=0, le=10)


CyclePanel = Literal["calendar", "diary", "patterns", "pregnancy", "checkin"]


class OpenCycleView(_Action):
    type: Literal["open_cycle_view"]
    panel: CyclePanel = "calendar"
    day: str | None = Field(None, pattern=r"^\d{4}-\d{2}-\d{2}$")
    month: Literal["next", "previous"] | None = None
    draft: CycleDay | None = None
    remove_symptom: Literal["cramps"] | None = None
    submit: bool = False
    sample_days: int | None = Field(None, ge=1, le=100)

    @field_validator("day")
    @classmethod
    def calendar_day(cls, value: str | None) -> str | None:
        if value:
            date.fromisoformat(value)
        return value


class SetLanguage(_Action):
    type: Literal["set_language"]
    language: str


class SetDiscreet(_Action):
    type: Literal["set_discreet"]
    on: bool = True


class StartTour(_Action):
    type: Literal["start_tour"]


class ShowInsight(_Action):
    type: Literal["show_insight"]
    topic: InsightTopic


class ShowGlance(_Action):
    type: Literal["show_glance"]
    kind: Literal["reminders", "visits", "cycle", "care", "benefits", "today", "checkups"]


class VisualItem(BaseModel):
    model_config = ConfigDict(extra="ignore")
    label: str = Field(max_length=90)
    value: str | None = Field(None, max_length=24)
    share: int | None = Field(None, ge=0, le=100)
    note: str | None = Field(None, max_length=140)


class VisualStep(BaseModel):
    model_config = ConfigDict(extra="ignore")
    label: str = Field(max_length=40)
    say: str = Field(max_length=160)


class ShowVisual(_Action):
    type: Literal["show_visual"]
    title: str = Field(max_length=80)
    style: Literal["bars", "steps", "compare", "checklist", "facts"] = "facts"
    intro: str | None = Field(None, max_length=220)
    items: list[VisualItem] = Field(min_length=2, max_length=6)
    source: str | None = Field(None, max_length=90)
    next: list[VisualStep] = Field(default_factory=list, max_length=3)


class PlanReminder(BaseModel):
    model_config = ConfigDict(extra="ignore")
    title: str = Field(max_length=120)
    times: list[str] = Field(default_factory=lambda: ["09:00"], max_length=6)
    kind: Literal["medicine", "appointment", "test", "water", "other"] = "other"


class RunPlan(_Action):
    type: Literal["run_plan"]
    goal: str = Field(max_length=200)
    concern: str | None = Field(None, max_length=400)
    visit_specialty: Specialty | None = None
    visit_reason: str | None = Field(None, max_length=300)
    visit_date: str | None = None
    visit_time: str | None = None
    reminders: list[PlanReminder] = Field(default_factory=list, max_length=4)
    meal_goal: Literal["balanced", "cycle", "pregnancy", "protein", "iron", "calcium"] | None = None
    doctor_message: str | None = Field(None, max_length=700)
    send_whatsapp: bool = True


class ShowCarePath(_Action):
    type: Literal["show_care_path"]
    concern: Literal[
        "cramps",
        "pcos",
        "back_pain",
        "stress",
        "sleep",
        "fatigue",
        "menopause",
        "bloating",
        "irregular_periods",
        "pregnancy",
        "bones",
        "thyroid",
    ]
    minutes: int = Field(30, ge=10, le=60)
    on_period: bool = False
    focus: Literal["all", "yoga", "remedies", "food"] = "all"


class FindBestCare(_Action):
    type: Literal["find_best_care"]
    concern: str = Field(max_length=300)
    specialty: Specialty = "gynaecology"
    city: str | None = Field(None, max_length=75)
    needs: list[Literal["female_doctor", "near", "wheelchair", "low_cost"]] = Field(default_factory=list)
    preferred_date: str | None = None
    preferred_time: str | None = None
    book: bool = True
    send_whatsapp: bool = True


class EndConversation(_Action):
    type: Literal["end_conversation"]


class NewChat(_Action):
    type: Literal["new_chat"]


UI_TYPES = (
    ShowInsight,
    ShowCarePath,
    ShowGlance,
    ShowVisual,
    NewChat,
    Navigate,
    OpenPeriodLog,
    OpenCycleView,
    SetLanguage,
    SetDiscreet,
    StartTour,
    EndConversation,
    ShowBodyMap,
    EditBodyMap,
    OpenDocumentReview,
    DraftDocument,
    OpenResearch,
    OpenCareSummary,
    FindProviders,
    OpenProviderDetails,
    DraftProviderMessage,
    MinimiseApp,
    OpenWhatsApp,
)
SAVING_TYPES = (LogConcern, BookAppointment, SetReminder, LogPeriod, RecordBarrier, RequestCallback, ReferNearer)


Action = Annotated[
    LogConcern
    | BookAppointment
    | SetReminder
    | LogPeriod
    | RecordBarrier
    | RequestCallback
    | ReferNearer
    | UpdateProfile
    | ShowInfo
    | Emergency
    | ConfirmCard
    | CancelCard
    | UndoLast
    | Navigate
    | CompleteVoiceSetup
    | OpenPeriodLog
    | OpenCycleView
    | SetLanguage
    | SetDiscreet
    | StartTour
    | EndConversation
    | NewChat
    | ShowBodyMap
    | EditBodyMap
    | OpenDocumentReview
    | DraftDocument
    | OpenResearch
    | OpenCareSummary
    | FindProviders
    | OpenProviderDetails
    | DraftProviderMessage
    | MinimiseApp
    | ShowInsight
    | ShowGlance
    | ShowCarePath
    | ShowVisual
    | FindBestCare
    | RunPlan
    | OpenWhatsApp,
    Field(discriminator="type"),
]

_ADAPTER: TypeAdapter[Action] = TypeAdapter(Action)


def parse(raw: object) -> list[Action]:
    items = raw.get("actions", []) if isinstance(raw, dict) else raw
    if not isinstance(items, list):
        return []
    actions: list[Action] = []
    for item in items[:8]:
        try:
            actions.append(_ADAPTER.validate_python(item))
        except ValidationError:
            continue
    return actions
