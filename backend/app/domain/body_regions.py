import re

from app.agent.actions import BodyRegion

WORDS: list[tuple[BodyRegion, str]] = [
    ("head", r"head|migraine|dizz|सिर|चक्कर"),
    ("neck", r"neck|throat|thyroid|गला|गर्दन"),
    ("chest", r"chest|breast|nipple|heart|breath|छाती|स्तन|सीना"),
    ("lower_back", r"lower back|back pain|backache|कमर"),
    ("upper_back", r"upper back|shoulder blade|पीठ"),
    ("pelvis", r"pelvi|vagina|discharge|bleeding|spotting|period|cramp|urine|urinat|bladder|पेशाब|योनि|पीरियड|माहवारी"),
    ("lower_abdomen", r"lower (?:belly|abdomen|stomach)|belly|uterus|ovar|पेट के नीचे|पेडू"),
    ("upper_abdomen", r"stomach|acidity|gas|nausea|vomit|abdomen|पेट|उल्टी"),
    ("leg", r"\bleg|knee|foot|feet|ankle|swelling in (?:my )?(?:legs|feet)|पैर|घुटन"),
    ("arm", r"\barm|hand|wrist|elbow|हाथ"),
]


def guess(text: str) -> BodyRegion | None:
    for region, pattern in WORDS:
        if re.search(pattern, text, re.I):
            return region
    return None
