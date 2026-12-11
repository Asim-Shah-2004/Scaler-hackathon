import re
from datetime import date, timedelta

from app.agent import actions as act
from app.agent import fastpath
from app.core.clock import today
from app.domain import insights
from app.voice.languages import LANGUAGES

VERBS = (
    r"\b(open|show|go( back)? to|take me( to)?|switch to|change( it)? to|set|turn|start|close|stop|end|launch|see)\b",
    r"\b(kholo|khol do|dikhao|dikhaiye|dikha do|chalo|le chalo|jao|badlo|badal do|kar do|karo|band karo|chalu karo)\b",
    r"खोलो|खोल दो|खोलिए|दिखाओ|दिखाइए|दिखा दो|ले चलो|चलो|जाओ|बदलो|बदल दो|कर दो|करो|बंद करो|चालू करो|उघडा|दाखवा",
)
VERB = re.compile("|".join(VERBS), re.IGNORECASE)

SCREENS: dict[str, str] = {
    "doctor": r"\b(?:doctor(?:'s)? (?:note|summary|letter)|(?:note|summary|letter) for (?:my |the )?doctor)\b"
    r"|डॉक्टर (?:के लिए )?(?:नोट|सारांश)",
    "benefits": r"\b(?:benefits?|schemes?|yojana|government (?:money|help|support)|sarkari)\b|योजना|सरकारी (?:मदद|पैसा)",
    "watch": r"\b(?:watch data|health devices?|wearables?|coros)\b|वॉच डेटा",
    "visits": r"visits?|appointments?|अपॉइंटमेंट|विज़िट|विजिट|मुलाकात",
    "reminders": r"reminders?|रिमाइंडर|याद दिलान",
    "cycle": r"cycle|period (tracker|calendar)|साइकिल|पीरियड (कैलेंडर|ट्रैकर)|माहवारी कैलेंडर",
    "care": r"care team|coordinator updates|updates|केयर टीम|अपडेट",
    "clinics": r"clinics?|hospitals? near|nearby hospital|क्लिनिक|पास के अस्पताल|नज़दीकी अस्पताल",
    "profile": r"profile|settings|प्रोफ़ाइल|प्रोफाइल|सेटिंग",
    "chat": r"\bchat\b|typing|चैट",
    "workspace": r"care canvas|care workspace|केयर कैनवस",
    "nutrition": r"nutrition|meal plan|diet plan|पोषण|डाइट",
    "home": r"\bhome\b|main screen|होम|मुख्य",
}
SCREEN_PATTERNS = {screen: re.compile(pattern, re.IGNORECASE) for screen, pattern in SCREENS.items()}
PERIOD = re.compile(r"\b(?:periods?|menstrual|cycle)\b|पीरियड|माहवारी|मासिक", re.I)
LOG = re.compile(r"\b(?:log|entry|record)\b|दर्ज|लॉग", re.I)
LOG_GUIDE = re.compile(r"\b(?:open|show|take me|new entry|how|guide)\b|खोल|दिखा|कैसे", re.I)
LOG_TARGET = re.compile(r"\b(?:open|show(?: me)?|take me to)\s+(?:the\s+)?(?:page|form|log|entry)\b", re.I)
LOG_REFERENCE = re.compile(r"\b(?:log|entry|record)(?:\s+(?:a new one|one|it))?\s*[.!?]*$", re.I)


REMIND = re.compile(
    r"remind me to (?P<title>.+?) (?P<day>today|tomorrow|\d{4}-\d{2}-\d{2}) at "
    r"(?P<hour>\d{1,2})(?::(?P<minute>[0-5]\d))?\s*(?P<period>[ap]\.?m\.?)?[.!?]*",
    re.I,
)


def reminder_action(text: str) -> act.Navigate | None:
    match = REMIND.fullmatch(text.strip())
    if not match:
        return None
    title = match["title"].strip()
    hour = int(match["hour"])
    minute = int(match["minute"] or 0)
    raw_day = match["day"].lower()
    try:
        day = (
            today()
            if raw_day == "today"
            else today() + timedelta(days=1)
            if raw_day == "tomorrow"
            else date.fromisoformat(raw_day)
        )
    except ValueError:
        return None
    if not title or len(title) > 120 or day < today():
        return None
    if match["period"]:
        if not 1 <= hour <= 12:
            return None
        hour = hour % 12 + (12 if match["period"].lower().startswith("p") else 0)
    if hour > 23:
        return None
    return act.Navigate(
        type="navigate",
        screen="reminders",
        reminder_title=title,
        reminder_day=day,
        reminder_time=f"{hour:02d}:{minute:02d}",
    )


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


