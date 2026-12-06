import asyncio
import base64
import time
from collections.abc import AsyncIterator
from dataclasses import dataclass, field

from app.agent import actions as act
from app.agent import commands, fastpath, prompt
from app.agent.splitter import ReplySplitter
from app.core.ids import new_id
from app.domain import safety
from app.providers.errors import ProviderNotConfigured, ProviderUnavailable
from app.services import cards, home, memory, ui
from app.services.container import Container
from app.store import Doc
from app.voice.languages import resolve
from app.voice.sentences import SentenceBuffer

Event = dict[str, object]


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
    external_chat: bool = False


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
        self.language = resolve(data.language)
        self.clock = Clock()
        self.audio_tasks: list[asyncio.Task[bytes | None]] = []
        self.sent_audio = 0
        self.flagged = False
        self.applied = False
        self.agreement = False
        self.requested = False
        self.held: list[act.Action] = []
        self.saved_now = False
        self.ui_done: list[dict[str, object]] = []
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
        if text is None:
            yield {"type": "error", "code": "stt_failed", "message": "Could not hear clearly. Please speak again."}
            return
        yield {"type": "transcript", "text": text, "ms": self.clock.marks.get("stt")}
        if not text.strip():
            yield {"type": "error", "code": "empty", "message": "No speech detected."}
            return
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
        history = None
        visible_screen = self.underlying_screen if self.screen in {"chat", "voice"} else self.screen
        if not self.data.external_chat and not flag:
            if self.language.code == "en-IN" and commands.VISIBLE_SCREEN.fullmatch(text.lower().strip(" .?!")):
                label = {
                    "cycle": "cycle tracker",
                    "care": "care team screen",
                    "workspace": "care workspace",
                    "voice": "live voice screen",
                }.get(self.screen, self.screen)
                async for event in self._acknowledge_ui(text, f"You're on the {label}."):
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
            if open_log:
                async for event in self._ui(act.OpenPeriodLog(type="open_period_log")):
                    yield event
                spoken = fastpath.PERIOD_GUIDE[self.language.code]
                async for event in self._say([spoken]):
                    yield event
                async for event in self._drain():
                    yield event
                await self._remember(text, spoken)
                return
        workspace_panel = "providers" if visible_screen == "clinics" else self.data.workspace_panel
        edit = (
            commands.workspace_action(text, workspace_panel)
            if visible_screen in {"workspace", "clinics"} and not flag
            else None
        )
        for action in [edit] if edit else commands.detect(text):
            if self.data.external_chat and not isinstance(action, act.UI_TYPES):
                continue
            events = self._undo() if isinstance(action, act.UndoLast) else self._ui(action)
            async for event in events:
                yield event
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
        quick = fastpath.intent(text, self.language.code) if snapshot["pending_cards"] and not flag else None
        if quick and not self.data.external_chat:
            async for event in self._fast(text, quick, snapshot["pending_cards"][0]):
                yield event
            return
        async for event in self._converse(text, snapshot, history):
            yield event

    async def _fast(self, text: str, kind: str, card: Doc) -> AsyncIterator[Event]:
        action = (
            act.ConfirmCard(type="confirm_card", card_id=card["id"])
            if kind == "yes"
            else act.CancelCard(type="cancel_card", card_id=card["id"])
        )
        spoken = fastpath.reply(kind, self.language.code)
        async for event in self._say([spoken]):
            yield event
        async for event in self._apply([action]):
            yield event
        async for event in self._drain():
            yield event
        await self._remember(text, spoken)

    async def _history(self) -> list[Doc]:
        messages = await self.c.store.find("messages", user_id=self.user["id"], limit=10)
        return sorted(messages, key=lambda message: message.get("ts", 0))

    async def _converse(self, text: str, snapshot: Doc, history: list[Doc] | None) -> AsyncIterator[Event]:
        if not self.c.groq.configured:
            if self.ui_done:
                async for event in self._acknowledge_ui(text):
                    yield event
            else:
                yield {"type": "error", "code": "key_not_set", "message": "AI key not set (GROQ_API_KEYS)."}
            return
        if history is None:
            history = [] if self.data.external_chat else await self._history()
        recent = [m["text"] for m in history if m["role"] == "user"][-1:]
        self.requested = any(fastpath.requests(said) for said in [text, *recent])
        remembered = await self.memory_task
        if not self.data.external_chat and (self.screen == "cycle" or self.underlying_screen == "cycle"):
            remembered = {**remembered, **await self._cycle_context(snapshot)}
        payload = self._payload(text, snapshot, history, remembered)
        splitter, sentences = ReplySplitter(), SentenceBuffer()
        try:
            async with asyncio.timeout(10):
                async for delta in self.c.groq.stream_chat(payload):
                    self.clock.mark("llm_first_token")
                    speech = splitter.feed(delta)
                    if splitter.actions_pending():
                        self.clock.mark("actions")
                        async for event in self._apply(act.parse(splitter.actions())):
                            yield event
                    async for event in self._say(sentences.feed(speech)):
                        yield event
        except (ProviderUnavailable, TimeoutError):
            if self.audio_tasks:
                async for event in self._drain():
                    yield event
            elif self.ui_done:
                async for event in self._acknowledge_ui(text):
                    yield event
            else:
                yield {
                    "type": "error",
                    "code": "llm_unavailable",
                    "message": "I couldn't finish that request. Try one step at a time.",
                }
            return
        self.clock.mark("llm_done")
        async for event in self._say(sentences.feed(splitter.finish()) + sentences.flush()):
            yield event
        if splitter.actions_pending() or not self.applied:
            async for event in self._apply(act.parse(splitter.actions())):
                yield event
        async for event in self._settle(splitter.spoken):
            yield event
        spoken = splitter.spoken if any(ch.isalnum() for ch in splitter.spoken) else ""
        if not self.audio_tasks:
            if not (self.saved_now or self.ui_done):
                yield {
                    "type": "error",
                    "code": "llm_unavailable",
                    "message": "I couldn't finish that request. Try one step at a time.",
                }
                return
            spoken = fastpath.reply("yes", self.language.code)
            async for event in self._say([spoken]):
                yield event
        async for event in self._drain():
            yield event
        await self._remember(text, spoken)

    async def _acknowledge_ui(self, text: str, spoken: str | None = None) -> AsyncIterator[Event]:
        spoken = spoken or fastpath.UI_ACKNOWLEDGMENT[self.language.code]
        async for event in self._say([spoken]):
            yield event
        async for event in self._drain():
            yield event
        await self._remember(text, spoken)

    async def _memory(self) -> Doc:
        if self.data.external_chat:
            return {}
        snapshot = await self.snapshot_task
        found, notes = await asyncio.gather(
            memory.facts(self.c.store, self.user, snapshot), memory.recent_notes(self.c.store, self.user)
        )
        return {"you_remember": found, "saved_before": notes}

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
            **prompt.build_context(self.user, snapshot),
            **remembered,
            "current_screen": self.screen,
            "done_just_now_because_she_asked": self.ui_done,
        }
        if self.screen in {"chat", "voice"} and self.underlying_screen:
            context["underlying_screen"] = self.underlying_screen
        if self.screen == "workspace" and self.data.body_region:
            context["body_map_selection"] = self.data.body_region
        if self.screen == "workspace" and self.data.workspace_panel:
            context["workspace_panel"] = self.data.workspace_panel
            if self.data.workspace_panel == "research":
                context["anatomy_topic"] = self.data.anatomy_topic
                context["anatomy_model"] = self.data.anatomy_model
        if self.data.external_chat:
            context = {"channel": "WhatsApp", "current_screen": "chat", "emergency": self.flagged}
        messages = [{"role": "system", "content": prompt.system_prompt(self.language, context)}]
        messages += prompt.history(history) + [{"role": "user", "content": text}]
        model = self.c.settings.llm_model
        options = prompt.model_options(model)
        return {"model": model, "messages": messages, "temperature": 0.3, "max_completion_tokens": 700, **options}

    async def _say(self, sentences: list[str]) -> AsyncIterator[Event]:
        for sentence in sentences:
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
            return await asyncio.wait_for(self.c.tts.speak(sentence, self.language.code), timeout=5)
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

    async def _ui(self, action: act.Action) -> AsyncIterator[Event]:
        if any(done["type"] == action.type for done in self.ui_done):
            return
        if isinstance(action, (act.Navigate, act.OpenResearch)) and any(
            done["type"] in {"find_providers", "open_period_log", "open_cycle_view"} for done in self.ui_done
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

    async def _apply(self, actions: list[act.Action]) -> AsyncIterator[Event]:
        self.applied = True
        for action in actions:
            if isinstance(action, act.OpenCycleView) and action.submit:
                continue
            if isinstance(action, act.UI_TYPES):
                async for event in self._ui(action):
                    yield event
                continue
            if self.data.external_chat:
                continue
            if isinstance(action, act.UndoLast):
                async for event in self._undo():
                    yield event
                continue
            if isinstance(action, act.Emergency) and self.flagged:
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
                yield {"type": "profile", "profile": {k: self.user.get(k) for k in ("name", "age", "city")}}
                continue
            yield {"type": "card", "card": card}

    async def _undo(self) -> AsyncIterator[Event]:
        if any(done["type"] == "undo_last" for done in self.ui_done):
            return
        card = await cards.undo_last(self.c.store, self.user)
        self.ui_done.append({"type": "undo_last", "what": card["title"] if card else None})
        if card:
            yield {"type": "card", "card": card}

    async def _settle(self, spoken: str) -> AsyncIterator[Event]:
        asking = "?" in spoken
        held, self.held = self.held, []
        for action in held:
            if isinstance(action, act.LogPeriod) and any(done["type"] == "open_period_log" for done in self.ui_done):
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

    async def _remember(self, text: str, reply: str) -> None:
        if self.data.external_chat:
            return
        uid = self.user["id"]
        await self.c.store.put(
            "messages", {"id": new_id("msg"), "user_id": uid, "role": "user", "text": text, "ts": time.time()}
        )
        if reply:
            await self.c.store.put(
                "messages", {"id": new_id("msg"), "user_id": uid, "role": "assistant", "text": reply, "ts": time.time()}
            )
