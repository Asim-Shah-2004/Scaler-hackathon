import re
from dataclasses import dataclass

HELPLINES = {
    "ambulance": {"number": "108", "label": "Ambulance 108"},
    "pregnancy_transport": {"number": "102", "label": "Mother & child transport 102"},
    "emergency": {"number": "112", "label": "Emergency 112"},
    "mental_health": {"number": "14416", "label": "Tele-MANAS 14416"},
    "women_helpline": {"number": "181", "label": "Women helpline 181"},
}


@dataclass(frozen=True)
class RedFlag:
    kind: str
    reason: str
    helplines: tuple[str, ...]
    patterns: tuple[str, ...]


RED_FLAGS = (
    RedFlag(
        "self_harm",
        "Thoughts of self-harm",
        ("mental_health", "emergency"),
        (
            r"suicid",
            r"kill myself",
            r"end my life",
            r"(?:don'?t|do not|no longer) want to (?:live|be alive|wake up)",
            r"hurt myself",
            r"better off dead",
            r"want to die",
            r"khud ?kushi",
            r"aatmahatya",
            r"आत्महत्या",
            r"खुदकुशी",
            r"mar ?jana chahti",
            r"मर जाना",
            r"jeena nahi",
            r"जीना नहीं",
            r"जीने का मन नहीं",
        ),
    ),
    RedFlag(
        "violence",
        "Unsafe at home",
        ("women_helpline", "emergency"),
        (
            r"beats me",
            r"hits me",
            r"maar(ta|te) h",
            r"peet(ta|te)",
            r"मारता",
            r"मारते",
            r"पीटता",
            r"पीटते",
            r"domestic violence",
        ),
    ),
    RedFlag(
        "heavy_bleeding",
        "Very heavy bleeding",
        ("ambulance", "pregnancy_transport"),
        (
            r"heavy bleeding",
            r"bleeding (won'?t|not) stop",
            r"bahut (zyada )?khoon",
            r"बहुत (ज़्यादा |ज्यादा )?खून",
            r"khoon ruk",
            r"खून रुक",
            r"soaking .*pad",
        ),
    ),
    RedFlag(
        "collapse",
        "Fainting, fits or loss of consciousness",
        ("ambulance", "emergency"),
        (
            r"faint",
            r"unconscious",
            r"behosh",
            r"बेहोश",
            r"seizure",
            r"\bfits\b",
            r"daura pad",
            r"दौरा",
        ),
    ),
    RedFlag(
        "pregnancy_danger",
        "Danger sign in pregnancy",
        ("pregnancy_transport", "ambulance"),
        (
            r"pregnan.*(bleed|khoon|pain|dard)",
            r"(bleed|khoon|खून).*(pregnan|garbh|गर्भ)",
            r"baby (not|isn'?t) moving",
            r"bachcha hil nahi",
            r"बच्चा हिल नहीं",
            r"पानी (की थैली )?फट",
        ),
    ),
)

_COMPILED = [(flag, re.compile("|".join(flag.patterns), re.IGNORECASE)) for flag in RED_FLAGS]


def detect(text: str) -> RedFlag | None:
    return next((flag for flag, pattern in _COMPILED if pattern.search(text or "")), None)


def helplines(keys: tuple[str, ...] | list[str]) -> list[dict[str, str]]:
    return [HELPLINES[key] for key in keys if key in HELPLINES]
