import httpx

from app.config import Settings
from app.core import http
from app.domain import facilities
from app.store import Doc

FIELDS = (
    "places.id,places.displayName,places.formattedAddress,places.businessStatus,"
    "places.googleMapsUri,places.location,places.rating,places.userRatingCount,places.priceLevel"
)
DETAIL_FIELDS = (
    "nationalPhoneNumber,websiteUri,regularOpeningHours.weekdayDescriptions,accessibilityOptions,"
    "reviews,photos,priceRange"
)


class PlacesUnavailable(Exception):
    pass


def _listing(place: Doc) -> Doc:
    return {
        "id": place["id"],
        "name": place["displayName"]["text"],
        "address": place.get("formattedAddress"),
        **({"rating": place["rating"]} if place.get("rating") is not None else {}),
        **({"rating_count": place["userRatingCount"]} if place.get("userRatingCount") is not None else {}),
        **({"price_level": place["priceLevel"]} if place.get("priceLevel") else {}),
        **({"location": place["location"]} if place.get("location") else {}),
        **(
            {"maps_url": place["googleMapsUri"]}
            if place.get("googleMapsUri", "").startswith("https://maps.google.com/")
            else {}
        ),
    }


async def search(
    settings: Settings,
    specialty: str,
    directory: str = "doctor",
    city: str | None = None,
    lat: float | None = None,
    lon: float | None = None,
    limit: int = 5,
) -> list[Doc]:
    label = facilities.SPECIALTIES[specialty]
    if directory == "clinic":
        label = f"{label} clinic"
    body: Doc = {
        "textQuery": f"{label} near {city.strip()}, India" if city else label,
        "regionCode": "IN",
        "pageSize": limit,
    }
    if lat is not None and lon is not None:
        body["rankPreference"] = "DISTANCE"
        body["locationBias"] = {
            "circle": {"center": {"latitude": round(lat, 3), "longitude": round(lon, 3)}, "radius": 15000.0}
        }
    try:
        response = await http.client().post(
            "https://places.googleapis.com/v1/places:searchText",
            headers={"X-Goog-Api-Key": settings.google_places_api_key, "X-Goog-FieldMask": FIELDS},
            json=body,
            timeout=6.0,
        )
        response.raise_for_status()
        places = response.json().get("places", [])
    except (httpx.HTTPError, ValueError) as error:
        raise PlacesUnavailable from error
    return [
        _listing(place)
        for place in places
        if place.get("id") and place.get("displayName", {}).get("text") and place.get("businessStatus") == "OPERATIONAL"
    ]


async def details(settings: Settings, place_id: str) -> Doc:
    try:
        response = await http.client().get(
            f"https://places.googleapis.com/v1/places/{place_id}",
            headers={"X-Goog-Api-Key": settings.google_places_api_key, "X-Goog-FieldMask": DETAIL_FIELDS},
            timeout=6.0,
        )
        response.raise_for_status()
        place = response.json()
    except (httpx.HTTPError, ValueError) as error:
        raise PlacesUnavailable from error
    website = place.get("websiteUri") or ""
    return {
        "phone": place.get("nationalPhoneNumber"),
        "website": website if website.startswith(("https://", "http://")) else None,
        "hours": place.get("regularOpeningHours", {}).get("weekdayDescriptions", []),
        "wheelchair_entrance": place.get("accessibilityOptions", {}).get("wheelchairAccessibleEntrance"),
        **({"reviews": place["reviews"]} if place.get("reviews") else {}),
        **({"photo": place["photos"][0]} if place.get("photos") else {}),
        **({"price_range": place["priceRange"]} if place.get("priceRange") else {}),
    }
