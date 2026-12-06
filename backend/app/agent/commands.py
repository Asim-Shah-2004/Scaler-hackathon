import re
from datetime import timedelta

from app.agent import actions as act
from app.core.clock import today
from app.voice.languages import LANGUAGES

VERBS = (
    r"\b(open|show|go( back)? to|take me( to)?|switch to|change( it)? to|set|turn|start|close|stop|end|launch|see)\b",
    r"\b(kholo|khol do|dikhao|dikhaiye|dikha do|chalo|le chalo|jao|badlo|badal do|kar do|karo|band karo|chalu karo)\b",
    r"खोलो|खोल दो|खोलिए|दिखाओ|दिखाइए|दिखा दो|ले चलो|चलो|जाओ|बदलो|बदल दो|कर दो|करो|बंद करो|चालू करो|उघडा|दाखवा",
)
VERB = re.compile("|".join(VERBS), re.IGNORECASE)

SCREENS: dict[str, str] = {
    "visits": r"visits?|appointments?|अपॉइंटमेंट|विज़िट|विजिट|मुलाकात",
    "reminders": r"reminders?|रिमाइंडर|याद दिलान",
    "cycle": r"cycle|period (tracker|calendar)|साइकिल|पीरियड (कैलेंडर|ट्रैकर)|माहवारी कैलेंडर",
    "care": r"care team|coordinator updates|updates|केयर टीम|अपडेट",
    "clinics": r"clinics?|hospitals? near|nearby hospital|क्लिनिक|पास के अस्पताल|नज़दीकी अस्पताल",
    "profile": r"profile|settings|प्रोफ़ाइल|प्रोफाइल|सेटिंग",
    "chat": r"\bchat\b|typing|चैट",
    "workspace": r"care canvas|care workspace|केयर कैनवस",
    "home": r"\bhome\b|main screen|होम|मुख्य",
}
SCREEN_PATTERNS = {screen: re.compile(pattern, re.IGNORECASE) for screen, pattern in SCREENS.items()}
PERIOD = re.compile(r"\b(?:periods?|menstrual|cycle)\b|पीरियड|माहवारी|मासिक", re.I)
LOG = re.compile(r"\b(?:log|entry|record)\b|दर्ज|लॉग", re.I)
LOG_GUIDE = re.compile(r"\b(?:open|show|take me|new entry|how|guide)\b|खोल|दिखा|कैसे", re.I)
LOG_TARGET = re.compile(r"\b(?:open|show(?: me)?|take me to)\s+(?:the\s+)?(?:page|form|log|entry)\b", re.I)
LOG_REFERENCE = re.compile(r"\b(?:log|entry|record)(?:\s+(?:a new one|one|it))?\s*[.!?]*$", re.I)


def period_log_request(text: str, screen: str, last_reply: str = "") -> bool:
    if not LOG_GUIDE.search(text):
        return False
    if re.search(r"\b(?:daily log|diary|journal)\b|डायरी", text, re.I):
        return False
    if not (LOG.search(text) or LOG_TARGET.search(text)):
        return False
    if _screen(text) and not PERIOD.search(text):
        return False
    refers_to_offer = LOG_TARGET.search(text) or LOG_REFERENCE.search(text)
    return bool(
        PERIOD.search(text)
        or screen == "cycle"
        or (refers_to_offer and PERIOD.search(last_reply) and LOG.search(last_reply))
    )