MONTHS = (
    "january",
    "february",
    "march",
    "april",
    "may",
    "june",
    "july",
    "august",
    "september",
    "october",
    "november",
    "december",
)
MONTH_NAME = "|".join(MONTHS + tuple(month[:3] for month in MONTHS if len(month) > 3))
DATE_WORD = re.compile(
    rf"(?P<iso>\d{{4}}-\d{{2}}-\d{{2}})|\b(?P<relative>today|yesterday)\b"
    rf"|\b(?P<day>\d{{1,2}})(?:st|nd|rd|th)?(?:\s+(?:of\s+)?(?P<month>{MONTH_NAME})"
    rf"(?:[ ,]+(?P<year>\d{{4}}))?)?(?![\w/])"
    rf"|\b(?P<month_first>{MONTH_NAME})\s+(?P<day_last>\d{{1,2}})(?:st|nd|rd|th)?"
    rf"(?:[ ,]+(?P<year_last>\d{{4}}))?\b",
    re.I,
)
CYCLE_SELECT = re.compile(
    r"^(?:please )?(?:(?:can|could) you )?(?:click(?: on)?|tap(?: on)?|select|pick|go to|show(?: me)?) "
    r"(?:the )?(?:date )?(?:of )?",
    re.I,
)
CYCLE_SAVE = re.compile(
    r"(?:please )?(?:save|submit|confirm)(?: (?:this|the|my|that))?"
    r"(?: (?:entry|changes|log|draft|diary|period|it))?|(?:यह एंट्री )?(?:सेव|सहेज) (?:करो|कर दो|दो)",
    re.I,
)
CYCLE_LOCAL_SAVE = {
    "ही नोंद सेव्ह करा",
    "এই এন্ট্রি সেভ করো",
    "இந்தப் பதிவைச் சேமி",
    "ఈ నమోదును సేవ్ చేయి",
    "ಈ ದಾಖಲೆಯನ್ನು ಸೇವ್ ಮಾಡು",
    "ഈ എൻട്രി സേവ് ചെയ്യൂ",
    "આ નોંધ સેવ કરો",
    "ਇਹ ਐਂਟਰੀ ਸੇਵ ਕਰੋ",
    "ଏହି ଏଣ୍ଟ୍ରି ସେଭ୍ କର",
}
CYCLE_EDIT = re.compile(r"\b(?:add|edit|update|change|set|log|record|mark)\b", re.I)
CYCLE_GUIDE = re.compile(
    r"\b(?:show me how|walk me through|give me a demo|show me an example|show me some activity|demonstrate)\b", re.I
)
NEW_CHAT = re.compile(
    r"\b(?:new|fresh|another|clear(?: the)?|reset(?: the)?) (?:chat|conversation)\b|\bstart (?:over|again)\b"
    r"|नई (?:चैट|बातचीत)",
    re.I,
)
VISIBLE_SCREEN = re.compile(
    r"(?:what|which) (?:screen|page|view)(?: (?:am i|are we|is this)(?: (?:on|in))?)?"
    r"|where (?:am i|are we)(?: in the app)?(?: (?:right )?now| currently)?",
    re.I,
)


def cycle_date(value: str, selected: date) -> date | None:
    match = DATE_WORD.fullmatch(value.strip())
    if not match:
        return None
    if relative := match["relative"]:
        return today() - timedelta(days=int(relative == "yesterday"))
    try:
        if match["iso"]:
            return date.fromisoformat(match["iso"])
        month = match["month"] or match["month_first"]
        year = match["year"] or match["year_last"]
        return date(
            int(year) if year else selected.year,
            next(i for i, name in enumerate(MONTHS, 1) if name.startswith(month.lower())) if month else selected.month,
            int(match["day"] or match["day_last"]),
        )
    except ValueError:
        return None


