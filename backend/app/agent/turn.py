import asyncio
import base64
import logging
import re
import time
from collections.abc import AsyncIterator
from dataclasses import dataclass, field
from datetime import date
from difflib import SequenceMatcher
from typing import Literal

import httpx
import orjson
from pydantic import ValidationError

from app.agent import actions as act
from app.agent import commands, fastpath, prompt
from app.agent.splitter import ReplySplitter
from app.core.ids import new_id
from app.domain import insights, safety, yoga
from app.providers.errors import ProviderNotConfigured, ProviderUnavailable
from app.services import (
    benefits,
    cards,
    clinic_call,
    conversation,
    doctor_note,
    effects,
    glance,
    home,
    match,
    memory,
    places,
    plans,
    reminders,
    ui,
    users,
    visual,
    whatsapp_documents,
    whatsapp_out,
)
from app.services.container import Container
from app.store import Doc
from app.voice.languages import resolve
from app.voice.sentences import SentenceBuffer

Event = dict[str, object]
logger = logging.getLogger(__name__)
RENAME_REMINDER = re.compile(
    r"(?:please )?(?:rename|change the name of) (?:the |my )?(?:reminder )?(.+?) to (.+)",
    re.IGNORECASE,
)


CLAIM = re.compile(
    r"\b(?:i(?:'ve| have)?|i’ve) (?:opened|started|switched|taken you|moved you|navigated|cleared|closed|"
    r"brought you|shown|highlighted)\b|\b(?:is|are) now (?:open|showing|on screen)\b|"
    r"\byou(?:'re| are|’re) now (?:on|in|looking at)\b",
    re.I,
)

SYMPTOM = re.compile(
    r"\b(?:pains?|aches?|aching|hurts?|bleed\w*|spotting|swell\w*|swollen|fever|vomit\w*|nausea|discharge|itch\w*|burning|"
    r"cramps?|tired|weak\w*|dizz\w*|headaches?|cough\w*|rash|lump|late|missed|breathless\w*)\b"
    r"|दर्द|सूजन|बुखार|खून|उल्टी|चक्कर|खुजली|जलन|कमज़ोरी|कमजोरी|dard|sujan|bukhar|ulti|chakkar",
    re.I,
)
OTHER_INTENT = re.compile(r"\b(?:remind|reminder|book|appointment|schedule|call me|medicine at|tablet at)\b", re.I)
WOMENS_ONLY = "That part of the app is for women. I can help with your own health instead."
WOMENS_SPECIALTIES = {"gynaecology", "obstetrics", "fertility"}
PERIOD_WORDS = re.compile(
    r"\b(?:menstrual periods?|menstrual cycles?|menstruation|menses|periods?)\b"
    r"|पीरियड(?:्स)?|माहवारी|मासिक धर्म|पिरियड|मासिक पाळी"
    r"|மாதவிடாய்|পিরিয়ড(?:ের)?|মাসিক|పీరియడ్|నెలసరి|ಪೀರಿಯಡ್|ಮುಟ್ಟು"
    r"|മാസവ[ാ]?രി|ആർത്തവം|પીરિયડ(?:નું)?|માસિક|ਪੀਰੀਅਡ|ਮਾਹਵਾਰੀ|ପିରିଅଡ୍|ଋତୁସ୍ରାବ",
    re.I,
)
SAVE_CLAIM = re.compile(
    r"\b(?:i(?:'ve| have)|i’ve|has been|have been|'s been|’s been|is now|are now) (?:noted|saved|set|booked|"
    r"cancelled|canceled|stopped|removed|deleted|logged|updated|recorded|added|scheduled)\b"
    r"|\bi(?:'ll|’ll| will) (?:remind|call) you\b"
    r"|\b(?:got it|done)[,!.]? i(?:'ll|’ll| will)\b"
    r"|(?:नोट|सेव|सेट|बुक|दर्ज|रद्द|भेज) (?:कर )?(?:दिया|दी|दिए|लिया)",
    re.I,
)
PROFILE_QUESTION = re.compile(
    r"\b(?:look up|show|check|read|see|open|tell me|what(?:'s| is)(?: in)?)\s+(?:me\s+)?my\s+(?:profile|details)\b",
    re.I,
)
NAME_QUESTION = re.compile(
    r"\b(?:what(?:'s| is)|whats|do you know|tell me|say)\s+my name\b|\bwho am i\b|मेरा नाम क्या|माझे नाव काय",
    re.I,
)
SCREEN_KEYS = {
    "current_screen",
    "visible_now",
    "now_showing_after_this_reply",
    "keep_screen_and_records_unchanged",
    "multi_step_request",
    "done_just_now_because_she_asked",
    "underlying_screen",
}
HELPLINE = re.compile(r"\b(?:108|112|181|14416)\b")


def _plain(text: str) -> str:
    return " ".join(re.sub(r"[^\w\s]", " ", text.lower()).split())


def _repeated(sentence: str, before: set[str]) -> bool:
    plain = _plain(sentence)
    return any(plain == old or SequenceMatcher(None, plain, old).ratio() > 0.82 for old in before)


CLOSER = re.compile(
    r"\b(?:let me know (?:if|what|whenever|when|how)|anything else (?:i can|you(?:'d|’d| would)|for you)|"
    r"i(?:'m|’m| am) here (?:whenever|if|for you)|just let me know|feel free to)\b",
    re.I,
)


SCREEN_LINES = {
    "home": "You're on the home screen now. It shows your next visit, reminders and anything waiting for you. "
    "What would you like to do next?",
    "profile": "Your profile is open. You can change your name, language, privacy and health details here. "
    "What would you like to update?",
    "reminders": "Your reminders are open, with your medicine and visit reminders listed. "
    "Shall I add a new one for you?",
    "visits": "Your visits are open, showing upcoming and past appointments. Would you like to book a new one?",
    "clinics": "The clinics map is open, with health centres near you. "
    "Tell me a speciality or a place and I'll narrow it down.",
    "cycle": "Your cycle tracker is open, with your calendar and period history. "
    "Would you like to log something or hear your pattern?",
    "care": "Your care team screen is open. You can see your coordinator and any open requests here.",
    "nutrition": "The meal planner is open. Tell me a meal and your diet, and I'll suggest options.",
    "watch": "Your watch data is open, with your steps, sleep and heart readings. Want me to explain any of it?",
    "chat": "Chat is open. You can type or keep talking to me here.",
    "show_body_map": "I've opened the 3D body map. Point to where it hurts, or tell me and I'll mark it for you.",
    "workspace": "Your care workspace is open.",
    "benefits": "Your benefits page is open. It shows the government schemes you may get, how much, and whom to ask. "
    "Say send it on WhatsApp to keep a copy.",
    "doctor": "I'm writing a note for your doctor in English from what you've told me. "
    "You can show it at the clinic, or say send it on WhatsApp.",
}


BOOKED = re.compile(r"\b(?:booked|arranged|confirmed)\b", re.I)


@dataclass
class TurnInput:
    user: Doc
    language: str
    text: str | None = None
    audio: bytes | None = None
    mime: str = "audio/webm"
    speak: bool = True
    screen: str = "home"
    underlying_screen: str | None = None
    body_region: act.BodyRegion | None = None
    workspace_panel: act.WorkspacePanel | None = None
    anatomy_topic: act.LessonTopic | None = None
    anatomy_model: act.AnatomyModel | None = None
    cycle_panel: act.CyclePanel | None = None
    cycle_day: str | None = None
    cycle_editing: bool = False
    touring: bool = False
    tour_step: int | None = None
    tour_total: int | None = None
    tour_feature: str | None = None
    visible: str | None = None
    glance: str | None = None
    voice_setup: bool = False
    provider_search: Doc | None = None
    external_chat: bool = False
    document_draft: act.DocumentDraft | None = None


@dataclass
class Clock:
    started: float = field(default_factory=time.perf_counter)
    marks: dict[str, int] = field(default_factory=dict)

    def mark(self, name: str) -> None:
        self.marks.setdefault(name, round((time.perf_counter() - self.started) * 1000))


