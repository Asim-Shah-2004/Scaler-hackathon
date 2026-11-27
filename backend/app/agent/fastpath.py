import re

YES = {
    "haan",
    "ha",
    "haa",
    "han",
    "haanji",
    "haan ji",
    "ji",
    "ji haan",
    "yes",
    "yeah",
    "yep",
    "ok",
    "okay",
    "theek hai",
    "thik hai",
    "theek",
    "sure",
    "confirm",
    "kar do",
    "karo",
    "haan kar do",
    "ho",
    "hoy",
    "हाँ",
    "हां",
    "हा",
    "जी",
    "हाँ जी",
    "हां जी",
    "जी हाँ",
    "ठीक है",
    "ओके",
    "कर दो",
    "करो",
    "हाँ कर दो",
    "हो",
    "होय",
}
NO = {
    "nahi",
    "nahin",
    "na",
    "no",
    "nope",
    "cancel",
    "mat karo",
    "rehne do",
    "nako",
    "नहीं",
    "नही",
    "ना",
    "मत करो",
    "रहने दो",
    "कैंसल",
    "नको",
}
REPLIES = {
    "hi-IN": {"yes": "ठीक है, हो गया।", "no": "ठीक है, मैंने इसे रद्द कर दिया।"},
    "en-IN": {"yes": "Done, I have saved it.", "no": "Okay, I have cancelled it."},
    "mr-IN": {"yes": "ठीक आहे, झालं.", "no": "ठीक आहे, रद्द केलं."},
}


def normalize(text: str) -> str:
    return re.sub(r"[^\w\s\u0900-\u0963\u0966-\u097f]", " ", text.lower()).strip()


def intent(text: str, language: str) -> str | None:
    if language not in REPLIES:
        return None
    cleaned = " ".join(normalize(text).split())
    if not cleaned or len(cleaned.split()) > 3:
        return None
    if cleaned in YES:
        return "yes"
    if cleaned in NO:
        return "no"
    return None


def reply(kind: str, language: str) -> str:
    return REPLIES[language][kind]