def cycle_action(
    text: str, on_cycle: bool, day: str | None = None, panel: act.CyclePanel | None = None, editing: bool = False
) -> act.OpenCycleView | act.OpenPeriodLog | None:
    words = text.strip().lower().rstrip(".?!।")
    selected = date.fromisoformat(day) if day else today()
    if CYCLE_HISTORY.search(words):
        panel = "patterns" if re.search(r"pattern|trend|chart|length", words) else "calendar"
        return act.OpenCycleView(type="open_cycle_view", panel=panel)
    if on_cycle and (editing or panel == "diary") and (CYCLE_SAVE.fullmatch(words) or words in CYCLE_LOCAL_SAVE):
        return act.OpenCycleView(type="open_cycle_view", panel=panel or "calendar", submit=True)
    if (
        on_cycle
        and (selection := CYCLE_SELECT.match(words))
        and (target := cycle_date(words[selection.end() :], selected))
    ):
        return act.OpenCycleView(type="open_cycle_view", day=target.isoformat())
    month = re.fullmatch(
        r"(?:(?:please )?(?:go to|open|show(?: me)?|switch to) (?:the )?)?(next|previous|last) month", words
    )
    if on_cycle and month:
        return act.OpenCycleView(type="open_cycle_view", month="next" if month[1] == "next" else "previous")
    if on_cycle and CYCLE_GUIDE.search(words):
        return (
            act.OpenCycleView(type="open_cycle_view", panel=panel or "calendar")
            if panel == "diary"
            else act.OpenPeriodLog(type="open_period_log")
        )
    period_form = re.search(
        r"\b(?:new|edit|add|open|show|start)(?: me)?(?: (?:a|an|the|my|this|new))* period(?: entry| log)?\b",
        words,
    )
    if period_form and re.match(r"(?:please )?(?:add|log|save|record)\b", words) and DATE_HINT.search(words):
        period_form = None
    if period_form:
        date_text = re.search(r"\b(?:for|on|starting) (.+)$", words)
        target = cycle_date(date_text[1], selected) if date_text else None
        if not date_text or (target and target <= today()):
            return act.OpenPeriodLog(type="open_period_log", day=target)
    if on_cycle and (editing or re.search(r"\bperiod (?:entry|log)\b|\bedit (?:my|this|the|a) period\b", words)):
        pain = re.search(
            r"\bpain(?: (?:is|to|at|level|score|of))* (10|[0-9])(?:\s*(?:/|out of)\s*10)?(?:\s|$|,)", words
        )
        flow = re.search(r"\b(light|medium|heavy) flow\b|\bflow (?:to |is )?(light|medium|heavy)\b", words)
        end = re.search(r"\b(?:end date|last day|ended)(?: (?:is|to|on))? (.+)$", words)
        end_date = cycle_date(end[1], selected) if end else None
        if CYCLE_EDIT.search(words) and (pain or flow or end_date or "edit" in words):
            return act.OpenPeriodLog(
                type="open_period_log",
                end=end_date,
                pain=int(pain[1]) if pain else None,
                flow=(flow[1] or flow[2]) if flow else None,
            )
    if (
        on_cycle
        and (panel == "diary" or re.search(r"\b(?:diary|journal|symptoms?|cramps|mood|sleep)\b", words))
        and CYCLE_EDIT.search(words)
    ):
        fields = {
            "pain": r"\bpain(?: (?:is|to|at|level|of))* (10|[0-9])\b",
            "sleep_hours": r"\b(?:sleep (?:to |was |is )?)?(\d{1,2}(?:\.\d+)?) (?:hours?|hrs?)(?: (?:of )?sleep)?\b",
            "energy": r"\benergy(?: (?:level|is|to))* ([1-5])\b",
            "mood": r"\b(calm|low|anxious|irritable|happy)\b",
            "flow": r"\b(light|medium|heavy|spotting|no) flow\b",
        }
        values = {key: match[1] for key, pattern in fields.items() if (match := re.search(pattern, words))}
        if "sleep" not in words:
            values.pop("sleep_hours", None)
        if values.get("flow") == "no":
            values["flow"] = "none"
        if re.search(r"\b(?:no|without|remove) (?:any )?(?:cramps|cramping)\b", words):
            values["remove_symptom"] = "cramps"
        elif re.search(r"\b(?:cramps|cramping)\b", words):
            values["symptoms"] = ["cramps"]
        if values and float(values.get("sleep_hours", 0)) <= 24:
            return act.OpenCycleView(
                type="open_cycle_view",
                panel="diary",
                day=selected.isoformat(),
                remove_symptom=values.pop("remove_symptom", None),
                draft=act.CycleDay(**values),
            )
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
    if not VERB.search(text) or not (on_cycle or PERIOD.search(text) or re.search(r"\bcalendar\b|कैलेंडर", words)):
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
    r"language|bhasha|भाषा|switch|change|speak|talk|baat|बात|बोलो|बोलिए|में|mein|me\b|app|please|\bin \w+$|only",
    re.IGNORECASE,
)
CLOSE = re.compile(r"\b(?:close|hide|exit|dismiss|leave)\b|बंद", re.I)
BEST_CARE = re.compile(
    r"\b(?:find|get|choose|pick|suggest)\b.{0,40}\b(?:best|right|good|top)\b.{0,30}"
    r"\b(?:doctor|gyn\w*|clinic|specialist|hospital)",
    re.I,
)
CARE_SPECIALTY = (
    ("obstetrics", r"pregnan|obstetric"),
    ("fertility", r"fertility|conceive|ivf"),
    ("mental_health", r"psychiatr|therapist|counsell|mental"),
    ("endocrinology", r"thyroid|endocrin|diabet"),
    ("nutrition", r"dietitian|nutrition"),
    ("general", r"general physician|family doctor|\bgp\b"),
)
CARE_NEEDS = (
    ("female_doctor", r"wom[ae]n doctor|lady doctor|female doctor|\bwoman\b|\bfemale\b|\blady\b"),
    ("near", r"near|close|nearby"),
    ("wheelchair", r"wheelchair"),
    ("low_cost", r"cheap|low cost|affordable|free|govt|government"),
)


def best_care(text: str) -> act.FindBestCare | None:
    if not BEST_CARE.search(text):
        return None
    specialty = next((name for name, pattern in CARE_SPECIALTY if re.search(pattern, text, re.I)), "gynaecology")
    needs = [name for name, pattern in CARE_NEEDS if re.search(pattern, text, re.I)]
    concern = re.split(r"\b(?:please |can you |so )?(?:find|get|choose|pick|suggest)\b", text, maxsplit=1, flags=re.I)[
        0
    ]
    concern = concern.strip(" ,.") or text
    return act.FindBestCare(type="find_best_care", concern=concern[:300], specialty=specialty, needs=needs)


