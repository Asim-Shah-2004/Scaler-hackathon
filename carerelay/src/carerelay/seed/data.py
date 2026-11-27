FACILITIES = (
    {"id": "hospital_1", "name": "Asha Hospital", "type": "hospital", "town": "Delhi"},
    {"id": "hospital_2", "name": "Sakhi Hospital", "type": "hospital", "town": "Jaipur"},
    {"id": "clinic_1", "name": "Nirmal Clinic", "type": "clinic", "town": "Delhi"},
    {"id": "clinic_2", "name": "Sehat Clinic", "type": "clinic", "town": "Jaipur"},
    {"id": "clinic_3", "name": "Umeed Clinic", "type": "clinic", "town": "Lucknow"},
)


def seed_facilities() -> list[dict[str, str]]:
    return [
        {"id": item["id"], "name": item["name"], "type": item["type"], "town": item["town"]}
        for item in FACILITIES
    ]
