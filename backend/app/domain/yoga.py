from dataclasses import dataclass
from typing import Literal

Concern = Literal[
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
Condition = Literal["period", "pregnant", "high_bp", "knee", "back_injury"]


@dataclass(frozen=True)
class Pose:
    id: str
    name: str
    sanskrit: str
    hold: str
    minutes: int
    helps: tuple[str, ...]
    steps: tuple[str, ...]
    benefit: str
    avoid: tuple[Condition, ...] = ()
    caution: str = ""


POSES: dict[str, Pose] = {
    p.id: p
    for p in [
        Pose(
            "anulom_vilom",
            "Alternate nostril breathing",
            "Anulom Vilom",
            "5 minutes",
            5,
            ("stress", "sleep", "menopause", "pcos", "thyroid", "pregnancy", "irregular_periods", "fatigue"),
            (
                "Sit tall, cross-legged or on a chair.",
                "Close the right nostril with your thumb and breathe in through the left.",
                "Close the left with your ring finger and breathe out through the right.",
                "Breathe in through the right, switch, and breathe out through the left. That is one round.",
                "Keep the breath slow and quiet. Never hold it.",
            ),
            "Calms the nervous system and steadies the breath.",
        ),
        Pose(
            "bhramari",
            "Humming bee breath",
            "Bhramari",
            "7 rounds",
            3,
            ("stress", "sleep", "menopause", "pregnancy", "thyroid"),
            (
                "Sit tall and close your eyes.",
                "Place your index fingers gently on the ear flaps.",
                "Breathe in through the nose.",
                "Breathe out slowly while humming like a bee, mouth closed.",
                "Feel the hum in your head. Repeat seven times.",
            ),
            "Settles a racing mind and helps sleep.",
        ),
        Pose(
            "cat_cow",
            "Cat and cow",
            "Marjariasana–Bitilasana",
            "10 slow rounds",
            3,
            ("cramps", "back_pain", "pcos", "pregnancy", "bloating", "menopause", "irregular_periods"),
            (
                "Come onto hands and knees, wrists under shoulders, knees under hips.",
                "Breathe in, drop the belly and lift the chest and chin.",
                "Breathe out, round the back and tuck the chin.",
                "Move slowly with the breath for ten rounds.",
            ),
            "Loosens the spine and eases a tight lower back and belly.",
            (),
            "Keep the movement small if your wrists hurt.",
        ),
        Pose(
            "balasana",
            "Child's pose",
            "Balasana",
            "1 to 2 minutes",
            2,
            ("cramps", "back_pain", "stress", "sleep", "irregular_periods", "menopause"),
            (
                "Kneel and sit back on your heels, knees apart.",
                "Fold forward and rest your forehead on the floor or a pillow.",
                "Rest your arms forward or beside you.",
                "Breathe slowly into your back.",
            ),
            "Gently stretches the lower back and calms cramps.",
            ("knee",),
            "In pregnancy keep the knees wide and rest on a pillow.",
        ),
        Pose(
            "supta_baddha_konasana",
            "Reclining butterfly",
            "Supta Baddha Konasana",
            "3 to 5 minutes",
            4,
            ("cramps", "pcos", "menopause", "stress", "irregular_periods", "pregnancy"),
            (
                "Lie on your back with a pillow under your head.",
                "Bring the soles of your feet together and let the knees fall open.",
                "Put cushions under the knees if the inner thighs pull.",
                "Rest your hands on your belly and breathe slowly.",
            ),
            "Opens the hips and relaxes the pelvis, often easing period pain.",
            (),
            "After the first trimester, prop your back up on pillows instead of lying flat.",
        ),
        Pose(
            "baddha_konasana",
            "Butterfly",
            "Baddha Konasana",
            "1 to 2 minutes",
            2,
            ("pcos", "irregular_periods", "pregnancy", "cramps"),
            (
                "Sit tall with the soles of your feet together.",
                "Hold your feet and let the knees drop towards the floor.",
                "Gently move the knees up and down like wings, or stay still.",
                "Keep the back straight and breathe.",
            ),
            "Improves movement in the hips and pelvis.",
            ("knee",),
        ),
        Pose(
            "bhujangasana",
            "Cobra",
            "Bhujangasana",
            "5 breaths, 3 times",
            2,
            ("pcos", "back_pain", "thyroid", "fatigue", "irregular_periods"),
            (
                "Lie on your belly, hands under your shoulders.",
                "Press the tops of your feet down.",
                "Breathe in and lift the chest, elbows bent and close to the body.",
                "Hold for five breaths, then lower down slowly.",
            ),
            "Strengthens the back and opens the chest.",
            ("pregnant", "back_injury"),
        ),
        Pose(
            "setu_bandhasana",
            "Bridge",
            "Setu Bandhasana",
            "5 breaths, 3 times",
            3,
            ("pcos", "thyroid", "back_pain", "bones", "fatigue"),
            (
                "Lie on your back, knees bent, feet hip-width apart.",
                "Arms beside you, palms down.",
                "Breathe in and lift your hips slowly.",
                "Hold for five breaths and roll down one bone at a time.",
            ),
            "Strengthens the hips and back, and opens the chest.",
            ("pregnant",),
        ),
        Pose(
            "paschimottanasana",
            "Seated forward bend",
            "Paschimottanasana",
            "1 minute",
            2,
            ("stress", "bloating", "sleep", "irregular_periods"),
            (
                "Sit with legs straight in front, knees soft.",
                "Breathe in and lengthen the spine.",
                "Breathe out and fold forward from the hips.",
                "Hold the shins or feet, wherever you reach, and breathe.",
            ),
            "Calms the mind and stretches the back of the body.",
            ("pregnant", "back_injury"),
        ),
        Pose(
            "ardha_matsyendrasana",
            "Half spinal twist",
            "Ardha Matsyendrasana",
            "5 breaths each side",
            2,
            ("bloating", "pcos", "back_pain"),
            (
                "Sit tall with legs straight.",
                "Bend the right knee and place the right foot outside the left knee.",
                "Hug the knee with the left arm and twist gently to the right.",
                "Hold for five breaths, then change sides.",
            ),
            "Helps digestion and keeps the spine supple.",
            ("pregnant", "period", "back_injury"),
        ),
        Pose(
            "pawanmuktasana",
            "Wind-relieving pose",
            "Pawanmuktasana",
            "5 breaths, 3 times",
            2,
            ("bloating", "back_pain", "cramps"),
            (
                "Lie on your back.",
                "Hug both knees to the chest.",
                "Rock gently side to side if it feels good.",
                "Breathe slowly, then release.",
            ),
            "Relieves gas and bloating.",
            ("pregnant",),
        ),
        Pose(
            "viparita_karani",
            "Legs up the wall",
            "Viparita Karani",
            "3 to 5 minutes",
            4,
            ("sleep", "fatigue", "menopause", "stress"),
            (
                "Sit sideways next to a wall.",
                "Lie back and swing your legs up the wall.",
                "Rest your arms open, palms up.",
                "Close your eyes and breathe.",
            ),
            "Restful for tired legs and a busy mind.",
            ("period", "pregnant", "high_bp"),
        ),
        Pose(
            "tadasana",
            "Mountain",
            "Tadasana",
            "1 minute",
            1,
            ("bones", "fatigue", "menopause", "pregnancy"),
            (
                "Stand with feet hip-width apart.",
                "Spread your toes and press evenly into both feet.",
                "Lift through the crown of the head, shoulders soft.",
                "Stay and breathe evenly.",
            ),
            "Builds posture and balance.",
        ),
        Pose(
            "vrikshasana",
            "Tree",
            "Vrikshasana",
            "5 breaths each side",
            2,
            ("bones", "menopause", "stress", "thyroid"),
            (
                "Stand tall. Shift your weight onto the left foot.",
                "Place the right foot on the inner calf or thigh, never on the knee.",
                "Hands at the chest or overhead.",
                "Hold for five breaths, then change sides. Use a wall for support.",
            ),
            "Improves balance, which helps protect bones from falls.",
            (),
            "Stand near a wall if balance is shaky or you are pregnant.",
        ),
        Pose(
            "virabhadrasana_2",
            "Warrior two",
            "Virabhadrasana II",
            "5 breaths each side",
            3,
            ("bones", "fatigue", "pcos", "thyroid", "pregnancy"),
            (
                "Step your feet wide apart.",
                "Turn the right foot out and bend the right knee over the ankle.",
                "Stretch the arms out at shoulder height and look over the right hand.",
                "Hold for five breaths, then change sides.",
            ),
            "Strengthens legs and builds stamina.",
            ("knee",),
        ),
        Pose(
            "malasana",
            "Garland squat",
            "Malasana",
            "5 breaths",
            2,
            ("pregnancy", "bloating", "bones"),
            (
                "Stand with feet wider than hips, toes turned out.",
                "Bend the knees and lower into a squat. Sit on a block if needed.",
                "Bring palms together, elbows pressing the knees open.",
                "Keep the back long and breathe.",
            ),
            "Opens the hips and strengthens the legs.",
            ("knee",),
            "In pregnancy sit on a low stool, and skip it if your doctor has advised against squatting.",
        ),
        Pose(
            "surya_namaskar",
            "Sun salutation, slow",
            "Surya Namaskar",
            "4 slow rounds",
            6,
            ("pcos", "thyroid", "fatigue", "irregular_periods"),
            (
                "Stand tall, palms together.",
                "Breathe in and reach up; breathe out and fold forward.",
                "Step back to a plank, lower down, and lift into cobra.",
                "Push back to downward dog, step forward, and rise up.",
                "Move slowly with the breath. Rest between rounds.",
            ),
            "Warms the whole body and builds regular movement into the day.",
            ("pregnant", "period", "high_bp", "back_injury"),
        ),
        Pose(
            "shavasana",
            "Corpse pose",
            "Shavasana",
            "5 minutes",
            5,
            (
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
            ),
            (
                "Lie on your back, arms by your side, palms up.",
                "Let the feet fall open.",
                "Close your eyes and relax each part of the body from toes to head.",
                "Breathe naturally.",
            ),
            "Lets the body rest and absorb the practice.",
            (),
            "In pregnancy lie on your left side with a pillow between the knees.",
        ),
    ]
}


@dataclass(frozen=True)
class Path:
    title: str
    remedies: tuple[str, ...]
    eat: tuple[str, ...]
    limit: tuple[str, ...]
    doctor_if: tuple[str, ...]
    specialty: str = "gynaecology"
    meal_goal: str = "balanced"


PATHS: dict[str, Path] = {
    "cramps": Path(
        "Period pain",
        (
            "A warm water bottle or warm towel on the lower belly for 15 to 20 minutes.",
            "Sip warm water, or ginger or ajwain water, through the day.",
            "Rest on your side with knees bent, or with a pillow under the knees.",
            "A gentle walk often eases cramps more than lying still all day.",
        ),
        ("Green leafy vegetables and dal for iron", "Curd and sesame for calcium", "Banana, nuts and seeds"),
        ("Too much tea or coffee", "Very salty or fried food", "Cold drinks"),
        (
            "Pain stops you from daily work or school",
            "Pain is new or getting worse every month",
            "Heavy bleeding, soaking a pad every hour",
            "Pain with fever or pain during sex",
        ),
        meal_goal="cycle",
    ),
    "pcos": Path(
        "PCOS",
        (
            "Move every day: 30 to 45 minutes of yoga or brisk walking.",
            "Sleep 7 to 8 hours at regular times.",
            "Eat at fixed times and do not skip breakfast.",
            "Track your periods so the doctor can see the pattern.",
        ),
        (
            "Whole grains like jowar, bajra and brown rice",
            "Dal, chana, paneer and eggs for protein",
            "Vegetables at every meal",
            "A handful of nuts or seeds",
        ),
        ("Sugar, sweets and sugary drinks", "Maida, biscuits and fried snacks", "Large portions of white rice"),
        (
            "No period for more than 3 months",
            "Fast hair growth or hair loss",
            "Trying to conceive for over a year",
            "Very heavy or very long periods",
        ),
        specialty="endocrinology",
        meal_goal="cycle",
    ),
    "back_pain": Path(
        "Lower back pain",
        (
            "Warm compress on the back for 15 minutes.",
            "Avoid sitting for long; stand up and stretch every 30 minutes.",
            "Lift by bending the knees, not the back.",
            "Sleep on your side with a pillow between the knees.",
        ),
        ("Milk, curd or ragi for calcium", "Sunlight for vitamin D", "Plenty of water"),
        ("Long hours on a soft sofa", "Heavy lifting"),
        (
            "Pain spreads down a leg with numbness or weakness",
            "Pain after a fall",
            "Pain with fever or weight loss",
            "Trouble passing urine",
        ),
        specialty="general",
    ),
    "stress": Path(
        "Stress and worry",
        (
            "Five minutes of slow breathing, morning and night.",
            "Talk to one person you trust about how you feel.",
            "A short walk outside in daylight.",
            "Keep the phone away for the last hour before sleep.",
        ),
        ("Regular meals, no skipping", "Fruits, nuts and seeds", "Warm milk at night"),
        ("Too much tea or coffee", "Eating late at night"),
        (
            "Feeling low most days for two weeks or more",
            "Panic attacks",
            "Thoughts of hurting yourself: call 14416 now",
        ),
        specialty="mental_health",
    ),
    "sleep": Path(
        "Poor sleep",
        (
            "Sleep and wake at the same time every day.",
            "A warm bath or foot soak before bed.",
            "No screens for an hour before bed.",
            "Keep the room dark and cool.",
        ),
        ("Warm milk or a banana in the evening", "An early, light dinner"),
        ("Tea or coffee after 3 pm", "Heavy, spicy dinners"),
        ("Poor sleep for more than a month", "Loud snoring or gasping at night", "Feeling very low or anxious"),
        specialty="general",
    ),
    "fatigue": Path(
        "Tiredness",
        (
            "Rest well, but add a short walk each day.",
            "Drink 8 to 10 glasses of water.",
            "Take iron tablets only if your doctor prescribed them, with lemon water, not tea.",
        ),
        (
            "Green leafy vegetables, dal, chana and jaggery for iron",
            "Amla, lemon or guava to absorb iron",
            "Eggs, fish or paneer for protein",
        ),
        ("Tea or coffee with meals, which blocks iron", "Skipping meals"),
        (
            "Breathless on stairs or a racing heart",
            "Very pale skin or nails",
            "Heavy periods",
            "Tired for more than two weeks",
        ),
        specialty="general",
        meal_goal="iron",
    ),
    "menopause": Path(
        "Menopause changes",
        (
            "Wear light cotton layers and keep cool water nearby for hot flashes.",
            "Sleep in a cool, airy room.",
            "Weight-bearing exercise like walking and yoga to protect bones.",
            "Note your symptoms to share with your doctor.",
        ),
        ("Milk, curd, ragi and sesame for calcium", "Soy, chana and flaxseed", "Vegetables and fruit"),
        ("Spicy food and hot drinks if they trigger flashes", "Too much salt"),
        (
            "Bleeding after periods have stopped for a year",
            "Hot flashes that stop you sleeping",
            "Low mood most days",
            "Pain in bones or a fall",
        ),
        meal_goal="calcium",
    ),
    "bloating": Path(
        "Bloating and gas",
        (
            "Sip warm water with jeera or ajwain.",
            "A slow walk for 10 minutes after meals.",
            "Eat slowly and chew well.",
        ),
        ("Curd or buttermilk", "Cooked vegetables", "Small, regular meals"),
        ("Fried food and fizzy drinks", "Eating late at night", "Too many beans at once"),
        ("Bloating every day for more than three weeks", "Weight loss without trying", "Blood in stool or vomiting"),
        specialty="general",
    ),
    "irregular_periods": Path(
        "Irregular periods",
        (
            "Log every period so the pattern is clear.",
            "Keep a regular routine for sleep and meals.",
            "Manage stress with daily breathing and yoga.",
        ),
        ("Balanced meals with protein at each meal", "Iron-rich foods", "Seeds like flax and sesame"),
        ("Crash diets and skipping meals", "Sugar and processed food"),
        (
            "No period for 3 months and not pregnant",
            "Bleeding between periods",
            "Periods closer than 21 days apart",
            "Very heavy bleeding",
        ),
        meal_goal="cycle",
    ),
    "pregnancy": Path(
        "Staying well in pregnancy",
        (
            "Take the folic acid and iron your doctor prescribed.",
            "Drink plenty of water and rest on your left side.",
            "Gentle walking every day, if your doctor agrees.",
        ),
        ("Dal, eggs, milk and paneer for protein", "Green leafy vegetables for iron and folate", "Fruits every day"),
        ("Raw or undercooked meat and eggs", "Alcohol and tobacco", "Too much tea or coffee"),
        ("Bleeding or fluid leaking", "Severe headache or blurred vision", "Baby moving less", "Fever or severe pain"),
        specialty="obstetrics",
        meal_goal="pregnancy",
    ),
    "bones": Path(
        "Strong bones",
        (
            "15 minutes of morning sunlight for vitamin D.",
            "Walk and do weight-bearing yoga most days.",
            "Make the home safe from falls: good light, dry floors.",
        ),
        ("Milk, curd, ragi, sesame and green vegetables for calcium", "Dal and eggs for protein"),
        ("Too much salt and fizzy drinks", "Smoking"),
        ("Back pain after a small fall", "Losing height or a bent back", "A parent who broke a hip"),
        specialty="general",
        meal_goal="calcium",
    ),
    "thyroid": Path(
        "Thyroid care",
        (
            "Take thyroid medicine, if prescribed, on an empty stomach at the same time daily.",
            "Get your thyroid test repeated when the doctor says.",
            "Move daily and sleep well.",
        ),
        ("Iodised salt", "Dal, eggs and paneer", "Fruits and vegetables"),
        ("Soy or calcium tablets within 4 hours of thyroid medicine",),
        (
            "Fast weight change",
            "Racing heart or feeling cold all the time",
            "Swelling in the neck",
            "Periods changing a lot",
        ),
        specialty="endocrinology",
    ),
}


def conditions(user: dict, on_period: bool = False) -> set[Condition]:
    found: set[Condition] = set()
    if user.get("pregnant"):
        found.add("pregnant")
    if on_period:
        found.add("period")
    return found


def routine(concern: Concern, minutes: int = 30, avoid: set[Condition] | None = None) -> list[dict]:
    avoid = avoid or set()
    allowed = [p for p in POSES.values() if concern in p.helps and not avoid & set(p.avoid)]
    opening = [p for p in allowed if p.id in {"anulom_vilom", "bhramari"}][:1]
    closing = [POSES["shavasana"]]
    main = [p for p in allowed if p not in opening and p.id != "shavasana"]
    picked, used = [], sum(p.minutes for p in opening + closing)
    for pose in main:
        if used + pose.minutes > minutes:
            continue
        picked.append(pose)
        used += pose.minutes
    sequence = opening + picked + closing
    return [
        {
            "id": p.id,
            "name": p.name,
            "sanskrit": p.sanskrit,
            "hold": p.hold,
            "minutes": p.minutes,
            "steps": list(p.steps),
            "benefit": p.benefit,
            "caution": p.caution or None,
        }
        for p in sequence
    ]


def skipped(concern: Concern, avoid: set[Condition]) -> list[str]:
    return [p.name for p in POSES.values() if concern in p.helps and avoid & set(p.avoid)]


def care_path(concern: Concern, user: dict, minutes: int = 30, on_period: bool = False) -> dict:
    path = PATHS[concern]
    avoid = conditions(user, on_period)
    poses = routine(concern, minutes, avoid)
    return {
        "concern": concern,
        "title": path.title,
        "remedies": list(path.remedies),
        "eat": list(path.eat),
        "limit": list(path.limit),
        "yoga": {
            "minutes": sum(p["minutes"] for p in poses),
            "poses": poses,
            "skipped": skipped(concern, avoid),
            "why_skipped": "pregnancy" if "pregnant" in avoid else "your period" if "period" in avoid else None,
        },
        "doctor_if": list(path.doctor_if),
        "specialty": path.specialty,
        "meal_goal": path.meal_goal,
    }