def cycle_action(text: str, on_cycle: bool) -> act.OpenCycleView | None:
    words = text.strip().lower().rstrip(".?!।")
    if words in {"my period is late", "my period hasn't come", "मेरा पीरियड देर से है", "मेरा पीरियड नहीं आया"}:
        return act.OpenCycleView(type="open_cycle_view", panel="checkin", day=today().isoformat())
    if re.fullmatch(r"(?:open|show(?: me)?) (?:the |my )?(?:pregnancy (?:view|tracker|journey)|pregnancy)", words):
        return act.OpenCycleView(type="open_cycle_view", panel="pregnancy")
    if re.fullmatch(r"(?:open|show(?: me)?) (?:the |my )?(?:symptom check.in|health check.in|check.in)", words):
        return act.OpenCycleView(type="open_cycle_view", panel="checkin")
    if on_cycle:
        if words in {"next month", "previous month", "last month", "अगला महीना", "पिछला महीना"}:
            direction = "next" if words in {"next month", "अगला महीना"} else "previous"
            return act.OpenCycleView(type="open_cycle_view", month=direction)
        if words in {"today", "show today", "yesterday", "show yesterday", "आज", "बीता कल"}:
            day = today() - timedelta(days=int(words in {"yesterday", "show yesterday", "बीता कल"}))
            return act.OpenCycleView(type="open_cycle_view", day=day.isoformat())
    if not VERB.search(text) or not (on_cycle or PERIOD.search(text)):
        return None
    if re.search(r"\b(?:diary|journal|daily log)\b|डायरी", text, re.I):
        return act.OpenCycleView(type="open_cycle_view", panel="diary")
    if re.search(r"\b(?:patterns|stats|insights|cycle history)\b|आंकड़े|पैटर्न", text, re.I):
        return act.OpenCycleView(type="open_cycle_view", panel="patterns")
    if re.search(r"\bcalendar\b|कैलेंडर", text, re.I):
        return act.OpenCycleView(type="open_cycle_view")
    return None


