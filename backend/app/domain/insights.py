import re
from typing import Literal

InsightTopic = Literal[
    "anaemia", "pcos", "infertility", "uti", "breast", "cervical", "menopause", "bones", "mental", "hygiene"
]


def _stat(value: str, label: str, share: int, source: str, url: str) -> dict[str, object]:
    return {"value": value, "label": label, "share": share, "source": source, "url": url}


def _step(label: str, say: str) -> dict[str, str]:
    return {"label": label, "say": say}


TOPICS: dict[str, dict[str, object]] = {
    "anaemia": {
        "title": "Anaemia",
        "line": "Low haemoglobin leaves her tired, breathless and dizzy. It is common, and very treatable.",
        "stats": [
            _stat(
                "57%",
                "of women aged 15 to 49 in India are anaemic",
                57,
                "NFHS-5, 2019-21",
                "https://rchiips.org/nfhs/NFHS-5_FCTS/India.pdf",
            ),
            _stat(
                "59%", "of girls aged 15 to 19", 59, "NFHS-5, 2019-21", "https://rchiips.org/nfhs/NFHS-5_FCTS/India.pdf"
            ),
            _stat("52%", "of pregnant women", 52, "NFHS-5, 2019-21", "https://rchiips.org/nfhs/NFHS-5_FCTS/India.pdf"),
        ],
        "asks": [
            "Why am I always tired even after sleeping?",
            "Which foods raise haemoglobin fastest?",
            "Iron tablets upset my stomach. What can I do?",
            "Is heavy bleeding making it worse?",
        ],
        "signs": ["Breathless on stairs", "Fast heartbeat", "Pale nails or eyelids", "Heavy periods"],
        "steps": [
            _step("Iron reminder at 9 pm", "Remind me to take iron every night at nine"),
            _step("Iron-rich meal plan", "Make me a meal plan with more iron"),
            _step("Book a blood test", "Book me a haemoglobin blood test"),
        ],
    },
    "pcos": {
        "title": "PCOS",
        "line": "A hormone condition behind irregular periods, acne, hair growth and weight gain. Manageable.",
        "stats": [
            _stat(
                "1 in 10",
                "Indian women have PCOS (11%)",
                11,
                "Meta-analysis, Cureus 2022",
                "https://pmc.ncbi.nlm.nih.gov/articles/PMC9826643/",
            ),
            _stat(
                "70%",
                "of women with PCOS worldwide are undiagnosed",
                70,
                "WHO",
                "https://www.who.int/news-room/fact-sheets/detail/polycystic-ovary-syndrome",
            ),
        ],
        "asks": [
            "My periods come every 40 to 60 days. Is that PCOS?",
            "Can I get pregnant with PCOS?",
            "Which diet helps PCOS?",
            "Why is there hair on my chin?",
        ],
        "signs": ["Cycles longer than 35 days", "Very heavy or missed periods", "Sudden weight gain", "Severe acne"],
        "steps": [
            _step("Track my cycle", "Show my cycle calendar"),
            _step("Find a gynaecologist", "Find a gynaecologist near me"),
            _step("Note it for my care team", "Note irregular periods as a concern for my care team"),
        ],
    },
    "infertility": {
        "title": "Trying to conceive",
        "line": "Not getting pregnant after a year of trying is common, and help exists for both partners.",
        "stats": [
            _stat(
                "1 in 6",
                "people face infertility in their lifetime",
                17,
                "WHO, 2023",
                "https://www.who.int/news/item/04-04-2023-1-in-6-people-globally-affected-by-infertility",
            )
        ],
        "asks": [
            "When are my fertile days?",
            "How long should we try before seeing a doctor?",
            "Should my husband get tested too?",
            "Does PCOS cause infertility?",
        ],
        "signs": ["Over a year of trying", "Over 35 and six months of trying", "No periods", "Very painful periods"],
        "steps": [
            _step("Show fertile days", "Show my cycle calendar"),
            _step("Find a fertility clinic", "Find a fertility clinic near me"),
            _step("Note it for my care team", "Note trying to conceive as a concern for my care team"),
        ],
    },
    "uti": {
        "title": "Urine infections",
        "line": "Burning or frequent urination is usually a treatable infection. Untreated, it can reach the kidneys.",
        "stats": [
            _stat(
                "1 in 2",
                "women get a urine infection at least once",
                50,
                "Ther Adv Urol, 2019",
                "https://pubmed.ncbi.nlm.nih.gov/31105774/",
            )
        ],
        "asks": [
            "It burns when I pass urine. What should I do?",
            "Why does it keep coming back?",
            "Is it safe in pregnancy?",
            "How much water should I drink?",
        ],
        "signs": ["Fever or back pain", "Blood in urine", "Pregnant with symptoms", "Burning over two days"],
        "steps": [
            _step("Water reminders", "Remind me to drink water at ten, one and four"),
            _step("Book a urine test", "Book me a urine test"),
            _step("Note my symptoms", "Note burning urination as a concern for my care team"),
        ],
    },
    "breast": {
        "title": "Breast health",
        "line": "Breast cancer is the most common cancer in Indian women. Found early, it is very often curable.",
        "stats": [
            _stat(
                "#1",
                "cancer among women in India",
                100,
                "ICMR-NCRP, 2020",
                "https://ncdirindia.org/All_Reports/Report_2020/default.aspx",
            ),
            _stat(
                "0.9%",
                "of women aged 30 to 49 have had a breast exam",
                1,
                "NFHS-5, 2019-21",
                "https://pmc.ncbi.nlm.nih.gov/articles/PMC11610822/",
            ),
        ],
        "asks": [
            "I found a lump. Is it cancer?",
            "How do I check my breasts at home?",
            "Is pain in the breast a bad sign?",
            "When should I get a mammogram?",
        ],
        "signs": ["A new lump", "Nipple discharge or blood", "Skin dimpling", "Change in shape"],
        "steps": [
            _step("Self-check reminder", "Remind me to do a breast self check tomorrow at nine"),
            _step("Book a breast exam", "Book me a breast examination"),
            _step("Note it for my care team", "Note a breast lump as a concern for my care team"),
        ],
    },
    "cervical": {
        "title": "Cervical cancer",
        "line": "Almost fully preventable with the HPV vaccine and a simple screening test every five years.",
        "stats": [
            _stat(
                "#2",
                "cancer among women in India",
                100,
                "ICMR-NCRP, 2020",
                "https://ncdirindia.org/All_Reports/Report_2020/default.aspx",
            ),
            _stat(
                "1.9%",
                "of women aged 30 to 49 were ever screened",
                2,
                "NFHS-5, 2019-21",
                "https://pmc.ncbi.nlm.nih.gov/articles/PMC11610822/",
            ),
        ],
        "asks": [
            "What is a Pap or VIA test? Does it hurt?",
            "Should my daughter get the HPV vaccine?",
            "Is bleeding after sex normal?",
            "Where can I get screened for free?",
        ],
        "signs": ["Bleeding after sex", "Bleeding after menopause", "Smelly discharge", "Pelvic pain"],
        "steps": [
            _step("Book a screening", "Book me a cervical cancer screening"),
            _step("Free schemes", "Which schemes can I get?"),
            _step("Find a gynaecologist", "Find a gynaecologist near me"),
        ],
    },
    "menopause": {
        "title": "Menopause",
        "line": "When periods stop for a year. Hot flashes, poor sleep and mood changes are common, and treatable.",
        "stats": [
            _stat(
                "46",
                "average age of menopause in India, about 5 years earlier than the West",
                46,
                "Indian Menopause Society",
                "https://doaj.org/article/2505290e8dbd4246b7c86240a31ad0d8",
            ),
            _stat(
                "7 years",
                "is how long hot flashes and night sweats usually last",
                58,
                "SWAN study, JAMA 2015",
                "https://pubmed.ncbi.nlm.nih.gov/25686030/",
            ),
        ],
        "asks": [
            "Are these hot flashes menopause?",
            "Why can't I sleep at night anymore?",
            "Do I need calcium now?",
            "Is bleeding after menopause normal?",
        ],
        "signs": [
            "Bleeding after a year without periods",
            "Severe mood changes",
            "Bone pain",
            "Heavy irregular bleeding",
        ],
        "steps": [
            _step("Log my symptoms", "Open my cycle diary"),
            _step("Calcium reminder", "Remind me to take calcium every morning at eight"),
            _step("Book a check-up", "Book me a menopause check-up"),
        ],
    },
    "bones": {
        "title": "Bone health",
        "line": "Bones thin quietly after menopause. Calcium, vitamin D, walking and a bone test protect her.",
        "stats": [
            _stat(
                "1 in 3",
                "women over 50 will break a bone from osteoporosis",
                33,
                "IOF",
                "https://www.osteoporosis.foundation/facts-statistics",
            )
        ],
        "asks": [
            "Why do my knees and back ache?",
            "Do I need a bone density test?",
            "How much calcium do I need?",
            "Is sunlight enough for vitamin D?",
        ],
        "signs": [
            "Back pain with loss of height",
            "A fracture after a small fall",
            "Early menopause",
            "Long steroid use",
        ],
        "steps": [
            _step("Book a bone test", "Book me a bone density test"),
            _step("Calcium-rich meals", "Make me a meal plan with more calcium"),
            _step("Walk reminder", "Remind me to walk every evening at six"),
        ],
    },
    "mental": {
        "title": "Mental health",
        "line": "Low mood, worry and poor sleep are health problems too. Talking helps, and so does care.",
        "stats": [
            _stat(
                "22%",
                "of new mothers in India have postpartum depression",
                22,
                "Bulletin of WHO, 2017",
                "https://pmc.ncbi.nlm.nih.gov/articles/PMC5689195/",
            ),
            _stat(
                "85%",
                "of people with common mental disorders get no treatment",
                85,
                "NMHS 2015-16",
                "https://indianmhs.nimhans.ac.in/phase1/Docs/Summary.pdf",
            ),
        ],
        "asks": [
            "Why do I feel low all the time?",
            "I can't sleep. What can I do tonight?",
            "Is it normal to cry after having a baby?",
            "Who can I talk to without my family knowing?",
        ],
        "signs": ["Low for over two weeks", "Not eating or sleeping", "Thoughts of self-harm", "Panic attacks"],
        "steps": [
            _step("Ask for a call back", "Ask my care team to call me back"),
            _step("Find a counsellor", "Find a mental health doctor near me"),
            _step("Turn on discreet mode", "Turn on discreet mode"),
        ],
    },
    "hygiene": {
        "title": "Periods and hygiene",
        "line": "Clean pads or cups, changed often, prevent infections. Free and low-cost options exist.",
        "stats": [
            _stat(
                "77%",
                "of women aged 15 to 24 use a hygienic period method",
                77,
                "NFHS-5, 2019-21",
                "https://rchiips.org/nfhs/NFHS-5_FCTS/India.pdf",
            )
        ],
        "asks": [
            "How often should I change a pad?",
            "Are menstrual cups safe?",
            "Where do I get free pads?",
            "Why do I get rashes during periods?",
        ],
        "signs": ["Itching or rash", "Smelly discharge", "Fever during periods", "Very heavy bleeding"],
        "steps": [
            _step("Free schemes", "Which schemes can I get?"),
            _step("Track my period", "Show my cycle calendar"),
            _step("Pad change reminder", "Remind me to change my pad at ten, two and six"),
        ],
    },
}

