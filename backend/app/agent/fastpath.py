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
YES |= {
    "হ্যাঁ",
    "হাঁ",
    "হ্যা",
    "ঠিক আছে",
    "ஆம்",
    "ஆமா",
    "சரி",
    "అవును",
    "ఔను",
    "సరే",
    "ಹೌದು",
    "ಸರಿ",
    "അതെ",
    "ശരി",
    "હા",
    "હાં",
    "બરાબર",
    "ਹਾਂ",
    "ਹਾਂਜੀ",
    "ਠੀਕ ਹੈ",
    "ହଁ",
    "ହଉ",
    "ଠିକ ଅଛି",
}
NO |= {
    "না",
    "না থাক",
    "இல்லை",
    "வேண்டாம்",
    "వద్దు",
    "కాదు",
    "లేదు",
    "ಬೇಡ",
    "ಇಲ್ಲ",
    "വേണ്ട",
    "ഇല്ല",
    "ના",
    "નહીં",
    "ਨਹੀਂ",
    "ਨਾ",
    "ନା",
    "ନାହିଁ",
}
REPLIES = {
    "hi-IN": {"yes": "ठीक है, हो गया।", "no": "ठीक है, मैंने इसे रद्द कर दिया।"},
    "en-IN": {"yes": "Done, I have saved it.", "no": "Okay, I have cancelled it."},
    "mr-IN": {"yes": "ठीक आहे, झालं.", "no": "ठीक आहे, रद्द केलं."},
    "bn-IN": {"yes": "ঠিক আছে, হয়ে গেছে।", "no": "ঠিক আছে, বাতিল করলাম।"},
    "ta-IN": {"yes": "சரி, சேமித்துவிட்டேன்.", "no": "சரி, ரத்து செய்துவிட்டேன்."},
    "te-IN": {"yes": "సరే, సేవ్ చేశాను.", "no": "సరే, రద్దు చేశాను."},
    "kn-IN": {"yes": "ಸರಿ, ಉಳಿಸಿದ್ದೇನೆ.", "no": "ಸರಿ, ರದ್ದು ಮಾಡಿದ್ದೇನೆ."},
    "ml-IN": {"yes": "ശരി, സേവ് ചെയ്തു.", "no": "ശരി, റദ്ദാക്കി."},
    "gu-IN": {"yes": "બરાબર, સેવ કર્યું.", "no": "બરાબર, રદ કર્યું."},
    "pa-IN": {"yes": "ਠੀਕ ਹੈ, ਹੋ ਗਿਆ।", "no": "ਠੀਕ ਹੈ, ਰੱਦ ਕਰ ਦਿੱਤਾ।"},
    "od-IN": {"yes": "ଠିକ ଅଛି, ହୋଇଗଲା।", "no": "ଠିକ ଅଛି, ବାତିଲ କଲି।"},
}


def normalize(text: str) -> str:
    return re.sub(r"[^\w\s\u0900-\u0963\u0966-\u0dff]", " ", text.lower()).strip()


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


REQUEST = re.compile(
    r"\b(book|schedule|remind|reminder|note|save|log|record|set|add|call me|callback|refer)\b"
    r"|(book|note|save|log|set|add|call|yaad|likh|bula|rakh|daal)\s*(kar|kardo|kar do|karo|kijiye|dena|de do|dila)"
    r"|बुक|याद दिला|नोट|लिख|सेव|कॉल|रिमाइंडर|अपॉइंटमेंट",
    re.IGNORECASE,
)


def requests(text: str) -> bool:
    return bool(REQUEST.search(text))


def agrees(text: str) -> bool:
    words = " ".join(normalize(text).split()).split()
    if not words or len(words) > 8:
        return False
    return any(" ".join(words[:size]) in YES for size in (3, 2, 1))


def reply(kind: str, language: str) -> str:
    return REPLIES[language][kind]