SEND_WHATSAPP = re.compile(
    r"\b(?:send|share|forward|whatsapp)\b.*\b(?:whatsapp|to me|my phone)\b|\bsend (?:it|this|that)\b"
    r"|व्हाट्सएप पर भेज|भेज दो",
    re.I,
)
QUESTION = re.compile(r"(?:is|are|am|was|do|does|did|can|what|which|why|how|when)\b|.*\?\s*$", re.I)
DISCREET = re.compile(r"discreet|private mode|privacy mode|डिस्क्रीट|प्राइवेट मोड|छुपा", re.IGNORECASE)
OFF = re.compile(r"\b(off|disable|band|stop)\b|बंद|हटा", re.IGNORECASE)
TOUR = re.compile(r"\btour\b|guide me|टूर|गाइड", re.IGNORECASE)
END = re.compile(r"\b(bye|goodbye|end (the )?(call|conversation)|stop listening)\b|बाय|अलविदा|बात खत्म", re.IGNORECASE)
SYMPTOM = re.compile(
    r"\b(?:i (?:have|feel|am (?:having|feeling)) (?:some |a little )?"
    r"(?:pelvic |abdominal |back |chest |period )?pain|my .{1,35} hurts?|"
    r"pain (?:in|around) my|my stomach aches?|i have (?:a )?headache)\b|मुझे.{0,30}दर्द|मेरे.{0,30}दर्द",
    re.I,
)
CYCLE_HISTORY = re.compile(
    r"\b(?:show|see|view|open|check)\b.*\b(?:period|cycle)s?\b.*\b(?:history|calendar|past|previous|patterns?|trends?|chart|lengths?)\b"
    r"|\b(?:show|see|view)\b(?: me)?(?: all)? (?:my |the )?(?:past |previous |logged )?periods\b",
    re.I,
)
SAMPLE_DIARY = re.compile(r"\b([0-9]{1,3}) days?\b", re.I)
SAMPLE_PERIODS = re.compile(r"\b(?:sample|dummy|test|demo|fake)\b.*\b(?:periods?|cycles?|months?)\b", re.I)
COUNT_WORDS = {
    "one": 1,
    "two": 2,
    "three": 3,
    "four": 4,
    "five": 5,
    "six": 6,
    "seven": 7,
    "eight": 8,
    "nine": 9,
    "ten": 10,
    "eleven": 11,
    "twelve": 12,
    "a year": 12,
    "year": 12,
}
DATE_HINT = re.compile(
    r"\d|yesterday|today|ago|last (?:week|month)|\b(?:jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*\b"
    r"|monday|tuesday|wednesday|thursday|friday|saturday|sunday|कल|परसों|पिछले",
    re.I,
)


def sample_period_count(text: str) -> int | None:
    if not SAMPLE_PERIODS.search(text) or SAMPLE_DIARY.search(text):
        return None
    found = re.search(r"\b(\d{1,2})\b", text)
    if found:
        return max(1, min(12, int(found[1])))
    lowered = text.lower()
    return next((value for word, value in COUNT_WORDS.items() if re.search(rf"\b{word}\b", lowered)), 6)


MINIMISE_APP = re.compile(
    r"\b(?:minimi[sz]e(?: (?:the |this )?app)?|picture.in.picture|small(?:er)? (?:window|view)"
    r"|floating (?:window|preview))\b|ऐप छोटा करो|छोटी विंडो",
    re.I,
)
OPEN_WHATSAPP = re.compile(
    r"(?:please )?(?:open|launch|go to|switch to) (?:my )?whats\s*app(?: please)?"
    r"|(?:मेरा )?(?:व्हाट्सऐप|व्हाट्सएप) (?:खोलो|खोल दो|खोलिए)",
    re.I,
)
HUMAN_MODEL = re.compile(
    r"\b(?:3[ -]?d|three.dimensional)\b.*\b(?:body|human|anatomy|canvas)\b"
    r"|\b(?:body|human|anatomy)\b.*\b3[ -]?d\b|(?:3डी|3 डी|थ्री डी).*(?:शरीर|बॉडी)",
    re.I,
)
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