LANGUAGE_NAMES: dict[str, str] = {
    "hi-IN": r"hindi|हिंदी|हिन्दी",
    "en-IN": r"english|अंग्रेज़ी|अंग्रेजी|इंग्लिश",
    "mr-IN": r"marathi|मराठी",
    "bn-IN": r"bengali|bangla|বাংলা|बंगाली|बांग्ला",
    "ta-IN": r"tamil|தமிழ்|तमिल",
    "te-IN": r"telugu|తెలుగు|तेलुगु",
    "kn-IN": r"kannada|ಕನ್ನಡ|कन्नड़|कन्नड",
    "ml-IN": r"malayalam|മലയാളം|मलयालम",
    "gu-IN": r"gujarati|ગુજરાતી|गुजराती",
    "pa-IN": r"punjabi|ਪੰਜਾਬੀ|पंजाबी",
    "od-IN": r"odia|oriya|ଓଡ଼ିଆ|ओड़िया|उड़िया",
}
LANGUAGE_PATTERNS = {code: re.compile(pattern, re.IGNORECASE) for code, pattern in LANGUAGE_NAMES.items()}
LANGUAGE_CUE = re.compile(
    r"language|bhasha|भाषा|switch|change|speak|talk|baat|बात|बोलो|बोलिए|में|mein|me\b|app",
    re.IGNORECASE,
)
DISCREET = re.compile(r"discreet|private mode|privacy mode|डिस्क्रीट|प्राइवेट मोड|छुपा", re.IGNORECASE)
OFF = re.compile(r"\b(off|disable|band|stop)\b|बंद|हटा", re.IGNORECASE)
TOUR = re.compile(r"\btour\b|guide me|टूर|गाइड", re.IGNORECASE)
END = re.compile(r"\b(bye|goodbye|end (the )?(call|conversation)|stop listening)\b|बाय|अलविदा|बात खत्म", re.IGNORECASE)
BODY_MAP = re.compile(r"\bbody map\b|बॉडी मैप|शरीर का नक्शा", re.IGNORECASE)
UPLOAD = re.compile(
    r"\b(upload|attach|scan)\b.*\b(prescription|report|bill|document|photo)\b|(?:रिपोर्ट|पर्ची|बिल).*अपलोड", re.I
)
RESEARCH = re.compile(r"\b(open|show|start|teach me)\b.*\b(research|sources|lessons?|anatomy)\b|स्रोत दिखाओ", re.I)
LESSON_TOPICS: tuple[tuple[act.LessonTopic, str], ...] = (
    ("fibroids", r"fibroids?|फाइब्रॉइड"),
    ("pcos", r"pcos|pcod|पीसीओएस"),
    ("anaemia", r"an[ae]emia|ha?emoglobin|एनीमिया"),
    ("endometriosis", r"endometriosis|एंडोमेट्रियोसिस"),
    ("menopause", r"menopause|रजोनिवृत्ति"),
    ("cycle", r"menstrual cycle|मासिक चक्र"),
    ("pelvis", r"pelvi[sc]|श्रोणि"),
    ("urinary", r"urinary tract|मूत्र मार्ग"),
    ("pregnancy", r"placenta|प्लेसेंटा"),
    ("breast", r"breast ducts|mammary|स्तन नली"),
    ("screening", r"cervix|cervical screening|गर्भाशय ग्रीवा"),
)
PROVIDER_REQUEST = re.compile(
    r"\b(find(?! out\b)|look up|search for|show me|locate|need|recommend|research)\b|ढूंढो|ढूँढो|खोजो|दिखाओ|चाहिए", re.I
)
PROVIDER_SPECIALTIES: tuple[tuple[act.Specialty, str], ...] = (
    ("gynaecology", r"\b(?:gyn(?:ae|e)col(?:og\w*)?|ob.?gyn\w*)\b|स्त्री रोग"),
    ("obstetrics", r"\b(?:obstetric\w*|maternity clinics?)\b|प्रसूति"),
    ("endocrinology", r"\bendocrinolog\w*\b"),
    ("fertility", r"\b(?:fertility specialists?|fertility clinics?|ivf clinics?)\b"),
    ("mental_health", r"\b(?:psychiatris\w*|psycholog\w*|therapists?)\b"),
    ("nutrition", r"\b(?:nutritionists?|dietitians?)\b"),
    ("general", r"\b(?:doctors?|physicians?|clinics?|hospitals?)\b|डॉक्टर|क्लिनिक|अस्पताल"),
)
PROVIDER_CITY = re.compile(r"\b(?:in|near|around)\s+([^,.!?।]+)$", re.I)
LOCAL_REFERENCE = re.compile(
    r"\b(?:me|here|my area|my city|my location|my place|my current location|this area)\b", re.I
)
SUMMARY = re.compile(r"\b(open|show)\b.*\b(care|health|visit|doctor) summary\b|स्वास्थ्य सारांश दिखाओ", re.I)
BODY_EDIT: dict[str, str] = {
    "up": r"(?:a little )?(?:higher|up)|थोड़ा ऊपर",
    "down": r"(?:a little )?(?:lower|down)|थोड़ा नीचे",
    "left": r"(?:a little )?(?:to the )?left|थोड़ा बाएँ",
    "right": r"(?:a little )?(?:to the )?right|थोड़ा दाएँ",
    "undo": r"undo(?: that| marker)?|वापस लो",
    "redo": r"redo(?: that| marker)?|फिर से करो",
    "zoom_in": r"(?:please )?zoom in|ज़ूम इन|बड़ा करो",
    "zoom_out": r"(?:please )?zoom out|ज़ूम आउट|छोटा करो",
}


def body_edit(text: str) -> act.EditBodyMap | None:
    words = text.strip().rstrip(".!?।")
    for operation, pattern in BODY_EDIT.items():
        if re.fullmatch(pattern, words, re.I):
            return act.EditBodyMap(type="edit_body_map", operation=operation)  # type: ignore[arg-type]
    return None


UNDO = re.compile(
    r"\bundo\b|\b(cancel|remove|delete) (that|it|this)\b|wapas le|hata do|cancel kar do|वापस ले|हटा दो|रद्द कर",
    re.IGNORECASE,
)


def _language(text: str) -> act.Action | None:
    if not LANGUAGE_CUE.search(text):
        return None
    for code, pattern in LANGUAGE_PATTERNS.items():
        if pattern.search(text) and code in LANGUAGES:
            return act.SetLanguage(type="set_language", language=code)
    return None


def _screen(text: str) -> act.Action | None:
    if not VERB.search(text):
        return None
    for screen, pattern in SCREEN_PATTERNS.items():
        if pattern.search(text):
            return act.Navigate(type="navigate", screen=screen)  # type: ignore[arg-type]
    return None


