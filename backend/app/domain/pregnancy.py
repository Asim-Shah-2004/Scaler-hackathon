from datetime import date

SOURCES = [
    "NHS, Your pregnancy and baby guide: week by week, https://www.nhs.uk/start-for-life/pregnancy/week-by-week/",
    "WHO recommendations on antenatal care for a positive pregnancy experience (2016)",
    "MoHFW India, Pradhan Mantri Surakshit Matritva Abhiyan and Mother and Child Protection Card",
]

STAGES = [
    {
        "week": 4,
        "fruit": "poppy seed",
        "length_cm": 0.2,
        "weight_g": None,
        "baby": "The baby is a tiny ball of cells settling into the lining of the womb.",
        "body": "A missed period is often the first sign. Some women feel tired or have sore breasts.",
        "todo": ["Start folic acid tablets every day", "Confirm with a pregnancy test at the health centre"],
    },
    {
        "week": 8,
        "fruit": "jamun",
        "length_cm": 1.6,
        "weight_g": 1,
        "baby": "The heart is beating and tiny arms and legs are forming.",
        "body": "Nausea, vomiting and needing to pass urine often are common.",
        "todo": [
            "Register the pregnancy with your ASHA or anganwadi and get the Mother and Child Protection card",
            "First antenatal check-up with blood and urine tests",
        ],
    },
    {
        "week": 12,
        "fruit": "lemon",
        "length_cm": 5.4,
        "weight_g": 14,
        "baby": "All main organs have formed. The baby can open and close its fingers.",
        "body": "Nausea usually starts to ease. The womb rises just above the pelvic bone.",
        "todo": ["Dating or NT scan between weeks 11 and 14", "Register for PMMVY to get the first instalment"],
    },
    {
        "week": 16,
        "fruit": "chikoo",
        "length_cm": 11.6,
        "weight_g": 100,
        "baby": "The baby can make faces and the bones are getting harder.",
        "body": "Energy often comes back. The bump starts to show.",
        "todo": ["Start iron and calcium tablets as advised", "Tetanus-diphtheria (Td) injection"],
    },
    {
        "week": 20,
        "fruit": "banana",
        "length_cm": 25.6,
        "weight_g": 300,
        "baby": "Halfway there. The baby can hear sounds and may start to kick.",
        "body": "The top of the womb reaches your navel. You may feel the first movements.",
        "todo": ["Anomaly scan between weeks 18 and 22", "Second antenatal check-up"],
    },
    {
        "week": 24,
        "fruit": "corn cob",
        "length_cm": 30,
        "weight_g": 600,
        "baby": "The lungs are developing and the baby sleeps and wakes in a pattern.",
        "body": "Backache and leg cramps are common. Keep eating well and resting on your side.",
        "todo": ["Sugar test (OGTT) between weeks 24 and 28", "Check blood pressure"],
    },
    {
        "week": 28,
        "fruit": "brinjal",
        "length_cm": 37.6,
        "weight_g": 1000,
        "baby": "The eyes can open and the baby turns towards light.",
        "body": "You may feel breathless or have heartburn as the womb presses up.",
        "todo": ["Third antenatal check-up", "Count kicks every day and report fewer movements at once"],
    },
    {
        "week": 32,
        "fruit": "coconut",
        "length_cm": 42.4,
        "weight_g": 1700,
        "baby": "The baby is putting on fat and practising breathing.",
        "body": "Swelling of feet is common. Sudden swelling of face or hands needs a check the same day.",
        "todo": ["Plan where you will deliver and how you will get there", "Keep the 108 ambulance number ready"],
    },
    {
        "week": 36,
        "fruit": "papaya",
        "length_cm": 47.4,
        "weight_g": 2600,
        "baby": "The baby usually turns head down and gets ready for birth.",
        "body": "The womb is now up near your ribs. You may need to pass urine very often.",
        "todo": [
            "Fourth antenatal check-up",
            "Pack a bag for the hospital",
            "Ask about JSY cash for hospital delivery",
        ],
    },
    {
        "week": 40,
        "fruit": "watermelon",
        "length_cm": 51.2,
        "weight_g": 3400,
        "baby": "The baby is ready to be born.",
        "body": "Labour can start any day. Bleeding, water breaking or strong regular pains mean go to hospital.",
        "todo": ["Go to hospital when labour starts", "JSSK gives free delivery, medicines and transport"],
    },
]

DANGER_SIGNS = [
    "Bleeding from the vagina",
    "Severe headache or blurred vision",
    "Fits or fainting",
    "Fever",
    "Severe belly pain",
    "Baby moving less than usual",
    "Water breaking before labour",
    "Swelling of face or hands",
]


def week_of(due_date: str | None, today: date) -> int | None:
    if not due_date:
        return None
    try:
        due = date.fromisoformat(due_date[:10])
    except ValueError:
        return None
    week = 40 - (due - today).days // 7
    return week if 1 <= week <= 42 else None


def stage(week: int) -> dict:
    return min(STAGES, key=lambda item: abs(item["week"] - week) if item["week"] <= max(week, 4) else 99)


def summary(user: dict, today: date) -> dict:
    week = week_of(user.get("due_date"), today) if user.get("pregnant") else None
    return {
        "pregnant": bool(user.get("pregnant")),
        "due_date": user.get("due_date"),
        "week": week,
        "stage": stage(week) if week else None,
        "stages": STAGES,
        "danger_signs": DANGER_SIGNS,
        "sources": SOURCES,
    }
