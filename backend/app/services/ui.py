from app.agent import actions as act
from app.services import users
from app.store import Doc, DocumentStore
from app.voice.languages import LANGUAGES


async def apply(store: DocumentStore, user: Doc, action: act.Action) -> tuple[dict[str, object] | None, Doc]:
    if isinstance(action, act.SetLanguage):
        if action.language not in LANGUAGES:
            return None, user
        before = user.get("language")
        return {**action.model_dump(), "switched_from": before}, await users.update(
            store, user, {"language": action.language}
        )
    if isinstance(action, act.SetDiscreet):
        return action.model_dump(), await users.update(store, user, {"discreet": action.on})
    if isinstance(action, (act.Navigate, act.OpenPeriodLog, act.OpenDocumentReview)):
        return action.model_dump(mode="json", exclude_none=True), user
    if isinstance(action, act.OpenCycleView) and action.submit:
        return action.model_dump(exclude_none=True), user
    if isinstance(action, act.OpenCycleView) and action.draft:
        return {
            **action.model_dump(exclude={"draft", "submit"}),
            "draft": action.draft.model_dump(exclude_unset=True),
        }, user
    return action.model_dump(exclude={"submit"}), user
