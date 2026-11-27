from dataclasses import dataclass

SUPPORTED_LANGUAGES = ("hi", "hinglish", "en", "pa", "bn", "ta", "mr")

PHRASES: dict[str, dict[str, str]] = {
    "opening": {
        "hi": "Namaste! CARE RELAY mein aapka swagat hai. Aap apni health concern apni language mein bata sakti hain.",
        "hinglish": "Namaste! CARE RELAY mein aapka swagat hai. Aap apni health concern apni language mein bata sakti hain.",
        "en": "Hello! Welcome to CARE RELAY. You can share your health concern in your preferred language.",
        "pa": "Sat Sri Akal! CARE RELAY vich tuhada swagat hai. Tusi apni sehat di gal apni bhasha vich das sakde ho.",
        "bn": "Namaskar! CARE RELAY-te apnake swagatom. Apni apnar swasther kotha nijer bhashay bolte paren.",
        "ta": "Vanakkam! CARE RELAY-il ungalai varaverkirom. Ungal udal nala karuthai ungal mozhiyil sollalam.",
        "mr": "Namaskar! CARE RELAY madhye tumche swagat aahe. Tumhi tumchi arogya samasya tumchya bhashet sangu shakta.",
    },
    "consent_prompt": {
        "hi": "Aage badhne se pehle, kya hum aapki baat record aur process kar sakte hain aur clinic se share kar sakte hain?",
        "hinglish": "Aage badhne se pehle, kya hum aapki baat record aur process karke clinic se share kar sakte hain?",
        "en": "Before we continue, may we record, process, and share your concern with a partner clinic?",
        "pa": "Agge vadhan to pehlan, ki asi tuhadi gal record te process karke clinic naal share kar sakde haan?",
        "bn": "Aage barar aage, amra ki apnar kotha record o process kore clinic-er sathe share korte pari?",
        "ta": "Munnadi sellum mun, ungal karuthai pathivu seidhu clinic-udan pagirndhu kollalama?",
        "mr": "Pudhe janyapurvi, aamhi tumche bolne record, process aani clinic sobat share karu shakto ka?",
    },
    "readback_shell": {
        "hi": "Kya maine sahi samjha? Haan ya na bolein.",
        "hinglish": "Kya maine sahi samjha? Haan ya na bolein.",
        "en": "Did I understand that correctly? Please say yes or no.",
        "pa": "Ki main sahi samjhea? Haan ja na daso.",
        "bn": "Ami ki thik bujhechi? Hyan ba na bolun.",
        "ta": "Naan sariyaga purindhu kondena? Aam alladhu illai sollungal.",
        "mr": "Me barobar samajlo ka? Ho kinva nahi sanga.",
    },
    "repeat_prompt": {
        "hi": "Maaf kijiye, sirf aakhri hissa saaf sunai nahi diya. Dobara batayein.",
        "hinglish": "Sorry, sirf unclear hissa dobara bataiye.",
        "en": "Sorry, could you please repeat only the unclear part?",
        "pa": "Maaf karna, sirf ohi hissa dobara daso jo saaf nahi sunya.",
        "bn": "Dukkhito, shudhu oshposhto ongshotuku abar bolun.",
        "ta": "Mannikkavum, thelivatra paguthiyai mattum meendum sollungal.",
        "mr": "Kshama kara, fakt aspasht bhag punha sanga.",
    },
    "wrong_recipient": {
        "hi": "Maaf kijiye, lagta hai galat number par call lag gaya. CARE RELAY se dhanyawad.",
        "hinglish": "Sorry, lagta hai wrong recipient hai. CARE RELAY se dhanyawad.",
        "en": "Sorry, it seems we reached the wrong person. Thank you from CARE RELAY.",
        "pa": "Maaf karna, lagda hai galat number te call lag gayi. Dhanyawad.",
        "bn": "Dukkhito, bhul manushke phone kora hoyeche. Dhanyobad.",
        "ta": "Mannikkavum, thavarana en-ukku azhaithu vittom. Nandri.",
        "mr": "Kshama kara, chukichya vyaktila call lagla aahe. Dhanyawad.",
    },
    "emergency_handoff": {
        "hi": "Yeh gambhir lakshan ho sakte hain. Kripya turant nazdeeki emergency ya 108 par call karein. Main abhi coordinator ko jod rahi hoon.",
        "hinglish": "Yeh emergency ho sakti hai. Kripya turant 108 ya emergency services ko call karein. Main coordinator se jod rahi hoon.",
        "en": "This may need urgent medical attention. Please contact emergency services immediately. I am connecting you to a coordinator now.",
        "pa": "Eh emergency ho sakdi hai. Kirpa karke turant 108 te call karo. Main coordinator naal jod rahi haan.",
        "bn": "Eti joruri obostha hote pare. Doya kore ekhuni 108 ba emergency-te call korun. Ami coordinator-ke jukto korchi.",
        "ta": "Idhu avasara nilamaiyaga irukkalam. Udane 108 alladhu avasara sevaiyai azhaikkavum. Coordinator-ai inaikkiren.",
        "mr": "Hi aatibhayanak sthiti asu shakte. Krupaya tatkal 108 var call kara. Me coordinator shi jodat aahe.",
    },
}


@dataclass(frozen=True, slots=True)
class PhraseEntry:
    key: str
    language: str
    text: str
    pcm16_bytes: bytes


class Phrasebank:
    def __init__(self) -> None:
        self._cache: dict[tuple[str, str], PhraseEntry] = {}

    def supported_languages(self) -> tuple[str, ...]:
        return SUPPORTED_LANGUAGES

    def warm(self) -> int:
        for key, langs in PHRASES.items():
            for lang, text in langs.items():
                pcm = bytes(min(255, len(text) * 2) for _ in range(320))
                self._cache[(key, lang)] = PhraseEntry(key=key, language=lang, text=text, pcm16_bytes=pcm)
        return len(self._cache)

    def get(self, key: str, language: str = "hi") -> PhraseEntry:
        lang = language if language in SUPPORTED_LANGUAGES else "hi"
        entry = self._cache.get((key, lang))
        if entry is None:
            self.warm()
            entry = self._cache[(key, lang)]
        return entry
