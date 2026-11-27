import math
from dataclasses import asdict, dataclass

SPECIALTIES = {
    "gynaecology": "Gynaecologist",
    "obstetrics": "Pregnancy care (Obstetrician)",
    "endocrinology": "Hormone specialist (Endocrinologist)",
    "fertility": "Fertility specialist",
    "mental_health": "Counsellor",
    "nutrition": "Dietitian",
    "general": "General physician",
}

CITIES = {
    "Mumbai": (19.076, 72.8777, "Dadar"),
    "Pune": (18.5204, 73.8567, "Hadapsar"),
    "Delhi": (28.6139, 77.209, "Lajpat Nagar"),
    "Lucknow": (26.8467, 80.9462, "Aliganj"),
    "Patna": (25.5941, 85.1376, "Kankarbagh"),
    "Jaipur": (26.9124, 75.7873, "Sanganer"),
    "Bhopal": (23.2599, 77.4126, "Kolar"),
    "Ahmedabad": (23.0225, 72.5714, "Maninagar"),
    "Bengaluru": (12.9716, 77.5946, "Jayanagar"),
    "Chennai": (13.0827, 80.2707, "Tambaram"),
    "Hyderabad": (17.385, 78.4867, "Kukatpally"),
    "Kolkata": (22.5726, 88.3639, "Behala"),
    "Bhubaneswar": (20.2961, 85.8245, "Patia"),
    "Nagpur": (21.1458, 79.0882, "Sitabuldi"),
    "Ranchi": (23.3441, 85.3096, "Doranda"),
    "Indore": (22.7196, 75.8577, "Vijay Nagar"),
}


ALIASES = {
    "मुंबई": "Mumbai",
    "bombay": "Mumbai",
    "पुणे": "Pune",
    "poona": "Pune",
    "दिल्ली": "Delhi",
    "new delhi": "Delhi",
    "नई दिल्ली": "Delhi",
    "लखनऊ": "Lucknow",
    "पटना": "Patna",
    "जयपुर": "Jaipur",
    "भोपाल": "Bhopal",
    "अहमदाबाद": "Ahmedabad",
    "बेंगलुरु": "Bengaluru",
    "बैंगलोर": "Bengaluru",
    "bangalore": "Bengaluru",
    "चेन्नई": "Chennai",
    "madras": "Chennai",
    "हैदराबाद": "Hyderabad",
    "कोलकाता": "Kolkata",
    "calcutta": "Kolkata",
    "भुवनेश्वर": "Bhubaneswar",
    "नागपुर": "Nagpur",
    "रांची": "Ranchi",
    "राँची": "Ranchi",
    "इंदौर": "Indore",
}


def canonical_city(city: str | None) -> str | None:
    if not city:
        return None
    cleaned = city.strip()
    lowered = cleaned.lower()
    match = next((name for name in CITIES if name.lower() == lowered), None)
    return match or ALIASES.get(lowered) or ALIASES.get(cleaned)


@dataclass(frozen=True)
class Facility:
    id: str
    name: str
    city: str
    kind: str
    lat: float
    lon: float
    specialties: tuple[str, ...]
    teleconsult: bool
    phone: str

    def public(self, distance_km: float | None = None) -> dict[str, object]:
        data = asdict(self)
        data["specialties"] = list(self.specialties)
        data["distance_km"] = round(distance_km, 1) if distance_km is not None else None
        return data


def _build() -> dict[str, Facility]:
    facilities: dict[str, Facility] = {}
    for index, (city, (lat, lon, area)) in enumerate(CITIES.items()):
        slug = city.lower()
        rows = (
            (
                f"District Women's Hospital, {city}",
                "district_hospital",
                0.0,
                0.0,
                ("gynaecology", "obstetrics", "endocrinology", "general", "mental_health"),
                False,
            ),
            (f"Community Health Centre, {area}", "chc", 0.09, -0.07, ("gynaecology", "obstetrics", "general"), False),
            (
                f"Sakhi Partner Clinic, {area}",
                "partner_clinic",
                -0.05,
                0.06,
                ("gynaecology", "endocrinology", "fertility", "nutrition", "mental_health"),
                True,
            ),
        )
        for offset, (name, kind, dlat, dlon, specialties, tele) in enumerate(rows):
            facility_id = f"fac_{slug}_{kind}"
            facilities[facility_id] = Facility(
                facility_id,
                name,
                city,
                kind,
                lat + dlat,
                lon + dlon,
                specialties,
                tele,
                f"+91 22{index:02d} 0{offset}{index:02d} 1{offset}0",
            )
    return facilities


FACILITIES = _build()


def haversine(lat1: float, lon1: float, lat2: float, lon2: float) -> float:
    rlat1, rlat2 = math.radians(lat1), math.radians(lat2)
    dlat, dlon = rlat2 - rlat1, math.radians(lon2 - lon1)
    a = math.sin(dlat / 2) ** 2 + math.cos(rlat1) * math.cos(rlat2) * math.sin(dlon / 2) ** 2
    return 6371 * 2 * math.asin(math.sqrt(a))


def origin(city: str | None, lat: float | None, lon: float | None) -> tuple[float, float]:
    if lat is not None and lon is not None:
        return lat, lon
    name = canonical_city(city)
    return CITIES[name][:2] if name else CITIES["Mumbai"][:2]


def nearest(
    city: str | None, lat: float | None, lon: float | None, specialty: str | None = None, limit: int = 3
) -> list[dict[str, object]]:
    here = origin(city, lat, lon)
    candidates = [f for f in FACILITIES.values() if not specialty or specialty in f.specialties]
    ranked = sorted(candidates, key=lambda f: haversine(here[0], here[1], f.lat, f.lon))
    return [f.public(haversine(here[0], here[1], f.lat, f.lon)) for f in ranked[:limit]]


def get(facility_id: str | None) -> Facility | None:
    return FACILITIES.get(facility_id or "")