class Turn:
    def __init__(self, container: Container, data: TurnInput) -> None:
        self.c = container
        self.data = data
        self.user = data.user
        self.message_id: str | None = None
        self.language = resolve(data.language)
        self.clock = Clock()
        self.audio_tasks: list[asyncio.Task[bytes | None]] = []
        self.sent_audio = 0
        self.flagged = False
        self.setup_wait = False
        self.applied = False
        self.agreement = False
        self.requested = False
        self.read_only = False
        self.compound = False
        self.explicit_submit = False
        self.held: list[act.Action] = []
        self.said_before: set[str] = set()
        self.acted = False
        self.refused = False
        self.claimed = False
        self.refusal_said = False
        self.heard = ""
        self.dropped: list[str] = []
        self.closed_before = False
        self.vocative: re.Pattern[str] | None = None
        self.emergency_answered = False
        self.saved_now = False
        self.ui_done: list[dict[str, object]] = []
        self.document_retried = False
        self.screen = data.screen
        self.underlying_screen = data.underlying_screen

    async def run(self) -> AsyncIterator[Event]:
        self.snapshot_task = asyncio.create_task(home.snapshot(self.c.store, self.user))
        self.memory_task = asyncio.create_task(self._memory())
        try:
            async for event in self._run():
                yield event
        finally:
            for task in (self.memory_task, self.snapshot_task, *self.audio_tasks):
                if not task.done():
                    task.cancel()
            await asyncio.gather(self.memory_task, self.snapshot_task, *self.audio_tasks, return_exceptions=True)

    async def _run(self) -> AsyncIterator[Event]:
        text = await self._transcript()
        self.heard = text or ""
        if text is None:
            yield {"type": "error", "code": "stt_failed", "message": "Could not hear clearly. Please speak again."}
            return
        yield {"type": "transcript", "text": text, "ms": self.clock.marks.get("stt")}
        if not text.strip():
            yield {"type": "error", "code": "empty", "message": "No speech detected."}
            return
        self.message_id = new_id("msg")
        await self.c.store.put(
            "messages",
            {"id": self.message_id, "user_id": self.user["id"], "role": "user", "text": text, "ts": time.time()},
        )
        async for event in self._respond(text):
            yield event
        yield {"type": "done", "timings": self.clock.marks}

    async def _transcript(self) -> str | None:
        if self.data.text is not None:
            return self.data.text.strip()[:1000]
        try:
            result = await self.c.stt.transcribe(self.data.audio or b"", self.data.mime, self.language.code)
        except (ProviderUnavailable, ProviderNotConfigured):
            return None
        finally:
            self.clock.mark("stt")
        return result.text

    async def _respond(self, text: str) -> AsyncIterator[Event]:
        flag = safety.detect(text)
        self.read_only = bool(commands.NON_ACTION.search(text))
        ordered = commands.ordered_screens(text)
        self.compound = bool(ordered or commands.SEQUENCED_ACTIONS.search(text))
        self.explicit_submit = bool(
            re.search(r"\b(?:then|and) (?:save|submit)(?: it| this entry| the diary)?[.!? ]*$", text, re.I)
        )
        history = None
        self.setup_wait = self.data.voice_setup and bool(
            re.search(
                r"\b(?:not (?:yet|ready)|hold on|wait|don[’']?t (?:open|start))\b|अभी नहीं|तैयार नहीं", text.casefold()
            )
        )
        if not (flag or self.read_only or self.setup_wait or self.data.external_chat):
            touring = self.screen == "chat" and self.data.touring
            if tour := commands.tour_action(text, touring, self.data.tour_step, self.data.tour_total):
                if self.data.voice_setup and tour.tour == "start":
                    async for event in self._finish_voice_setup(tour="start"):
                        yield event
                else:
                    async for event in self._ui(tour):
                        yield event
                return
        if (
            self.data.voice_setup
            and not flag
            and not self.setup_wait
            and (
                (len(text.strip().split()) == 1 and fastpath.agrees(text))
                or re.search(
                    r"\b(?:take me (?:in|inside|into (?:the app|sakhi))|let me in|"
                    r"(?:open|enter) (?:the app|sakhi)|skip (?:the )?(?:intro|setup|onboarding)|"
                    r"let[’']?s move on)\b",
                    text.casefold(),
                )
                or re.fullmatch(
                    r"(?:(?:yes,? )?i(?:[’']m| am) (?:all )?ready|ready to (?:start|use (?:the )?app)|"
                    r"ready|get started|let[’']?s (?:go|start)|"
                    r"मैं तैयार हूँ|मैं तैयार हूं|हाँ,? मैं तैयार हूँ|तैयार हूँ|तैय्यार हूँ|मी तयार आहे|"
                    r"আমি প্রস্তুত|હું તૈયાર છું|ਮੈਂ ਤਿਆਰ ਹਾਂ|ମୁଁ ପ୍ରସ୍ତୁତ|"
                    r"நான் தயாராக இருக்கிறேன்|నేను సిద్ధంగా ఉన్నాను|ನಾನು ಸಿದ್ಧವಾಗಿದ್ದೇನೆ|ഞാൻ തയ്യാറാണ്)[.!? ]*",
                    text.strip().casefold(),
                )
            )
        ):
            async for event in self._finish_voice_setup():
                yield event
            async for event in self._acknowledge_ui(
                text, "I'm still here. You can speak or type." if self.language.code == "en-IN" else None
            ):
                yield event
            return
        visible_screen = self.underlying_screen if self.screen in {"chat", "voice"} else self.screen
        best = None if flag or self.setup_wait or self.read_only else commands.best_care(text)
        if best:
            async for event in self._apply([best]):
                yield event
            found = next((d["match"] for d in self.ui_done if d["type"] == "show_match"), None)
            line = "I couldn't reach the clinic directory just now. Please try again in a minute."
            if found:
                done = {step["kind"] for step in found["steps"] if step["status"] in {"done", "calling"}}
                reason = found["reasons"][0] if found["reasons"] else "well rated"
                line = " ".join(
                    part
                    for part in (
                        f"I compared {len(found['listings'])} clinics near you.",
                        f"{found['best']['name']} is the best fit: {reason}.",
                        "I'm calling them to ask for a visit." if "visit" in done else "",
                        "The name, address and map are on your WhatsApp." if "whatsapp" in done else "",
                    )
                    if part
                )
            async for event in self._acknowledge_ui(text, line):
                yield event
            return
        whatsapp = re.search(r"whats ?app|व्हाट्सऐप|व्हाट्सएप|वॉट्सऐप", text, re.I)
        if not (flag or self.setup_wait) and whatsapp and commands.SEND_WHATSAPP.search(text):
            command = re.split(r":|\bsaying\b|\bthat says\b", text, maxsplit=1, flags=re.I)[0]
            if re.search(r"\b(?:don't|don’t|do not|stop|cancel|never)\b|मत भेज", command, re.I):
                async for event in self._acknowledge_ui(text, "Okay. I haven't sent anything."):
                    yield event
                return
            to_provider = re.search(r"\b(?:to|for) (?:the |my )?(?:doctor|clinic|provider)\b", command, re.I)
            if not (self.read_only or self.compound or to_provider):
                async for event in self._send_whatsapp(text):
                    yield event
                return
        provider_status_query = re.search(
            r"^(?:(?:what(?:[’']s| is) (?:the )?)?(?:search )?status)"
            r"(?: (?:of|on) (?:the |my |that |our )?(?:last |earlier |current |doctor |clinic )?search)?[.!? ]*$"
            r"|\b(?:any updates?|what (?:did you find|happened)|found (?:any|anything)"
            r"|still (?:searching|looking)|is it (?:ready|done))\b|क्या मिला|खोज का क्या हुआ",
            text,
            re.I,
        )
        explicitly_about_search = re.search(r"\b(?:search|earlier doctor|earlier clinic)\b|खोज", text, re.I)
        if (
            self.read_only
            and not (flag or self.setup_wait or self.data.external_chat)
            and (correction := commands.navigation_correction(text))
        ):
            async for event in self._ui(correction):
                yield event
            async for event in self._acknowledge_ui(text):
                yield event
            return
        if (
            self.read_only
            and not flag
            and not self.data.external_chat
            and re.match(r"^\s*(?:please )?(?:do not|don't|don’t) (?:open|show|navigate|switch)\b", text, re.I)
        ):
            words = "I’ll keep you on this screen." if self.language.code == "en-IN" else None
            async for event in self._acknowledge_ui(text, words):
                yield event
            return
        if (
            not self.data.external_chat
            and not flag
            and not self.setup_wait
            and provider_status_query
            and (self.data.provider_search or explicitly_about_search)
        ):
            if not self.data.provider_search:
                if self.language.code == "en-IN":
                    words = "I don't have results from that search. You can open the directory to check."
                elif self.language.code == "hi-IN":
                    words = "उस खोज के नतीजे मेरे पास नहीं हैं। आप सूची में देख सकते हैं।"
                else:
                    words = None
                async for event in self._acknowledge_ui(text, words):
                    yield event
                return
            result = self.data.provider_search
            state = result["state"]
            count = result["count"]
            if self.language.code == "hi-IN":
                summary = {
                    "searching": "खोज अभी चल रही है।",
                    "error": "खोज पूरी नहीं हुई। फिर से कोशिश करें।",
                    "ready": f"{count} नतीजे मिले।" if count else "कोई नतीजा नहीं मिला।",
                }[state]
            else:
                summary = {
                    "searching": "The same search is still running.",
                    "error": "The search couldn't finish. You can retry from the directory.",
                    "ready": f"I found {count} {'listing' if count == 1 else 'listings'}."
                    if count
                    else "The search finished without any matches.",
                }[state]
            if state == "ready" and result["names"]:
                summary += " " + "; ".join(result["names"][:2])
            async for event in self._acknowledge_ui(text, summary):
                yield event
            return
        if (
            self.compound
            and self.user.get("gender") != "male"
            and visible_screen == "cycle"
            and not (self.data.external_chat or flag or self.read_only)
            and (diary_patch := commands.diary_compound_edit(text, self.data.cycle_day))
        ):
            async for event in self._ui(diary_patch):
                yield event
            if self.explicit_submit:
                async for event in self._ui(
                    act.OpenCycleView(type="open_cycle_view", panel="diary", day=diary_patch.day, submit=True)
                ):
                    yield event
            if commands.DIARY_PATTERNS.search(text) and not self.explicit_submit:
                async for event in self._ui(act.OpenCycleView(type="open_cycle_view", panel="patterns")):
                    yield event
            words = (
                "I filled the diary and requested Save. Check the result on screen."
                if self.explicit_submit
                else "I filled the diary entry. Review it before saving."
            )
            async for event in self._acknowledge_ui(text, words if self.language.code == "en-IN" else None):
                yield event
            return
        if not (self.data.external_chat or flag or self.read_only or self.setup_wait):
            if ordered:
                for action in ordered:
                    async for event in self._ui(action):
                        yield event
                async for event in self._acknowledge_ui(text):
                    yield event
                return
            if self.compound and re.search(r"\bshow me how\b", text, re.I) and not self.explicit_submit:
                history = await self._history()
                last_reply = history[-1]["text"] if history and history[-1]["role"] == "assistant" else ""
                if self.user.get("gender") != "male" and commands.period_log_request(
                    text, visible_screen or "home", last_reply
                ):
                    async for event in self._ui(act.OpenPeriodLog(type="open_period_log")):
                        yield event
                    async for event in self._acknowledge_ui(text, fastpath.PERIOD_GUIDE[self.language.code]):
                        yield event
                    return
        authoring = bool(commands.DOCUMENT_AUTHORING.search(text)) or (
            self.data.document_draft is not None and bool(commands.DOCUMENT_REVISION.search(text))
        )
        if (
            authoring
            and not (self.data.external_chat or flag or self.read_only or self.setup_wait)
            and not commands.DOCUMENT_OTHER_STEP.search(text)
            and not commands.SEND_WHATSAPP.search(text)
        ):
            async for event in self._document_turn(text):
                yield event
            return
        if (
            not self.data.external_chat
            and not flag
            and not self.setup_wait
            and not (self.read_only or self.compound or (authoring and not whatsapp))
        ):
            command = text.strip(" .!?।")
            if commands.MINIMISE_APP.search(command) or commands.OPEN_WHATSAPP.fullmatch(command):
                action = (
                    act.MinimiseApp(type="minimise_app")
                    if commands.MINIMISE_APP.search(command)
                    else act.OpenWhatsApp(type="open_whatsapp")
                )
                async for event in self._ui(action):
                    yield event
                async for event in self._acknowledge_ui(text):
                    yield event
                return
            alias = str(self.user.get("period_alias") or "").casefold().strip()
            command = text.casefold().strip(" .!?")
            if alias and self.user.get("gender") != "male" and command in {alias, f"open {alias}"}:
                async for event in self._ui(act.OpenCycleView(type="open_cycle_view", panel="calendar")):
                    yield event
                async for event in self._acknowledge_ui(text, None):
                    yield event
                return
            if (count := commands.sample_period_count(text)) and self.user.get("gender") != "male":
                await effects.sample_periods(self.c.store, self.user, count)
                async for event in self._ui(act.OpenCycleView(type="open_cycle_view", panel="calendar")):
                    yield event
                spoken = (
                    f"Done, I've added {count} sample periods to your calendar, each about four or five days long "
                    "and roughly a month apart. You'll see them marked on the calendar and in your cycle history now. "
                    "Would you like me to walk you through the patterns they show?"
                    if self.language.code == "en-IN"
                    else None
                )
                async for event in self._acknowledge_ui(text, spoken):
                    yield event
                return
            sample = commands.SAMPLE_DIARY.search(text)
            words = text.lower()
            if sample and "sample" in words and any(word in words for word in ("diary", "log", "period", "cycle")):
                count = int(sample[1])
                if 1 <= count <= 100 and self.user.get("gender") != "male":
                    action = act.OpenCycleView(type="open_cycle_view", panel="diary", sample_days=count)
                    async for event in self._ui(action):
                        yield event
                    spoken = (
                        "I opened a sample diary preview. Review it before saving."
                        if self.language.code == "en-IN"
                        else None
                    )
                else:
                    spoken = "Sample diaries support 1 to 100 days on a profile with cycle tracking."
                async for event in self._acknowledge_ui(text, spoken):
                    yield event
                return
            if upload := commands.document_upload_action(text):
                async for event in self._ui(upload):
                    yield event
                async for event in self._acknowledge_ui(
                    text,
                    "Choose a photo to upload. You can review what I read before saving."
                    if self.language.code == "en-IN"
                    else None,
                ):
                    yield event
                return
            if (
                commands.SYMPTOM.search(text)
                and not (self.screen == "voice" and commands.care_request(text))
                and not (visible_screen == "workspace" and self.data.workspace_panel == "body")
                and not await self._said_earlier(text)
            ):
                region = next(
                    (
                        key
                        for key, terms in (
                            ("neck", ("throat", "neck", "गला", "गले", "गर्दन")),
                            ("head", ("head", "सिर")),
                            ("chest", ("chest", "breast", "सीना", "छाती")),
                            ("lower_back", ("lower back", "कमर")),
                            ("upper_back", ("upper back", "shoulder blade")),
                            ("pelvis", ("pelvic", "pelvis", "vagina", "groin", "bladder")),
                            ("lower_abdomen", ("lower abdomen", "cramp", "पेट")),
                            ("upper_abdomen", ("stomach", "upper abdomen", "belly")),
                        )
                        if any(term in words for term in terms)
                    ),
                    None,
                )
                async for event in self._ui(act.ShowBodyMap(type="show_body_map", region=region)):
                    yield event
            if self.language.code == "en-IN" and commands.VISIBLE_SCREEN.fullmatch(text.lower().strip(" .?!")):
                label = self.data.visible or {
                    "cycle": "cycle tracker",
                    "care": "care team screen",
                    "workspace": "care workspace",
                    "voice": "live voice screen",
                }.get(self.screen, self.screen)
                async for event in self._acknowledge_ui(text, f"You're on the {label}."):
                    yield event
                return
            if re.search(r"whats\s*app|व्हाट्सऐप|व्हाट्सएप", text, re.IGNORECASE) and re.search(
                r"\b(?:doctor|clinic|provider|draft|message|send)\b|डॉक्टर|क्लिनिक|मैसेज", text, re.IGNORECASE
            ):
                if re.search(r"\b(?:note|document|summary|report|prescription|pdf)\b", text, re.I):
                    async for event in self._ui(act.Navigate(type="navigate", screen="doctor")):
                        yield event
                    async for event in self._acknowledge_ui(
                        text, "Review your doctor note and approve sharing with the selected clinic."
                    ):
                        yield event
                    return
                draft = re.search(r"[:：]\s*(.+)$|\b(?:saying|that says) (.+)$", text, re.IGNORECASE)
                message = next((part for part in draft.groups() if part is not None), "") if draft else ""
                async for event in self._ui(
                    act.DraftProviderMessage(type="draft_provider_message", draft=message.strip()[:1800])
                ):
                    yield event
                async for event in self._acknowledge_ui(
                    text,
                    "Review the draft in the app, then open it in WhatsApp."
                    if message
                    else "Choose the provider and review your message.",
                ):
                    yield event
                return
            rename = RENAME_REMINDER.fullmatch(text.strip(" .!?"))
            if rename and ("reminder" in text.lower() or visible_screen == "reminders"):
                old_title, new_title = (part.strip(" \"'“”") for part in rename.groups())
                old_title = re.sub(r"^from | reminder$", "", old_title, flags=re.I)
                async for event in self._rename_reminder(text, old_title, new_title):
                    yield event
                return
            reminder = commands.reminder_action(text)
            if reminder:
                async for event in self._ui(reminder):
                    yield event
                async for event in self._acknowledge_ui(
                    text, "I filled the reminder form. Check the time and tap Save."
                ):
                    yield event
                return
            feature = commands.feature_action(
                text,
                self.screen if self.screen == "chat" and self.data.touring else visible_screen or self.screen,
                self.data.touring,
            )
            if feature:
                async for event in self._ui(feature):
                    yield event
                spoken = (
                    fastpath.FEATURE_GUIDE[self.language.code]
                    if isinstance(feature, act.Navigate) and feature.tour == "start"
                    else None
                )
                async for event in self._acknowledge_ui(text, spoken):
                    yield event
                return
            cycle_action = commands.cycle_action(
                text, visible_screen == "cycle", self.data.cycle_day, self.data.cycle_panel, self.data.cycle_editing
            )
            if cycle_action:
                if self.user.get("gender") == "male":
                    async for event in self._acknowledge_ui(
                        text, "Cycle tracking is hidden for this profile. You can change your settings in Profile."
                    ):
                        yield event
                    return
                async for event in self._ui(cycle_action):
                    yield event
                spoken = (
                    fastpath.PERIOD_GUIDE[self.language.code]
                    if isinstance(cycle_action, act.OpenPeriodLog)
                    and not any((cycle_action.flow, cycle_action.end, cycle_action.pain is not None))
                    else None
                )
                if self.language.code == "en-IN":
                    if isinstance(cycle_action, act.OpenCycleView):
                        if cycle_action.submit:
                            spoken = "I'll submit the open form. Check the result on screen."
                        elif cycle_action.draft:
                            spoken = "Review the entry on screen. You can say Save this entry when it's ready."
                        elif cycle_action.day and cycle_action.panel == "calendar":
                            spoken = "I selected that date on the calendar."
                        elif not cycle_action.month and cycle_action.panel in {"calendar", "patterns"}:
                            spoken = await self._period_summary()
                    elif spoken is None:
                        spoken = "I updated the form. Review it before saving."
                async for event in self._acknowledge_ui(text, spoken):
                    yield event
                return
            open_log = commands.period_log_request(text, visible_screen or "home")
            if (
                not open_log
                and commands.LOG_GUIDE.search(text)
                and (commands.LOG_TARGET.search(text) or commands.LOG_REFERENCE.search(text))
            ):
                history = await self._history()
                last_reply = history[-1]["text"] if history and history[-1]["role"] == "assistant" else ""
                open_log = commands.period_log_request(text, visible_screen or "home", last_reply)
            if open_log and not commands.DATE_HINT.search(text):
                async for event in self._ui(act.OpenPeriodLog(type="open_period_log")):
                    yield event
                spoken = fastpath.PERIOD_GUIDE[self.language.code]
                async for event in self._say([spoken]):
                    yield event
                async for event in self._drain():
                    yield event
                await self._remember(spoken)
                return
        workspace_panel = "providers" if visible_screen == "clinics" else self.data.workspace_panel
        edit = (
            commands.workspace_action(text, workspace_panel)
            if visible_screen in {"workspace", "clinics"} and not flag
            else None
        )
        opened = commands.open_glance(text, self.data.glance, glance.SCREENS)
        if not opened and self.screen == "voice" and self.user.get("gender") != "male":
            opened = commands.glance_request(text)
        if not opened and self.screen == "voice" and self.user.get("gender") != "male" and not flag:
            opened = commands.care_request(text, bool(self.user.get("pregnant")))
        quick = [opened] if opened else [edit] if edit else commands.detect(text)
        care = isinstance(opened, act.ShowCarePath)
        for action in [] if (self.compound and not care) or self.read_only or authoring else quick:
            if self.setup_wait and not isinstance(action, (act.SetLanguage, act.SetDiscreet, act.EndConversation)):
                continue
            if self.data.external_chat and not isinstance(action, act.UI_TYPES):
                continue
            events = self._undo() if isinstance(action, act.UndoLast) else self._ui(action)
            async for event in events:
                yield event
        if not flag and self.data.voice_setup and self.ui_done and self.screen != "voice":
            async for event in self._acknowledge_ui(text):
                yield event
            return
        self.agreement = fastpath.agrees(text)
        self.flagged = flag is not None
        if flag:
            card = (
                None
                if self.data.external_chat
                else await cards.raise_emergency(self.c.store, self.user, flag.reason, flag.helplines)
            )
            if card:
                yield {"type": "card", "card": card}
        snapshot = await home.snapshot(self.c.store, self.user) if flag else await self.snapshot_task
        quick = (
            fastpath.intent(text, self.language.code)
            if snapshot["pending_cards"] and not flag and not self.data.voice_setup
            else None
        )
        if quick and not self.data.external_chat:
            async for event in self._fast(text, quick, snapshot["pending_cards"][0]):
                yield event
            return
        async for event in self._converse(text, snapshot, history):
            yield event

    async def _rename_reminder(self, text: str, old_title: str, new_title: str) -> AsyncIterator[Event]:
        snapshot = await self.snapshot_task
        matches = [
            item
            for item in snapshot["reminders"]
            if " ".join(item.get("title", "").casefold().split()) == " ".join(old_title.casefold().split())
        ]
        if len(matches) != 1 or not new_title or len(new_title) > 120:
            message = (
                "More than one reminder has that name. Open Reminders and select the one to edit."
                if len(matches) > 1
                else "Say the full current reminder name and the new name."
            )
            async for event in self._acknowledge_ui(text, message):
                yield event
            return
        try:
            await reminders.rename(self.c.store, self.user["id"], matches[0]["id"], new_title)
        except (reminders.ReminderMissing, reminders.ReminderConflict):
            async for event in self._acknowledge_ui(text, "That reminder changed. Check Reminders and try again."):
                yield event
            return
        async for event in self._ui(act.Navigate(type="navigate", screen="reminders")):
            yield event
        async for event in self._acknowledge_ui(text, "I renamed the reminder. The schedule is the same."):
            yield event

    async def _fast(self, text: str, kind: str, card: Doc) -> AsyncIterator[Event]:
        action = (
            act.ConfirmCard(type="confirm_card", card_id=card["id"])
            if kind == "yes"
            else act.CancelCard(type="cancel_card", card_id=card["id"])
        )
        spoken = fastpath.reply(kind, self.language.code)
        if kind == "yes" and card["type"] == "appointment" and clinic_call.available(self.user, self.c.settings):
            async for event in self._apply([action]):
                if event.get("card", {}).get("result", {}).get("clinic_request"):
                    spoken = fastpath.CLINIC_REQUESTED[self.language.code]
                yield event
            async for event in self._say([spoken]):
                yield event
            await self._remember(spoken)
            return
        async for event in self._say([spoken]):
            yield event
        async for event in self._apply([action]):
            yield event
        await self._remember(spoken)
        async for event in self._drain():
            yield event

    async def _said_earlier(self, text: str) -> bool:
        plain = _plain(text)
        return any(_plain(m["text"]) == plain for m in (await self._history())[-12:] if m["role"] == "user")

    async def _history(self) -> list[Doc]:
        messages = await conversation.messages(self.c.store, self.user["id"], limit=120)
        return [message for message in messages if message["id"] != self.message_id]

    async def _converse(self, text: str, snapshot: Doc, history: list[Doc] | None) -> AsyncIterator[Event]:
        if not self.c.groq.configured:
            if self.ui_done:
                async for event in self._acknowledge_ui(text):
                    yield event
            else:
                yield {"type": "error", "code": "key_not_set", "message": "AI key not set (GROQ_API_KEYS)."}
            return
        if PROFILE_QUESTION.search(text) and self.language.code == "en-IN":
            if not self.data.external_chat:
                async for event in self._ui(act.Navigate(type="navigate", screen="profile")):
                    yield event
            line = self._profile_line()
            async for event in self._say(re.split(r"(?<=\.)\s+", line)):
                yield event
            await self._remember(line)
            async for event in self._drain():
                yield event
            return
        name = self.user.get("name")
        if name and NAME_QUESTION.search(text) and self.language.code in {"en-IN", "hi-IN"}:
            line = {"en-IN": f"Your name is {name}.", "hi-IN": f"आपका नाम {name} है।"}.get(self.language.code)
            async for event in self._say([line or name]):
                yield event
            await self._remember(line or name)
            async for event in self._drain():
                yield event
            return
        if history is None:
            history = await self._history()
        recent = [m["text"] for m in history if m["role"] == "user"][-1:]
        earlier = [m["text"] for m in history if m["role"] == "assistant"][-3:]
        self.said_before = {_plain(part) for said in earlier for part in re.split(r"(?<=[.!?।])\s+", said)}
        self.emergency_answered = any(HELPLINE.search(said) for said in earlier[-2:])
        if re.search(r"\b(?:repeat|again|once more|didn'?t (?:hear|get|understand))\b|फिर से|दोबारा", text, re.I):
            self.said_before = set()
        self.closed_before = any(CLOSER.search(said) for said in earlier[-2:])
        name = str(self.user.get("name") or "").strip()
        self.vocative = (
            re.compile(rf"^{re.escape(name)}\s*,\s*|,\s*{re.escape(name)}\s*(?=[,.!?]|$)", re.I)
            if name and earlier and name.lower() in earlier[-1].lower()
            else None
        )
        self.requested = any(fastpath.requests(said) for said in [text, *recent])
        remembered = await self.memory_task
        if not self.data.external_chat and (self.screen == "cycle" or self.underlying_screen == "cycle"):
            remembered = {**remembered, **await self._cycle_context(snapshot)}
        payload = self._payload(text, snapshot, conversation.select_history(history, text), remembered)
        visual_task = (
            asyncio.create_task(
                visual.design(self.c.groq, self.c.settings.llm_model, text, self.language.name, self.user.get("age"))
            )
            if self.screen == "voice" and not (self.flagged or self.read_only or self.user.get("gender") == "male")
            else None
        )
        splitter, sentences = ReplySplitter(), SentenceBuffer()
        clinic_available = clinic_call.available(self.user, self.c.settings)
        deferred = []
        try:
            async with asyncio.timeout(25):
                async for delta in self.c.groq.stream_chat(payload):
                    self.clock.mark("llm_first_token")
                    speech = splitter.feed(delta)
                    if splitter.actions_pending():
                        self.clock.mark("actions")
                        async for event in self._apply(act.parse(splitter.actions())):
                            yield event
                    batch = sentences.feed(speech)
                    if clinic_available and any(isinstance(action, act.BookAppointment) for action in self.held):
                        deferred.extend(batch)
                    else:
                        async for event in self._say(batch):
                            yield event
        except (ProviderUnavailable, TimeoutError) as error:
            logger.warning("Voice model stream ended early: %s", type(error).__name__)
        self.clock.mark("llm_done")
        batch = sentences.feed(splitter.finish()) + sentences.flush()
        if splitter.actions_pending() or not self.applied:
            async for event in self._apply(act.parse(splitter.actions())):
                yield event
        clinic_flow = clinic_available and any(isinstance(action, act.BookAppointment) for action in self.held)
        if not clinic_flow:
            async for event in self._say(deferred + batch):
                yield event
        clinic_reply = None
        async for event in self._settle(splitter.spoken):
            if event.get("card", {}).get("result", {}).get("clinic_request"):
                clinic_reply = fastpath.CLINIC_REQUESTED[self.language.code]
            yield event
        if clinic_flow:
            async for event in self._say([clinic_reply] if clinic_reply else deferred + batch):
                yield event
        async for event in self._rescue_concern(text):
            yield event
        if visual_task:
            shown = None
            if not self.ui_done:
                try:
                    async with asyncio.timeout(8):
                        shown = await visual_task
                except TimeoutError:
                    shown = None
            visual_task.cancel()
            if shown:
                self.ui_done.append(shown)
                yield {"type": "ui", "action": shown}
        spoken = clinic_reply or (splitter.spoken if any(ch.isalnum() for ch in splitter.spoken) else "")
        if not self.audio_tasks and self.dropped:
            self.said_before, self.closed_before, self.vocative = set(), False, None
            fallback = (
                ["I'm right here with you. Tell me what you would like to do now."]
                if self.language.code == "en-IN"
                else self.dropped[-1:]
            )
            async for event in self._say(fallback):
                yield event
        if not self.audio_tasks:
            if not (self.saved_now or self.ui_done):
                logger.warning("Voice model produced neither speech nor a usable app action")
                yield {
                    "type": "error",
                    "code": "llm_unavailable",
                    "message": "The reply didn't come through. Tap Retry.",
                }
                return
            spoken = fastpath.reply("yes", self.language.code)
            async for event in self._say([spoken]):
                yield event
        await self._remember(spoken)
        async for event in self._drain():
            yield event

    def _explicit_document_edit(self, text: str) -> act.DocumentDraft | None:
        current = self.data.document_draft
        if current is None:
            return None
        edit = re.fullmatch(
            r"(?:edit (?:that |the )?(?:same )?(?:[^.!?]+ )?document[.!?] +)?"
            r'(?:change|rename) the title to [“"]?([^”".!?]+?)[”"]?'
            r"(?: and add a (?:(?:schedule|table) )?row(?: for)? "
            r"((?:[01]?\d|2[0-3]):[0-5]\d) and ([^.!?]+))?[.!?]*"
            r"(?: +keep the original[^.!?]*[.!?]*)?",
            text.strip(),
            re.I,
        )
        if not edit or not edit[1].strip() or len(edit[1].strip()) > 100 or " and add " in edit[1].lower():
            return None
        sections = current.sections
        if edit[2]:
            matching = [index for index, section in enumerate(sections) if len(section.columns) == 2]
            if len(matching) != 1:
                return None
            index = matching[0]
            section = sections[index]
            if len(section.rows) >= 12 or len(edit[3].strip()) > 160:
                return None
            sections = [
                *sections[:index],
                section.model_copy(update={"rows": [*section.rows, [edit[2], edit[3].strip()]]}),
                *sections[index + 1 :],
            ]
        return current.model_copy(update={"title": edit[1].strip(), "sections": sections})

    async def _document_turn(self, text: str) -> AsyncIterator[Event]:
        if explicit := self._explicit_document_edit(text):
            async for event in self._deliver_document(text, explicit):
                yield event
            return
        current = self.data.document_draft
        context = {"request": text, "current_document_draft": current.model_dump() if current else None}
        if re.search(r"\b(?:cycle|period|menstrua\w*|diary|history)\b|पीरियड|माहवारी", text, re.I):
            context["her_health_record"] = await self._health_record()
        instructions = (
            f"Write an editable document in {self.language.name}, preserving any explicitly requested wording. "
            'Output only a JSON object {"title":"...","sections":[{"heading":"...","text":"...",'
            '"columns":["..."],"rows":[["..."]]}]}. Use at most 6 sections, '
            "never more than 3 columns and 12 rows per table, "
            "and keep each cell under 150 characters, summarising longer history. "
            "Use matching row lengths. Put lists in text with newline breaks. "
            "For edits return the complete revised document, keeping every untouched section and table row. "
            "Use the user's text and her_health_record as source material, with real dates and numbers from it. "
            "Do not add clinical facts, treatment advice, or appointment details that neither provides."
        )
        payload = {
            "model": self.c.settings.llm_model,
            "messages": [
                {"role": "system", "content": instructions},
                {"role": "user", "content": orjson.dumps(context).decode()},
            ],
            "temperature": 0.1,
            "max_completion_tokens": 3000,
            "response_format": {"type": "json_object"},
        }
        try:
            async with asyncio.timeout(25):
                raw = await self.c.groq.complete_structured(payload)
                clean = raw.strip().removeprefix("```json").removeprefix("```").removesuffix("```").strip()
                try:
                    document = act.DocumentDraft.model_validate_json(clean)
                except ValidationError as error:
                    fields = ", ".join(".".join(map(str, issue["loc"])) for issue in error.errors())
                    repair = {
                        "role": "system",
                        "content": (
                            f"The previous draft failed validation at {fields or 'the JSON root'}. "
                            "Return the full object with title and sections. "
                            "Each table row must be an array of text cells. "
                            "Columns and rows may be omitted for a section without a table."
                        ),
                    }
                    raw = await self.c.groq.complete_structured(
                        {
                            **payload,
                            "messages": [payload["messages"][0], repair, payload["messages"][1]],
                        }
                    )
                    clean = raw.strip().removeprefix("```json").removeprefix("```").removesuffix("```").strip()
                    document = act.DocumentDraft.model_validate_json(clean)
        except (ProviderNotConfigured, ProviderUnavailable, TimeoutError, ValidationError) as error:
            logger.warning("Document draft generation failed: %s %s", type(error).__name__, str(error)[:300])
            if not self.document_retried:
                self.document_retried = True
                async for event in self._document_turn(text):
                    yield event
                return
            yield {
                "type": "error",
                "code": "llm_unavailable",
                "message": "The document draft could not be created. Try again.",
            }
            return
        async for event in self._deliver_document(text, document):
            yield event

    async def _deliver_document(self, text: str, document: act.DocumentDraft) -> AsyncIterator[Event]:
        async for event in self._ui(act.DraftDocument(type="draft_document", document=document)):
            yield event
        words = (
            "The document draft is ready. You can edit it or download the PDF."
            if self.language.code == "en-IN"
            else None
        )
        async for event in self._acknowledge_ui(text, words):
            yield event

    async def _acknowledge_ui(self, text: str, spoken: str | None = None) -> AsyncIterator[Event]:
        if self.refused and not self.ui_done:
            if self.refusal_said:
                return
            self.refusal_said = True
            spoken = WOMENS_ONLY
        spoken = spoken or self._screen_line() or fastpath.UI_ACKNOWLEDGMENT[self.language.code]
        async for event in self._say([spoken]):
            yield event
        await self._remember(spoken)
        async for event in self._drain():
            yield event

    async def _memory(self) -> Doc:
        snapshot = await self.snapshot_task
        found, notes, earlier = await asyncio.gather(
            memory.facts(self.c.store, self.user, snapshot),
            memory.recent_notes(self.c.store, self.user),
            memory.summary(self.c.store, self.user["id"]),
        )
        return {"you_remember": found, "saved_before": notes, **({"earlier_conversations": earlier} if earlier else {})}

    async def _health_record(self) -> Doc:
        snapshot = await home.snapshot(self.c.store, self.user)
        days = await self.c.store.find("cycle_days", user_id=self.user["id"], limit=365)
        fields = ("symptoms", "mood", "pain", "flow", "sleep_hours", "medication")
        return {
            "periods": [
                {
                    "dates": " to ".join(filter(None, [period.get("start_date"), period.get("end_date")])),
                    "flow": period.get("flow"),
                    "pain": period.get("pain"),
                }
                for period in snapshot["periods"][:12]
            ],
            "cycle_summary": {
                key: value for key, value in snapshot["cycle"].items() if not isinstance(value, (list, dict))
            },
            "diary": [
                {"day": entry["day"], **{key: entry.get(key) for key in fields if entry.get(key)}}
                for entry in sorted(days, key=lambda item: item["day"], reverse=True)[:15]
            ],
        }

    async def _cycle_context(self, snapshot: Doc) -> Doc:
        selected = next((item for item in self.ui_done if item["type"] == "open_cycle_view"), {})
        day = selected.get("day") or self.data.cycle_day
        entry = await self.c.store.get("cycle_days", f"{self.user['id']}:{day}") if day else None
        fields = ("symptoms", "mood", "energy", "sleep_hours", "pain", "flow", "temperature_c", "weight_kg", "water_ml")
        return {
            "cycle_panel": selected.get("panel") or self.data.cycle_panel,
            "cycle_selected_day": day,
            "cycle_selected_day_entry": {key: entry.get(key) for key in fields} if entry else None,
            "cycle_recent_periods": [
                {key: period.get(key) for key in ("start_date", "end_date", "flow", "pain")}
                for period in snapshot["periods"][:6]
            ],
        }

    def _payload(self, text: str, snapshot: Doc, history: list[Doc], remembered: Doc) -> Doc:
        context = {
            **prompt.build_context(self.user, snapshot, include_preferences=not self.data.external_chat),
            **remembered,
            "current_screen": self.screen,
            "visible_now": self.data.visible or self.screen,
            "now_showing_after_this_reply": self._now_showing(),
            "keep_screen_and_records_unchanged": self.read_only,
            "multi_step_request": self.compound,
            "done_just_now_because_she_asked": self.ui_done,
        }
        if self.data.provider_search and not self.data.external_chat:
            context["provider_search"] = self.data.provider_search
        if self.data.document_draft and not self.data.external_chat:
            context["current_document_draft"] = self.data.document_draft.model_dump()
        if self.data.voice_setup:
            context["voice_setup"] = {
                "new_profile": not self.user.get("onboarded"),
                "gender": self.user.get("gender"),
                "cycle_word_set": bool(self.user.get("period_alias")),
            }
        if self.screen == "chat" and self.data.touring:
            context["feature_tour"] = {
                "current_step": self.data.tour_step,
                "total_steps": self.data.tour_total,
                "highlighted_feature": self.data.tour_feature,
            }
        if self.screen in {"chat", "voice"} and self.underlying_screen:
            context["underlying_screen"] = self.underlying_screen
        visible = self.underlying_screen if self.screen in {"chat", "voice"} else self.screen
        if visible == "workspace" and self.data.body_region:
            context["body_map_selection"] = self.data.body_region
        if visible == "workspace" and self.data.workspace_panel:
            context["workspace_panel"] = self.data.workspace_panel
            if self.data.workspace_panel == "research":
                context["anatomy_topic"] = self.data.anatomy_topic
                context["anatomy_model"] = self.data.anatomy_model
        if self.data.external_chat:
            context = {
                **{key: value for key, value in context.items() if key not in SCREEN_KEYS},
                "channel": "WhatsApp",
                "emergency": self.flagged,
            }
        recent = next((m["text"] for m in reversed(history) if m.get("role") == "user"), "")
        modules = prompt.route(text, recent, context)
        system = {"role": "system", "content": prompt.system_prompt(self.language, context, modules)}
        messages = [
            system,
            *prompt.fit(prompt.history(history), prompt.tokens(system["content"]) + prompt.tokens(text)),
            {"role": "user", "content": text},
        ]
        model = self.c.settings.llm_model
        options = prompt.model_options(model)
        return {
            "model": model,
            "messages": messages,
            "temperature": 0.5,
            "max_completion_tokens": prompt.REPLY_TOKENS,
            **options,
        }

    async def _send_whatsapp(self, text: str) -> AsyncIterator[Event]:
        line = await self._deliver_whatsapp(text)
        if line is None:
            yield {"type": "prepare_doctor_note_send"}
            return
        async for event in self._say(re.split(r"(?<=[.!?])\s+", line)):
            yield event
        await self._remember(line)
        async for event in self._drain():
            yield event

    async def _deliver_whatsapp(self, text: str) -> str | None:
        command, *quote = re.split(r":|\bsaying\b|\bthat says\b", text, maxsplit=1, flags=re.I)
        quoted = quote[0] if quote else ""
        if re.search(r"\b(?:don't|do not|stop|cancel|never)\b|मत भेज", command, re.I):
            return "Okay. I haven't sent anything."
        if re.search(r"\b(?:send|share|forward)\b.*\bto (?!me\b|my (?:phone|whats ?app)\b|myself\b)\w+", command, re.I):
            return "I can send to your own linked WhatsApp. Approve doctor sharing on the Doctor note page."
        location = self.underlying_screen if self.screen in {"chat", "voice"} else self.screen
        if self.data.visible in {"doctor", "doctor note", "benefits"}:
            location = self.data.visible.replace("doctor note", "doctor")
        file = None
        body = quoted.strip()[:1500]
        label = "message"
        try:
            if not body and re.search(r"\b(?:prescription|report)\b|रिपोर्ट|पर्ची", command, re.I):
                kind = "prescription" if re.search(r"prescription|पर्ची", command, re.I) else "report"
                matches = await whatsapp_documents.sources(self.c.store, self.user, kind)
                if not matches:
                    return f"I couldn't find a saved {kind} photo. Upload it in Documents first."
                if len(matches) > 1 and not re.search(r"\b(?:latest|newest|last|most recent)\b|नवीनतम", command, re.I):
                    return f"You have more than one saved {kind}. Say latest {kind} to send the newest one."
                file = await whatsapp_documents.photo_file(self.c.store, self.user, matches[0])
                if not file:
                    return f"I couldn't load the original {kind}."
                label = f"saved {kind}"
            elif not body and (
                re.search(r"\b(?:doctor note|clinical summary|health brief)\b|डॉक्टर.*नोट", command, re.I)
                or location == "doctor"
                and re.search(r"\b(?:it|this|note|pdf)\b", command, re.I)
            ):
                note = await doctor_note.latest(self.c.store, self.user)
                if not note:
                    return "Open Doctor note and prepare your note before sending it."
                if self.data.external_chat:
                    return "Ask for the doctor note PDF from the Sakhi app."
                file = await whatsapp_documents.note_file(self.c.store, note, self.user)
                if not file:
                    return None
                label = "doctor note PDF"
            elif not body and (
                re.search(r"\b(?:benefits|schemes|yojana)\b|योजना", command, re.I) or location == "benefits"
            ):
                body = benefits.message(self.user) or ""
                label = "list of benefits"
            elif not body and self.data.document_draft and re.search(r"\b(?:it|this|draft|document)\b", command, re.I):
                draft = self.data.document_draft
                body = "\n\n".join(
                    [
                        draft.title,
                        *[
                            "\n".join(
                                filter(
                                    None,
                                    [
                                        section.heading,
                                        section.text,
                                        " | ".join(section.columns),
                                        *[" | ".join(row) for row in section.rows],
                                    ],
                                )
                            )
                            for section in draft.sections
                        ],
                    ]
                )
                if len(body) > 8500:
                    return "This draft is too long to send as a chat message. Download it from the document preview."
                label = "current draft"
            if file:
                if self.data.external_chat:
                    return "Ask for that attachment from the Sakhi app so I can send it to your linked WhatsApp."
                status = await whatsapp_out.send_file(
                    self.c.store,
                    self.c.settings,
                    self.user,
                    file,
                    accompanying_note="Here is your Sakhi doctor note." if label == "doctor note PDF" else None,
                )
                if status in {"failed", "undelivered"}:
                    return "WhatsApp did not accept the attachment. Send Sakhi a WhatsApp message, then try again."
                return f"I submitted your {label} to WhatsApp."
            if not body:
                return "What would you like me to send to your WhatsApp?"
            if self.data.external_chat:
                return body
            await whatsapp_out.send(self.c.store, self.c.settings, self.user, body)
        except whatsapp_out.NotLinked:
            return "Link WhatsApp in Profile and send Sakhi a message there first. Then ask me again."
        except (httpx.HTTPError, ValueError):
            return "I couldn't verify the WhatsApp send. Check your chat, or message Sakhi there and try again."
        return f"I submitted your {label} to WhatsApp."

    def _profile_line(self) -> str:
        user = self.user
        known = [
            f"Your name is {user['name']}." if user.get("name") else "",
            f"You are {user['age']}." if user.get("age") else "",
            f"You live in {user['city']}." if user.get("city") else "",
            "You are pregnant." if user.get("pregnant") else "",
            f"Your due date is {user['due_date']}." if user.get("due_date") else "",
        ]
        missing = [label for label, key in (("age", "age"), ("city", "city"), ("name", "name")) if not user.get(key)]
        opened = "" if self.data.external_chat else "Your profile is open. "
        gaps = f" Your {' and '.join(missing)} {'is' if len(missing) == 1 else 'are'} not saved yet." if missing else ""
        return (opened + " ".join(part for part in known if part) + gaps).strip()

    def _screen_line(self) -> str | None:
        if self.language.code != "en-IN" or not self.ui_done:
            return None
        done = self.ui_done[-1]
        if done["type"] == "navigate" and done.get("meal"):
            return (
                "I've opened the meal planner with that request. Your plan options will appear on screen in a moment, "
                "and you can pick one or ask me to change it."
            )
        screen = done.get("screen") if done["type"] == "navigate" else done["type"]
        return SCREEN_LINES.get(str(screen))

    def _now_showing(self) -> str | None:
        for done in reversed(self.ui_done):
            kind = done["type"]
            if kind == "navigate":
                tour = done.get("tour")
                return f"{done.get('screen')} screen" + (" with the app tour" if tour in {"start", "next"} else "")
            if kind in {"show_body_map", "edit_body_map"}:
                region = done.get("region")
                return "3D body map" + (f" with {region} marked" if region else "")
            if kind in {"open_cycle_view", "open_period_log"}:
                return f"cycle tracker, {done.get('panel') or 'period log'}"
            if kind == "new_chat":
                return "a new empty chat"
            if kind == "start_tour":
                return "chat with the app tour"
        return None

    async def _say(self, sentences: list[str]) -> AsyncIterator[Event]:
        if self.refused and not self.ui_done and sentences != [WOMENS_ONLY]:
            if self.refusal_said:
                return
            self.refusal_said = True
            sentences = [WOMENS_ONLY]
        for raw in sentences:
            sentence = re.sub(r"[#*_`>|~]+|^\s*[-•]\s*|\[(.*?)\]\(.*?\)", r"\1", raw.replace("\\n", " ")).strip()
            sentence = self._private_words(sentence)
            if any(done["type"] in {"show_plan", "show_match"} for done in self.ui_done):
                sentence = BOOKED.sub(lambda m: "requested" if m[0][0].islower() else "Requested", sentence)
            if not any(ch.isalnum() for ch in sentence):
                continue
            if not self.ui_done and CLAIM.search(sentence):
                continue
            if not (self.acted or self.saved_now) and SAVE_CLAIM.search(sentence):
                continue
            self.dropped.append(sentence)
            if SAVE_CLAIM.search(sentence):
                self.claimed = True
            if len(sentence.split()) > 4 and _repeated(sentence, self.said_before):
                continue
            if self.closed_before and CLOSER.search(sentence) and self.audio_tasks:
                continue
            if self.vocative:
                trimmed, changed = self.vocative.subn("", sentence, count=1)
                if changed:
                    sentence = trimmed.strip(" ,")
                    sentence = sentence[:1].upper() + sentence[1:]
                if not any(ch.isalnum() for ch in sentence):
                    continue
            index = len(self.audio_tasks)
            self.audio_tasks.append(asyncio.create_task(self._voice(sentence)))
            yield {"type": "text", "index": index, "text": sentence}
        while self.sent_audio < len(self.audio_tasks) and self.audio_tasks[self.sent_audio].done():
            yield self._audio_event(self.sent_audio, self.audio_tasks[self.sent_audio].result())
            self.sent_audio += 1

    async def _voice(self, sentence: str) -> bytes | None:
        if not self.data.speak:
            return None
        try:
            return await asyncio.wait_for(self.c.tts.speak(sentence, self.language.code), timeout=12)
        except (ProviderUnavailable, ProviderNotConfigured, TimeoutError):
            return None

    async def _drain(self) -> AsyncIterator[Event]:
        while self.sent_audio < len(self.audio_tasks):
            audio = await self.audio_tasks[self.sent_audio]
            yield self._audio_event(self.sent_audio, audio)
            self.sent_audio += 1

    def _audio_event(self, index: int, audio: bytes | None) -> Event:
        if index == 0:
            self.clock.mark("first_audio")
        encoded = base64.b64encode(audio).decode() if audio else None
        return {"type": "audio", "index": index, "mime": "audio/mpeg", "data": encoded}

    async def _period_summary(self) -> str:
        periods = sorted(
            await self.c.store.find("periods", user_id=self.user["id"], limit=24),
            key=lambda period: period["start_date"],
            reverse=True,
        )
        if not periods:
            return (
                "Your calendar is open, but there are no periods logged yet. Just tell me when your last one "
                "started, and how long it lasted, and I'll add it for you."
            )
        latest = date.fromisoformat(periods[0]["start_date"]).strftime("%-d %B")
        lengths = [
            (date.fromisoformat(p["end_date"]) - date.fromisoformat(p["start_date"])).days + 1
            for p in periods
            if p.get("end_date")
        ]
        gaps = [
            (date.fromisoformat(a["start_date"]) - date.fromisoformat(b["start_date"])).days
            for a, b in zip(periods, periods[1:], strict=False)
        ]
        parts = [
            f"I've opened your calendar. You have {len(periods)} periods logged.",
            f"The latest started on {latest}.",
        ]
        if lengths:
            parts.append(f"They usually last about {round(sum(lengths) / len(lengths))} days.")
        if gaps:
            parts.append(f"Your cycles have been around {round(sum(gaps) / len(gaps))} days apart.")
        parts.append("Would you like me to explain what this pattern means for you?")
        return " ".join(parts)

    def _private_words(self, sentence: str) -> str:
        alias = str(self.user.get("period_alias") or "").strip()
        if not alias or self.user.get("gender") == "male":
            return sentence
        return PERIOD_WORDS.sub(alias, sentence)

    def _womens_only(self, action: act.Action) -> bool:
        if self.user.get("gender") != "male":
            return False
        if isinstance(action, (act.LogConcern, act.BookAppointment)) and action.specialty in WOMENS_SPECIALTIES:
            action.specialty = "general"
            return False
        if isinstance(action, (act.LogPeriod, act.OpenPeriodLog, act.OpenCycleView)):
            return True
        if isinstance(action, act.Navigate) and action.screen in {"cycle", "benefits"}:
            return True
        return isinstance(action, act.UpdateProfile) and bool(action.pregnant or action.due_date or action.period_alias)

    async def _ui(self, action: act.Action) -> AsyncIterator[Event]:
        if (
            isinstance(action, (act.Navigate, act.OpenCycleView))
            and any(done["type"] == "show_glance" for done in self.ui_done)
            and not commands.OPEN_PAGE.search(self.heard)
        ):
            return
        if (
            isinstance(action, act.Navigate)
            and self.screen == "voice"
            and action.screen in glance.SCREENS
            and not (action.tour or action.city or action.meal or action.diet)
            and not commands.OPEN_PAGE.search(self.heard)
        ):
            action = act.ShowGlance(type="show_glance", kind=action.screen)  # type: ignore[arg-type]
        if self._womens_only(action):
            self.refused = True
            return
        if not self.compound and any(done["type"] == action.type for done in self.ui_done):
            return
        if isinstance(action, act.EndConversation) and not commands.END.search(self.heard):
            return
        if isinstance(action, act.Navigate) and action.tour == "start" and action.screen != "chat":
            action = action.model_copy(update={"screen": "chat"})
        if (
            isinstance(action, act.SetLanguage)
            and action.language == self.language.code
            and action.language == self.user.get("language")
        ):
            return
        if (
            isinstance(action, act.ShowBodyMap)
            and self.data.body_region
            and action.region in {None, self.data.body_region}
        ):
            return
        if (
            not self.compound
            and isinstance(action, (act.Navigate, act.OpenResearch))
            and any(done["type"] in {"find_providers", "open_period_log", "open_cycle_view"} for done in self.ui_done)
        ):
            return
        if self.user.get("gender") == "male" and (
            isinstance(action, (act.OpenPeriodLog, act.OpenCycleView))
            or (isinstance(action, act.Navigate) and action.screen == "cycle")
        ):
            return
        if self.data.external_chat:
            if not isinstance(
                action,
                (
                    act.Navigate,
                    act.OpenCareSummary,
                    act.FindProviders,
                    act.ShowBodyMap,
                    act.OpenDocumentReview,
                    act.OpenResearch,
                ),
            ):
                return
            payload = action.model_dump()
        else:
            payload, self.user = await ui.apply(self.c.store, self.user, action)
        if payload is not None and isinstance(action, act.ShowInsight):
            payload = {"type": "show_insight", **insights.card(action.topic)}
        if payload is not None and isinstance(action, act.ShowCarePath):
            payload = {
                "type": "show_care_path",
                "focus": action.focus,
                **yoga.care_path(action.concern, self.user, action.minutes, action.on_period),
            }
        if payload is not None and isinstance(action, act.ShowGlance):
            payload = {"type": "show_glance", **await glance.build(self.c.store, self.user, action.kind)}
        if payload is None:
            return
        self.ui_done.append(payload)
        self.clock.mark("ui")
        if isinstance(action, act.SetLanguage):
            self.language = resolve(action.language)
        if isinstance(action, act.Navigate):
            if action.screen == "chat" and self.screen != "chat":
                self.underlying_screen = self.screen
            self.screen = action.screen
        if isinstance(action, (act.OpenPeriodLog, act.OpenCycleView)):
            self.screen = "cycle"
        if isinstance(
            action, (act.ShowBodyMap, act.OpenDocumentReview, act.OpenResearch, act.FindProviders, act.OpenCareSummary)
        ):
            self.screen = "workspace"
        yield {"type": "ui", "action": payload}

    async def _finish_voice_setup(self, tour: Literal["start"] | None = None) -> AsyncIterator[Event]:
        if not self.data.voice_setup or self.screen != "voice" or self.flagged or self.setup_wait:
            return
        if not self.user.get("onboarded"):
            self.user = await users.update(self.c.store, self.user, {"onboarded": True})
            yield {"type": "profile", "profile": {"onboarded": True}}
        async for event in self._ui(act.Navigate(type="navigate", screen="chat", tour=tour)):
            yield event

    async def _apply(self, actions: list[act.Action]) -> AsyncIterator[Event]:
        self.applied = True
        actions = [action for action in actions if not self._womens_only(action)]
        if any(isinstance(action, act.RunPlan) for action in actions):
            actions = [action for action in actions if isinstance(action, act.RunPlan)][:1]
        elif any(isinstance(action, act.FindBestCare) for action in actions):
            actions = [action for action in actions if isinstance(action, act.FindBestCare)][:1]
        for action in actions:
            if not isinstance(action, act.UI_TYPES):
                self.acted = True
            if self.read_only and not isinstance(action, act.ShowInfo):
                continue
            if isinstance(action, act.CompleteVoiceSetup):
                async for event in self._finish_voice_setup():
                    yield event
                continue
            if (
                self.setup_wait
                and isinstance(action, act.UI_TYPES)
                and not isinstance(action, (act.SetLanguage, act.SetDiscreet, act.EndConversation))
            ):
                continue
            if (
                isinstance(action, act.OpenCycleView)
                and action.submit
                and not (
                    self.explicit_submit
                    and (
                        self.data.cycle_editing
                        or any(
                            done["type"] == "open_period_log"
                            or (done["type"] == "open_cycle_view" and done.get("draft"))
                            for done in self.ui_done
                        )
                    )
                )
            ):
                continue
            if isinstance(action, act.UI_TYPES):
                async for event in self._ui(action):
                    yield event
                continue
            if self.data.external_chat:
                continue
            if isinstance(action, act.FindBestCare):
                if any(done["type"] == "show_match" for done in self.ui_done):
                    continue
                try:
                    found, saved = await match.run(self.c.store, self.c.settings, self.user, action)
                except places.PlacesUnavailable:
                    continue
                self.saved_now = bool(saved)
                payload = {"type": "show_match", "match": found}
                self.ui_done.append(payload)
                yield {"type": "ui", "action": payload}
                continue
            if isinstance(action, act.RunPlan):
                if any(done["type"] == "show_plan" for done in self.ui_done):
                    continue
                plan, saved = await plans.run(self.c.store, self.user, action)
                self.saved_now = bool(saved)
                payload = {"type": "show_plan", "plan": plan}
                self.ui_done.append(payload)
                yield {"type": "ui", "action": payload}
                continue
            if isinstance(action, act.UndoLast):
                async for event in self._undo():
                    yield event
                continue
            if isinstance(action, act.Emergency) and (self.flagged or self.emergency_answered):
                continue
            if isinstance(action, act.SAVING_TYPES):
                self.held.append(action)
                continue
            try:
                card, self.user = await cards.handle(self.c.store, self.user, action)
            except cards.CardError:
                continue
            if card.pop("repeat", False):
                continue
            if isinstance(action, act.UpdateProfile):
                fields = ("name", "age", "city")
                fields += tuple(
                    key for key in ("gender", "period_alias", "profile_preferences") if getattr(action, key) is not None
                )
                yield {"type": "profile", "profile": {key: self.user.get(key) for key in fields}}
                continue
            yield {"type": "card", "card": card}

    async def _undo(self) -> AsyncIterator[Event]:
        if any(done["type"] == "undo_last" for done in self.ui_done):
            return
        card = await cards.undo_last(self.c.store, self.user)
        self.ui_done.append({"type": "undo_last", "what": card["title"] if card else None})
        if card:
            yield {"type": "card", "card": card}

    async def _rescue_concern(self, text: str) -> AsyncIterator[Event]:
        if self.acted or self.saved_now or self.read_only or self.data.external_chat:
            return
        if not (fastpath.requests(text) and SYMPTOM.search(text)) or OTHER_INTENT.search(text) or "?" in text:
            return
        summary = re.sub(r"[,.]?\s*(?:please\s+)?(?:note|save|log|record|add)\b.*$", "", text, flags=re.I).strip(" ,.")
        action = act.LogConcern(type="log_concern", summary=(summary or text)[:400], agreed=True)
        if self._womens_only(action) is True:
            return
        try:
            card, self.user = await cards.handle(self.c.store, self.user, action)
        except cards.CardError:
            return
        if card.pop("repeat", False):
            return
        self.saved_now = True
        yield {"type": "card", "card": card}
        if not self.claimed:
            async for event in self._say(["I've saved that for your care team."]):
                yield event

    async def _settle(self, spoken: str) -> AsyncIterator[Event]:
        asking = "?" in spoken
        held, self.held = self.held, []
        for action in held:
            if isinstance(action, act.LogPeriod) and (
                self.user.get("gender") == "male" or any(done["type"] == "open_period_log" for done in self.ui_done)
            ):
                continue
            if not (action.agreed or self.agreement or self.requested or not asking):
                continue
            action.agreed = True
            try:
                card, self.user = await cards.handle(self.c.store, self.user, action)
            except cards.CardError:
                continue
            if not card.pop("repeat", False):
                self.saved_now = True
                yield {"type": "card", "card": card}

    async def _remember(self, reply: str) -> None:
        if reply and not self.data.external_chat:
            memory.schedule_summary(self.c.store, self.c.groq, self.c.settings.llm_model, self.user["id"])
        if reply:
            await self.c.store.put(
                "messages",
                {
                    "id": new_id("msg"),
                    "user_id": self.user["id"],
                    "role": "assistant",
                    "text": reply,
                    "ts": time.time(),
                },
            )
