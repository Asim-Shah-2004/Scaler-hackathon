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


PERIOD_GUIDE = {
    "en-IN": "The period log is open. Choose the start date, flow and pain level, then tap Save when you're ready.",
    "hi-IN": "पीरियड लॉग खुल गया है। शुरू होने की तारीख, बहाव और दर्द चुनें, फिर तैयार होने पर सेव दबाएँ।",
    "mr-IN": "पाळीची नोंद उघडली आहे. सुरुवातीची तारीख, रक्तस्राव आणि वेदना निवडा, मग तयार झाल्यावर जतन करा.",
    "bn-IN": "মাসিকের নথি খোলা হয়েছে। শুরুর তারিখ, রক্তপাত ও ব্যথার মাত্রা বেছে নিয়ে প্রস্তুত হলে সেভ করুন।",
    "ta-IN": "மாதவிடாய் பதிவு திறந்துவிட்டது. தொடங்கிய தேதி, உதிரப்போக்கு, வலியின் அளவைத் தேர்ந்தெடுத்து தயாரானதும் சேமிக்கவும்.",
    "te-IN": "నెలసరి నమోదు తెరిచాను. ప్రారంభ తేదీ, రక్తస్రావం, నొప్పి స్థాయిని ఎంచుకుని సిద్ధమైనప్పుడు సేవ్ నొక్కండి.",
    "kn-IN": "ಮುಟ್ಟಿನ ದಾಖಲೆ ತೆರೆದಿದೆ. ಆರಂಭದ ದಿನಾಂಕ, ರಕ್ತಸ್ರಾವ ಮತ್ತು ನೋವಿನ ಮಟ್ಟ ಆಯ್ದು, ಸಿದ್ಧವಾದಾಗ ಉಳಿಸಿ ಒತ್ತಿ.",
    "ml-IN": "ആർത്തവ രേഖ തുറന്നു. തുടങ്ങിയ തീയതി, രക്തസ്രാവം, വേദനയുടെ തോത് എന്നിവ തിരഞ്ഞെടുത്ത് തയ്യാറാകുമ്പോൾ സേവ് അമർത്തുക.",
    "gu-IN": "માસિકની નોંધ ખૂલી છે. શરૂઆતની તારીખ, રક્તસ્રાવ અને દુખાવો પસંદ કરો અને તૈયાર થઈને સેવ દબાવો.",
    "pa-IN": "ਮਾਹਵਾਰੀ ਦਾ ਰਿਕਾਰਡ ਖੁੱਲ੍ਹ ਗਿਆ ਹੈ। ਸ਼ੁਰੂ ਦੀ ਤਾਰੀਖ, ਵਹਾਅ ਅਤੇ ਦਰਦ ਚੁਣੋ, ਫਿਰ ਤਿਆਰ ਹੋ ਕੇ ਸੇਵ ਕਰੋ।",
    "od-IN": "ମାସିକ ରେକର୍ଡ ଖୋଲିଗଲା। ଆରମ୍ଭ ତାରିଖ, ରକ୍ତସ୍ରାବ ଓ ଯନ୍ତ୍ରଣା ବାଛି ପ୍ରସ୍ତୁତ ହେଲେ ସେଭ୍ ଦବାନ୍ତୁ।",
}
