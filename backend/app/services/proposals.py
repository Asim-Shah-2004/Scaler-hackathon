from datetime import date

from app.agent import actions as act
from app.core.clock import today
from app.core.ids import new_id
from app.domain import facilities, slots
from app.domain.facilities import SPECIALTIES
from app.domain.safety import helplines
from app.store import Doc

BARRIER_OPTIONS = {
    "transport": ["Video consult from home", "Nearer partner facility", "Free 102 transport in pregnancy (JSSK)"],
    "distance": ["Video consult from home", "Referral to a facility near you"],
    "childcare": ["Video consult from home", "Short slot near your home", "Coordinator call at a time you choose"],
    "cost": ["Free care at government hospitals", "Ayushman Bharat (PM-JAY) cover", "JSSK free maternity care"],
    "family": ["Discreet mode for shared phones", "Coordinator calls only at your chosen time"],
    "work": ["Evening or Saturday slot", "Video consult in your break"],
    "language": ["Coordinator who speaks your language"],
    "stigma": ["Private conversation with a woman coordinator", "Discreet mode notifications"],
    "other": ["A coordinator will call to understand and help"],
}


def _card(user: Doc, kind: str, title: str, lines: list[tuple[str, object]], data: dict[str, object]) -> Doc:
    return {
        "id": new_id("crd"),
        "user_id": user["id"],
        "type": kind,
        "status": "proposed",
        "needs_confirm": True,
        "title": title,
        "lines": [{"k": key, "v": value} for key, value in lines if value not in (None, "", [])],
        "data": data,
    }


def concern(user: Doc, action: act.LogConcern) -> Doc:
    return _card(
        user,
        "concern",
        "Save your health concern",
        [
            ("concern", action.summary),
            ("symptoms", ", ".join(action.symptoms)),
            ("duration", action.duration),
            ("specialist", SPECIALTIES[action.specialty]),
        ],
        action.model_dump(),
    )


def appointment(user: Doc, action: act.BookAppointment) -> Doc:
    facility = _pick_facility(user, action.facility_id, action.specialty, action.mode == "teleconsult")
    slot = slots.closest(facility["id"], action.preferred_date, action.preferred_time) if facility else None
    data = {**action.model_dump(), "facility": facility, "slot": slot}
    card = _card(
        user,
        "appointment",
        "Book appointment",
        [
            ("specialist", SPECIALTIES[action.specialty]),
            ("facility", facility and facility["name"]),
            ("distance", facility and facility.get("distance_km") and f"{facility['distance_km']} km"),
            ("when", slot),
            ("mode", "Video consult" if action.mode == "teleconsult" else "Visit"),
        ],
        data,
    )
    return {**card, "slots": other_slots(facility, slot)}


def other_slots(facility: Doc | None, slot: str | None) -> list[str]:
    if not facility or not slot:
        return []
    start = date.fromisoformat(slot[:10])
    return [s for s in slots.available(facility["id"], start, days=3, limit=5) if s != slot][:3]


def reminder(user: Doc, action: act.SetReminder) -> Doc:
    return _card(
        user,
        "reminder",
        "Set reminder",
        [
            ("reminder", action.title),
            ("times", ", ".join(action.times)),
            ("for", f"{action.days} days" if action.days else "Until you stop it"),
            ("notes", action.notes),
        ],
        action.model_dump(),
    )


def period(user: Doc, action: act.LogPeriod) -> Doc:
    start = _safe_date(action.start_date)
    end = _safe_date(action.end_date) if action.end_date else None
    end = end if end and end >= start else None
    return _card(
        user,
        "period",
        "Log period",
        [
            ("started", start),
            ("ended", end),
            ("flow", action.flow),
            ("pain", None if action.pain is None else f"{action.pain}/10"),
            ("notes", action.notes),
        ],
        {**action.model_dump(), "start_date": start, "end_date": end},
    )


def barrier(user: Doc, action: act.RecordBarrier) -> Doc:
    card = _card(
        user,
        "barrier",
        "Tell your coordinator what is stopping you",
        [
            ("barrier", action.barrier),
            ("note", action.note),
        ],
        action.model_dump(),
    )
    card["options"] = BARRIER_OPTIONS[action.barrier]
    return card


def callback(user: Doc, action: act.RequestCallback) -> Doc:
    return _card(
        user,
        "callback",
        "Request a call from your coordinator",
        [
            ("reason", action.reason),
            ("when", action.preferred_time or "Any time today"),
        ],
        action.model_dump(),
    )


def referral(user: Doc, action: act.ReferNearer) -> Doc:
    facility = _pick_facility(user, action.facility_id, action.specialty, False)
    card = _card(
        user,
        "referral",
        "Move your care to a nearer facility",
        [
            ("facility", facility and facility["name"]),
            ("distance", facility and facility.get("distance_km") is not None and f"{facility['distance_km']} km"),
            ("specialist", SPECIALTIES[action.specialty]),
            ("reason", action.reason),
        ],
        {**action.model_dump(), "facility": facility},
    )
    card["consent"] = "I agree to share my concern and visit history with this facility for my care."
    return card


def info(user: Doc, action: act.ShowInfo) -> Doc:
    card = _card(user, "info", action.title, [("point", point) for point in action.points], action.model_dump())
    return {**card, "status": "done", "needs_confirm": False}


def emergency(user: Doc, reason: str, keys: list[str] | tuple[str, ...]) -> Doc:
    card = _card(user, "emergency", "Get help now", [("reason", reason)], {"reason": reason})
    return {**card, "status": "done", "needs_confirm": False, "helplines": helplines(keys)}


def profile(user: Doc, action: act.UpdateProfile) -> Doc:
    fields = action.model_dump(exclude={"type"}, exclude_none=True)
    card = _card(user, "profile", "Profile updated", list(fields.items()), fields)
    return {**card, "status": "done", "needs_confirm": False}


def _pick_facility(user: Doc, facility_id: str | None, specialty: str, teleconsult: bool) -> dict[str, object] | None:
    chosen = facilities.get(facility_id)
    if chosen and specialty in chosen.specialties:
        here = facilities.origin(user.get("city"), user.get("lat"), user.get("lon"))
        return chosen.public(facilities.haversine(here[0], here[1], chosen.lat, chosen.lon))
    options = facilities.nearest(user.get("city"), user.get("lat"), user.get("lon"), specialty, limit=6)
    if teleconsult:
        options = [option for option in options if option["teleconsult"]] or options
    return options[0] if options else None


def _safe_date(value: str) -> str:
    try:
        parsed = date.fromisoformat(value)
    except ValueError:
        return today().isoformat()
    return min(parsed, today()).isoformat()