def tour_action(text: str, touring: bool, step: int | None = None, total: int | None = None) -> act.Navigate | None:
    words = " ".join(re.sub(r"[.,?!।،;:]+", " ", text.lower()).split())
    if touring:
        if re.fullmatch(
            r"(?:(?:yes|okay|ok|sure) )?(?:i(?:['’]m| am) (?:all )?ready )?"
            r"(?:please )?(?:(?:go|move|on) )?(?:to (?:the )?)?"
            r"(?:next(?: (?:feature|step|one))?|continue|go ahead)(?: please)?",
            words,
        ) or words in {"आगे", "अगला", "आगे बढ़ो", "अगला फीचर"}:
            return act.Navigate(
                type="navigate", screen="chat", tour="end" if step and total and step >= total else "next"
            )
        if words in fastpath.YES or words in {"i'm ready", "i’m ready", "i am ready", "ready", "yes i m ready"}:
            return act.Navigate(
                type="navigate", screen="chat", tour="end" if step and total and step >= total else "next"
            )
        if re.fullmatch(r"(?:go )?(?:back|previous)(?: (?:feature|step|one))?", words) or words == "पिछला":
            return act.Navigate(type="navigate", screen="chat", tour="previous")
        if (
            re.fullmatch(r"(?:end|exit|stop|close|skip|finish)(?: the)? (?:app |feature )?tour", words)
            or words == "टूर बंद करो"
        ):
            return act.Navigate(type="navigate", screen="chat", tour="end")
    if (
        re.search(
            r"^(?:so |okay |ok )?what can (?:i|we|you) (?:do|help with)(?: (?:here|in this app|with this app))?$|"
            r"\b(?:what can (?:i|we|you) do (?:in|with) (?:this|the) app|what does (?:this|the) app do|"
            r"show (?:me )?(?:your|the|all) features|"
            r"(?:app|feature) tour|how (?:can|do) i use (?:this|the) app)\b|इस ऐप में क्या|ऐप के फीचर",
            words,
        )
        or re.fullmatch(
            r"(?:(?:yes|okay|ok|sure) )?(?:(?:please )?"
            r"(?:(?:give|show|take|start|do|open) (?:me )?(?:on )?(?:a |the )?(?:quick )?)?)tour(?: please)?",
            words,
        )
        or words in {"टूर शुरू करो", "गाइड दिखाओ"}
    ):
        return act.Navigate(type="navigate", screen="chat", tour="next" if touring else "start")
    return None


def feature_action(text: str, screen: str, touring: bool) -> act.Action | None:
    if tour := tour_action(text, screen == "chat" and touring):
        return tour
    words = text.lower().strip(" .?!।")
    if screen == "nutrition" or re.search(
        r"\b(?:meal|diet) plans?\b|\b(?:make|create|plan|swap|replace)\b.*\b(?:breakfast|lunch|snack|dinner)\b",
        words,
    ):
        meal = re.search(r"\b(breakfast|lunch|launch|snack|dinner)\b", words)
        diet = re.search(r"\b(vegetarian|vegan|eggs)\b", words)
        target = re.search(r"\b(?:protein target|protein goal)(?: to| of| at)? (\d{1,3})\b", words)
        scale = re.search(r"\b(?:to|use) (\d(?:\.\d)?|one|two|three|four|half) (?:servings?|portions?)\b", words)
        option = re.search(r"\b(?:choose|use|pick|save) (?:option )?([1-5]|one|two|three|four|five)\b", words)
        date_text = re.search(r"\b(?:for|on) (.+)$", words)
        plan_day = (
            today() + timedelta(days=1)
            if date_text and date_text[1] == "tomorrow"
            else cycle_date(date_text[1], today())
            if date_text
            else None
        )
        preferences = (
            ("pregnancy", r"pregnancy|prenatal|pregnant"),
            ("cycle", r"period|cycle"),
            ("protein", r"high.protein|protein.focus"),
            ("balanced", r"balanced"),
        )
        goal = next((value for value, pattern in preferences if re.search(pattern, words)), None)
        action = next(
            (
                value
                for value, pattern in (
                    ("next", r"next (?:meal|option)"),
                    ("previous", r"previous (?:meal|option)"),
                    ("edit", r"(?:edit|change) (?:my |the )?(?:breakfast|lunch|snack|dinner|ingredients|portions)"),
                    ("pick", r"(?:choose|use|save|pick) (?:this|the current) (?:meal|option)"),
                )
                if re.search(pattern, words)
            ),
            None,
        )
        custom = re.search(
            r"\b(?:create|build|make|design|generate|customize|customise|plan)\b.*\b(?:meal|diet|breakfast|lunch|snack|dinner)\b"
            r"|\b(?:swap|replace)\b.*\b(?:breakfast|lunch|snack|dinner)\b"
            r"|\b(?:meal|diet) plans?\b.*\b(?:without|with|using|avoid|allergy|allergic|budget)\b",
            words,
        )
        if custom:
            single = meal and not re.search(r"\b(?:meal|diet) plans?\b", words)
            return act.Navigate(
                type="navigate",
                screen="nutrition",
                meal=("lunch" if meal[1] == "launch" else meal[1]) if single else None,
                diet=diet[1] if diet else None,
                nutrition_goal=goal,
                plan_day=plan_day or (today() + timedelta(days=1) if "tomorrow" in words.split() else None),
                meal_brief=text[:420],
            )
        if option:
            action = "pick"
        if action or target or scale or plan_day or (VERB.search(words) and (meal or diet or goal)):
            values = {"one": 1, "two": 2, "three": 3, "four": 4, "five": 5, "half": 0.5}
            portion_count = (values.get(scale[1]) or float(scale[1])) if scale else None
            meal_slot = "lunch" if meal and meal[1] == "launch" else meal[1] if meal else None
            return act.Navigate(
                type="navigate",
                screen="nutrition",
                meal=meal_slot,
                diet=diet[1] if diet else None,
                nutrition_goal=goal,
                plan_day=plan_day,
                plan_action=action,
                plan_option=(values.get(option[1]) or int(option[1])) if option else None,
                portions=portion_count if portion_count is not None and 0.25 <= portion_count <= 4 else None,
                protein_target=int(target[1]) if target and int(target[1]) <= 300 else None,
            )
    direct = re.fullmatch(
        r"(?:open|show(?: me)?) (?:the |my )?(period tracker|cycle tracker|meal plans?|nutrition|profile|"
        r"reminders|visits|care team|care summary|anatomy lessons?)",
        words,
    )
    if direct:
        label = direct[1]
        if label == "care summary":
            return act.OpenCareSummary(type="open_care_summary")
        if label.startswith("anatomy"):
            return act.OpenResearch(type="open_research")
        target = {
            "period tracker": "cycle",
            "cycle tracker": "cycle",
            "meal plan": "nutrition",
            "meal plans": "nutrition",
            "care team": "care",
        }.get(label, label)
        return act.Navigate(type="navigate", screen=target)
    if re.fullmatch(r"(?:find|show(?: me)?) (?:a |the )?(?:nearby )?doctors?(?: in .+)?", words):
        return _providers(text)
    if re.fullmatch(r"(?:open|show(?: me)?|find) (?:the |my |a )?(?:nearby )?clinics?(?: in .+)?", words):
        location = PROVIDER_CITY.search(text.rstrip(" .!?।"))
        city = location[1].strip() if location else None
        return act.Navigate(type="navigate", screen="clinics", city=city if city and 2 <= len(city) <= 75 else None)
    if (
        HUMAN_MODEL.search(words)
        and not re.search(r"\blessons?\b", words)
        or VERB.search(words)
        and "anatomy canvas" in words
    ):
        return act.ShowBodyMap(type="show_body_map")
    if VERB.search(words) and re.search(r"\b(?:report analysis|reports?|clinic documents)\b", words):
        return act.OpenDocumentReview(type="open_document_review")
    return None