WORDS: list[tuple[str, str]] = [
    ("anaemia", r"an(a)?emi[ac]|haemoglobin|hemoglobin|low iron|खून की कमी"),
    ("pcos", r"\bpco[sd]\b|polycystic"),
    ("infertility", r"infertil|conceive|getting pregnant|fertility"),
    ("uti", r"\buti\b|urine infection|urinary|burning urin"),
    ("cervical", r"cervi[xc]|\bhpv\b|pap smear"),
    ("breast", r"breast"),
    ("menopause", r"menopaus|hot flash"),
    ("bones", r"\bbones?\b|osteopor|calcium"),
    ("mental", r"mental health|depress|anxiety|stress|feeling low"),
    ("hygiene", r"hygiene|sanitary|\bpads?\b|menstrual cup"),
]
ASK = re.compile(
    r"\b(tell me (?:about|more)|facts?|numbers|stats|statistics|how common|insights?|show me (?:about|info)|"
    r"explain|learn about|everything about|what (?:is|are))\b",
    re.I,
)
NOT_INSIGHT = re.compile(r"\b(3d|model|anatomy|lesson|organ|book|remind|near me|find)\b", re.I)


def topic_in(text: str) -> str | None:
    return next((key for key, pattern in WORDS if re.search(pattern, text, re.I)), None)


def detect(text: str) -> str | None:
    if not ASK.search(text) or NOT_INSIGHT.search(text):
        return None
    return topic_in(text)


def card(topic: str) -> dict[str, object]:
    return {"topic": topic, **TOPICS[topic]}
