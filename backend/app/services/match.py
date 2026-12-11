import asyncio
import logging

from app.agent import actions as act
from app.config import Settings
from app.core.clock import iso_now
from app.core.ids import new_id
from app.domain import facilities
from app.services import cards, places, timeline, whatsapp_out
from app.services.plans import _visit_detail
from app.store import Doc, DocumentStore

logger = logging.getLogger(__name__)
MATCHES = "care_matches"
WOMEN = ("women", "woman", "mother", "gynae", "gyne", "ladies", "maternity")


def _distance(user: Doc, listing: Doc) -> float | None:
    spot = listing.get("location")
    if not spot:
        return None
    here = facilities.origin(user.get("city"), user.get("lat"), user.get("lon"))
    return round(facilities.haversine(here[0], here[1], spot["latitude"], spot["longitude"]), 1)


def _score(listing: Doc, needs: list[str]) -> float:
    rating = listing.get("rating") or 3.5
    count = listing.get("rating_count") or 0
    score = rating * 2 + min(count, 400) / 200
    distance = listing.get("distance_km")
    if distance is not None:
        score -= distance * (0.6 if "near" in needs else 0.3)
    if "female_doctor" in needs and any(word in listing["name"].lower() for word in WOMEN):
        score += 1.5
    if "wheelchair" in needs and listing.get("wheelchair_entrance"):
        score += 1.0
    return round(score, 2)


def _reasons(best: Doc, needs: list[str], ranked: list[Doc]) -> list[str]:
    out = []
    if best.get("rating"):
        out.append(f"{best['rating']} stars from {best.get('rating_count', 0)} reviews")
    if best.get("distance_km") is not None:
        nearest = min((r["distance_km"] for r in ranked if r.get("distance_km") is not None), default=None)
        tail = ", the nearest" if nearest is not None and best["distance_km"] <= nearest else ""
        out.append(f"{best['distance_km']} km from you{tail}")
    if any(word in best["name"].lower() for word in WOMEN):
        out.append("A women's clinic" + (", as you asked" if "female_doctor" in needs else ""))
    if best.get("wheelchair_entrance"):
        out.append("Wheelchair-accessible entrance")
    if best.get("hours"):
        out.append("Opening hours listed")
    return out[:4]


def _message(user: Doc, best: Doc, visit: str | None, concern: str) -> str:
    lines = [
        f"Sakhi found a clinic for you, {user.get('name') or ''}".strip(),
        "",
        best["name"],
        best.get("address") or "",
    ]
    if best.get("phone"):
        lines.append(f"Phone: {best['phone']}")
    if best.get("maps_url"):
        lines.append(f"Map: {best['maps_url']}")
    if visit:
        lines += ["", f"Visit: {visit}"]
    lines += ["", f"For: {concern}", "Sakhi is calling the clinic to confirm. You will get a message when they do."]
    return "\n".join(line for line in lines if line is not None)


async def run(store: DocumentStore, settings: Settings, user: Doc, action: act.FindBestCare) -> tuple[Doc, list[Doc]]:
    listings = await places.search(
        settings, action.specialty, "clinic", action.city or user.get("city"), user.get("lat"), user.get("lon"), 5
    )
    for item in listings:
        item["distance_km"] = _distance(user, item)
    top = sorted(listings, key=lambda item: _score(item, action.needs), reverse=True)[:3]
    found = await asyncio.gather(*(places.details(settings, item["id"]) for item in top), return_exceptions=True)
    for item, extra in zip(top, found, strict=True):
        if isinstance(extra, dict):
            item.update({k: v for k, v in extra.items() if k in ("phone", "hours", "wheelchair_entrance")})
    ranked = sorted(top, key=lambda item: _score(item, action.needs), reverse=True)
    if not ranked:
        raise places.PlacesUnavailable
    best = ranked[0]
    steps: list[Doc] = [
        {
            "kind": "search",
            "title": f"Compared {len(listings)} clinics near you",
            "status": "done",
            "outcome": "Rating, reviews, distance and what you need",
        },
        {
            "kind": "pick",
            "title": f"Best match: {best['name']}",
            "status": "done",
            "outcome": " · ".join(_reasons(best, action.needs, ranked)[:2]),
        },
    ]
    saved: list[Doc] = []
    visit = None
    if action.book:
        try:
            card, _ = await cards.handle(
                store,
                user,
                act.BookAppointment(
                    type="book_appointment",
                    specialty=action.specialty,
                    reason=action.concern,
                    preferred_date=action.preferred_date,
                    preferred_time=action.preferred_time,
                    female_doctor=True if "female_doctor" in action.needs else None,
                    agreed=True,
                ),
            )
        except cards.CardError:
            card = None
        if card:
            card.pop("repeat", None)
            saved.append(card)
            result = card.get("result") or {}
            visit = _visit_detail(card)
            appointment_id = result.get("appointment_id")
            appointment = await store.get("appointments", appointment_id) if appointment_id else None
            if appointment:
                await store.put(
                    "appointments",
                    {**appointment, "facility_name": best["name"], "facility_phone": best.get("phone")},
                )
            calling = bool(result.get("clinic_request"))
            steps.append(
                {
                    "kind": "visit",
                    "title": "Sakhi is calling the clinic" if calling else "Visit requested",
                    "outcome": visit,
                    "status": "calling" if calling else "done",
                    "slot": (card.get("data") or {}).get("slot"),
                }
            )
    if action.send_whatsapp:
        try:
            await whatsapp_out.send(store, settings, user, _message(user, best, visit, action.concern))
            steps.append(
                {
                    "kind": "whatsapp",
                    "title": "Sent to your WhatsApp",
                    "status": "done",
                    "outcome": "Name, address, phone and map location",
                }
            )
        except whatsapp_out.NotLinked:
            steps.append(
                {
                    "kind": "whatsapp",
                    "title": "WhatsApp not linked",
                    "status": "skipped",
                    "outcome": "Link WhatsApp in Profile to receive it",
                }
            )
        except Exception as error:
            logger.warning("Match WhatsApp send failed: %s", type(error).__name__)
            steps.append(
                {
                    "kind": "whatsapp",
                    "title": "WhatsApp did not send",
                    "status": "failed",
                    "outcome": "Try again from the clinic card",
                }
            )
    record = {
        "id": new_id("match"),
        "user_id": user["id"],
        "concern": action.concern,
        "best": best,
        "reasons": _reasons(best, action.needs, ranked),
        "others": ranked[1:3],
        "listings": listings,
        "steps": steps,
        "created_at": iso_now(),
    }
    await store.put(MATCHES, record)
    await timeline.record(store, user["id"], "match", "Best clinic found", best["name"])
    return record, saved