NON_ACTION = re.compile(
    r"\b(?:(?:don't|don’t|do not) (?:open|start|upload|attach|find|search|"
    r"change|edit|log|book|navigate|send|show|save|move)"
    r"|not asking (?:you )?to|stop (?:looking|searching)|stay (?:right )?(?:here|on (?:this|the) page))\b"
    r"|^\s*(?:how (?:do|can|would)|can you explain|we talked about)\b"
    r"|मत खोलो|मत दिखाओ|खोजना बंद|नहीं (?:खोल\w*|दिखा\w*|ढूँढ\w*|खोज\w*)",
    re.I,
)


def navigation_correction(text: str) -> act.Navigate | None:
    sentences = [part.strip() for part in re.split(r"[.!?।]+", text) if part.strip()]
    if len(sentences) != 2 or not NON_ACTION.search(sentences[0]):
        return None
    correction = re.fullmatch(r"(?:please )?(?:open|show|go to) (?:the |my )?(.+?) instead", sentences[1], re.I)
    if correction and not NON_ACTION.search(sentences[1]):
        return _screen("open " + correction[1])
    return None


SEQUENCED_ACTIONS = re.compile(
    r"(?:,\s*|\b(?:and then|then|finally|after that|next|and)\s+)"
    r"(?:open|show|go|switch|find|move|zoom|select|pick|choose|"
    r"add|mark|fill|write|edit|rename|set|draft|save|submit|read|rotate|record|log|tell|change)\b|उसके बाद|फिर",
    re.I,
)
DIARY_TASK = re.compile(r"\bdiary\b.*\b(?:pain|cramps|mood|energy|sleep|flow)\b", re.I)
DIARY_DATE = re.compile(
    r"\b(?:select|pick|log|choose)(?: the date)? (today|yesterday|[0-9][^,!?]*?)(?=,|\b(?:and|then)\b|[.!?]?\s*$)",
    re.I,
)
DIARY_PATTERNS = re.compile(r"\b(?:show|open) (?:my |the )?(?:cycle )?patterns\b", re.I)
OTHER_DIARY_DESTINATION = re.compile(
    r"\b(?:chat|home|profile|visit|reminders?|clinic|doctor|body map|meal|whatsapp|report|document)\b",
    re.I,
)