def _providers(text: str) -> act.FindProviders | None:
    if not PROVIDER_REQUEST.search(text):
        return None
    for specialty, pattern in PROVIDER_SPECIALTIES:
        if re.search(pattern, text, re.I):
            location = PROVIDER_CITY.search(text.rstrip(" .!?।"))
            city = re.sub(r"\s+please$", "", location[1], flags=re.I).strip() if location else ""
            return act.FindProviders(
                type="find_providers",
                specialty=specialty,
                city=city if 2 <= len(city) <= 75 and not LOCAL_REFERENCE.search(city) else None,
            )
    return None


def lesson_action(text: str) -> act.OpenResearch | None:
    if not (RESEARCH.search(text) or re.search(r"\b(?:lesson|teach me about)\b", text, re.I)):
        return None
    topic = next((topic for topic, pattern in LESSON_TOPICS if re.search(pattern, text, re.I)), None)
    return act.OpenResearch(type="open_research", topic=topic)


def workspace_action(text: str, panel: act.WorkspacePanel | None) -> act.Action | None:
    if panel == "body":
        return body_edit(text)
    words = text.strip().rstrip(".!?।").lower()
    if panel == "research":
        controls: dict[str, act.OpenResearch] = {
            phrase: act.OpenResearch(type="open_research", step=step)
            for phrases, step in (
                (("open the model", "open the 3d model", "explore in 3d", "मॉडल खोलो"), "open"),
                (("rotate", "rotate the model", "turn it", "मॉडल घुमाओ"), "rotate"),
                (("zoom in", "बड़ा करो"), "zoom_in"),
                (("zoom out", "छोटा करो"), "zoom_out"),
                (("show me on the model", "mark it", "मॉडल पर दिखाओ"), "mark"),
                (("show me the bladder", "circle the bladder", "मूत्राशय दिखाओ"), "mark_bladder"),
                (("show me the uterus", "circle the uterus", "गर्भाशय दिखाओ"), "mark_uterus"),
                (("show me the ovaries", "circle the ovaries", "अंडाशय दिखाओ"), "mark_ovaries"),
            )
            for phrase in phrases
        }
        if control := controls.get(words):
            return control
        if words in {"next", "next step", "next model", "next view", "आगे", "अगला"}:
            return act.OpenResearch(type="open_research", step="next")
        if words in {"previous", "previous step", "previous model", "previous view", "पीछे", "पिछला"}:
            return act.OpenResearch(type="open_research", step="previous")
        if words in {"read this", "read it", "read aloud", "पढ़कर सुनाओ"}:
            return act.OpenResearch(type="open_research", step="read")
    if panel == "providers":
        match = re.fullmatch(
            r"(?:open|show)(?: me)? (?:the )?(?:(first|second|third) )?(?:doctor|clinic|listing|details?)", words
        )
        if match:
            return act.OpenProviderDetails(
                type="open_provider_details", index={"first": 0, "second": 1, "third": 2}.get(match[1], -1)
            )
    return None


def detect(text: str) -> list[act.Action]:
    if len(text.split()) > 14:
        return []
    found: list[act.Action] = []
    if UNDO.search(text):
        return [act.UndoLast(type="undo_last")]
    language = _language(text)
    if language:
        found.append(language)
    if DISCREET.search(text):
        found.append(act.SetDiscreet(type="set_discreet", on=not OFF.search(text)))
    elif TOUR.search(text) and VERB.search(text):
        found.append(act.StartTour(type="start_tour"))
    elif END.search(text):
        found.append(act.EndConversation(type="end_conversation"))
    elif BODY_MAP.search(text) and VERB.search(text):
        found.append(act.ShowBodyMap(type="show_body_map"))
    elif UPLOAD.search(text):
        found.append(act.OpenDocumentReview(type="open_document_review"))
    elif SUMMARY.search(text):
        found.append(act.OpenCareSummary(type="open_care_summary"))
    elif providers := _providers(text):
        found.append(providers)
    elif lesson := lesson_action(text):
        found.append(lesson)
    elif not language:
        screen = _screen(text)
        if screen:
            found.append(screen)
    return found