def ordered_screens(text: str) -> list[act.Action]:
    pieces = re.split(r"\s*(?:,?\s*\bthen\b|,?\s*\band then\b)\s+", text.strip().rstrip(".!?"), flags=re.I)
    if not 2 <= len(pieces) <= 8:
        return []
    known = {
        name: name
        for name in ("home", "visits", "reminders", "profile", "chat", "clinics", "nutrition", "watch", "benefits")
    }
    known.update({"meal plans": "nutrition", "watch data": "watch"})
    out: list[act.Action] = []
    for phrase in pieces:
        label = re.sub(
            r"^(?:please )?(?:(?:open|show(?: me)?|go to|go|switch to) )?(?:(?:my|the) )?", "", phrase.lower()
        )
        if label in known:
            out.append(act.Navigate(type="navigate", screen=known[label]))
        elif label in {"calendar", "cycle tracker", "period tracker"}:
            out.append(act.OpenCycleView(type="open_cycle_view", panel="calendar"))
        else:
            return []
    return out


def diary_compound_edit(text: str, day: str | None) -> act.OpenCycleView | None:
    if not DIARY_TASK.search(text) or OTHER_DIARY_DESTINATION.search(text):
        return None
    current = date.fromisoformat(day) if day else today()
    selection = DIARY_DATE.search(text)
    selected = cycle_date(selection[1], current) if selection else None
    if selection and not selected:
        return None
    action = cycle_action("edit diary " + text, True, selected.isoformat() if selected else day, "diary")
    if isinstance(action, act.OpenCycleView) and (action.draft or action.remove_symptom):
        return action
    return None


DOCUMENT_AUTHORING = re.compile(
    r"\b(?:create|draft|make|write|export|edit|revise|rename|update)\b.{0,50}\b(?:pdf|document|handout|worksheet)\b",
    re.I,
)
DOCUMENT_OTHER_STEP = re.compile(
    r"(?:,\s*|\b(?:then|and) )"
    r"(?:open|show|go to|switch to|find|log|send|call|book)\s+(?:my |the |a )?"
    r"(?:calendar|profile|reminders?|diary|doctor|clinic|period|chat|whatsapp|body map|visits?)\b",
    re.I,
)
DOCUMENT_REVISION = re.compile(
    r"^\s*(?:please )?(?:change|edit|revise|rename|add|remove|replace|update) (?:the |a |another |my )?"
    r"(?:document|title|heading|section|table|first row|second row|row|column|paragraph)\b",
    re.I,
)
DOCUMENT_MENTION = re.compile(
    r"\b(?:i (?:have|got|brought|have got|'ve got)|i’ve got|can you (?:read|check|analyse|analyze)|"
    r"upload|attach|scan)\b.{0,65}\b(prescription|blood test|lab report|medical report|report|clinic bill|bill)\b"
    r"|मेरे पास.{0,35}(रिपोर्ट|पर्ची|बिल)|(?:रिपोर्ट|पर्ची|बिल).{0,15}अपलोड",
    re.I,
)


def document_upload_action(text: str) -> act.OpenDocumentReview | None:
    match = DOCUMENT_MENTION.search(text.replace("I’ve", "I've").replace("I've", "I have"))
    if not match:
        return None
    word = (match[1] or match[2] or "").lower()
    if word in {"prescription", "पर्ची"}:
        kind = "prescription"
    elif word in {"bill", "clinic bill", "बिल"}:
        kind = "bill"
    else:
        kind = "report"
    return act.OpenDocumentReview(type="open_document_review", upload_kind=kind)


OPEN_PAGE = re.compile(r"\b(?:open|go to|take me|switch to|full|page|screen)\b|खोलो|पेज", re.I)
OPEN_IT = re.compile(
    r"^(?:ok(?:ay)?,? )?(?:please )?(?:open|go to|show me)"
    r"(?: (?:it|that|this|the (?:full )?page|that page|the full list))?"
    r"(?: page)?(?: please)?[.!]?$|^(?:वो|यह) (?:पेज )?खोलो$",
    re.I,
)
CHECKUPS = re.compile(
    r"\b(?:what|which) (?:tests?|check-?ups?|screenings?) (?:should|do|must) i (?:get|do|have)|"
    r"check-?ups? (?:for|at) my age|tests? (?:for|at) my age",
    re.I,
)
TODAY = re.compile(
    r"\b(?:my day|today'?s plan|plan for today|what(?:'s| is) (?:on |due )?(?:for )?today|"
    r"what do i have today|my schedule today)\b|आज क्या है",
    re.I,
)


GLANCE = re.compile(
    r"^(?:please )?(?:show(?: me)?|what are|what's|whats|how(?:'s| is)) (?:all )?my "
    r"(reminders?|visits?|appointments?|cycle|periods?|care team|schemes?|benefits?)(?: please| now)?[.?!]?$",
    re.I,
)
GLANCE_KIND = {
    "reminder": "reminders",
    "visit": "visits",
    "appointment": "visits",
    "period": "cycle",
    "scheme": "benefits",
}


def glance_request(text: str) -> act.ShowGlance | None:
    found = GLANCE.search(text.strip())
    if not found:
        return None
    word = found[1].lower().rstrip("s") if found[1].lower() not in {"cycle", "care team"} else found[1].lower()
    kind = GLANCE_KIND.get(word, {"care team": "care", "benefit": "benefits"}.get(word, word))
    return act.ShowGlance(type="show_glance", kind=kind)  # type: ignore[arg-type]


def open_glance(text: str, glance: str | None, screens: dict[str, str]) -> act.Navigate | None:
    if glance in screens and OPEN_IT.search(text.strip()):
        return act.Navigate(type="navigate", screen=screens[glance])  # type: ignore[arg-type]
    return None


CARE_CONCERNS = (
    ("menopause", r"menopause|hot flash|night sweat"),
    ("pcos", r"\bpco[sd]\b|polycystic"),
    ("thyroid", r"thyroid"),
    ("irregular_periods", r"irregular (?:period|cycle)|periods? (?:are|is|keep) (?:irregular|late|early)"),
    ("cramps", r"cramp|period pain|periods? (?:hurt|pain)|painful periods?|pain (?:in|during) (?:my )?periods?"),
    ("back_pain", r"back ?(?:pain|ache|hurts)|lower back"),
    ("bloating", r"bloat|\bgas\b|acidity|indigestion|constipat"),
    ("sleep", r"can'?t sleep|cannot sleep|insomnia|sleep (?:badly|problem)|trouble sleeping|awake at night"),
    ("stress", r"stress|anxious|anxiety|tense|overthink|racing"),
    ("fatigue", r"tired|exhausted|no energy|fatigue|weak(?:ness)?\b"),
    ("bones", r"\bbones?\b|joint pain|knee pain|osteopor"),
)
CARE_INTENT = re.compile(
    r"what (?:can|should|do) i do|how (?:can|do|should) i (?:reduce|stop|ease|manage|fix|help|feel)|remed|home|"
    r"natural|yoga|exercise|routine|stretch|tips|relief|help me|can'?t sleep|cannot sleep|without (?:medicine|tablets)",
    re.I,
)
CARE_SKIP = re.compile(r"\b(?:doctor|clinic|hospital|book|appointment|gyn\w*|specialist)\b", re.I)


def care_request(text: str, pregnant: bool = False) -> act.ShowCarePath | None:
    if CARE_SKIP.search(text) or not CARE_INTENT.search(text):
        return None
    concern = next((name for name, pattern in CARE_CONCERNS if re.search(pattern, text, re.I)), None)
    if concern is None and pregnant and re.search(r"yoga|exercise", text, re.I):
        concern = "pregnancy"
    if concern is None:
        return None
    minutes = re.search(r"(\d{2})\s*(?:-|to)?\s*(?:\d{2}\s*)?min", text)
    focus = "yoga" if re.search(r"yoga|exercise|routine|stretch|asana", text, re.I) else "all"
    return act.ShowCarePath(
        type="show_care_path",
        concern=concern,
        minutes=min(60, max(10, int(minutes.group(1)))) if minutes else 30,
        on_period=bool(re.search(r"\b(?:on|during) my periods?\b|period (?:started|is on)", text, re.I)),
        focus=focus,
    )


def detect(text: str) -> list[act.Action]:
    if len(text.split()) > 14 or NON_ACTION.search(text):
        return []
    found: list[act.Action] = []
    if UNDO.search(text):
        return [act.UndoLast(type="undo_last")]
    language = _language(text)
    if language:
        found.append(language)
    if DISCREET.search(text) and not QUESTION.match(text.strip()):
        found.append(act.SetDiscreet(type="set_discreet", on=not OFF.search(text)))
    elif TOUR.search(text) and (VERB.search(text) or re.search(r"\b(?:give|want|need|do|take)\b", text, re.I)):
        found.append(act.StartTour(type="start_tour"))
    elif NEW_CHAT.search(text):
        found.append(act.NewChat(type="new_chat"))
    elif END.search(text):
        found.append(act.EndConversation(type="end_conversation"))
    elif BODY_MAP.search(text) and CLOSE.search(text):
        found.append(act.Navigate(type="navigate", screen="home"))
    elif BODY_MAP.search(text) and VERB.search(text):
        found.append(act.ShowBodyMap(type="show_body_map"))
    elif UPLOAD.search(text):
        found.append(act.OpenDocumentReview(type="open_document_review"))
    elif SCREEN_PATTERNS["doctor"].search(text) and not SEND_WHATSAPP.search(text):
        found.append(act.Navigate(type="navigate", screen="doctor"))
    elif SUMMARY.search(text):
        found.append(act.OpenCareSummary(type="open_care_summary"))
    elif providers := _providers(text):
        found.append(providers)
    elif CHECKUPS.search(text):
        found.append(act.ShowGlance(type="show_glance", kind="checkups"))
    elif TODAY.search(text):
        found.append(act.ShowGlance(type="show_glance", kind="today"))
    elif topic := insights.detect(text):
        found.append(act.ShowInsight(type="show_insight", topic=topic))
    elif lesson := lesson_action(text):
        found.append(lesson)
    elif not language:
        screen = _screen(text)
        if screen:
            found.append(screen)
    return found
