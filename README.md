# CARE RELAY

Voice-first women's healthcare access and follow-up for India. A woman speaks in her own language about periods, PCOS, pregnancy, test results or medicines. Sakhi, the voice assistant, reads back what it understood, turns it into action cards (concern, appointment, reminder, period log, barrier, callback, referral) that she confirms by saying "haan", and a care coordinator follows every request until it is closed.

Theme: **Healthcare access**.

## Run it

```bash
docker compose up --build
```

Open http://localhost:8000. No `.env` and no keys are needed to see and use the app: demo login accepts any 10-digit number with code `123456`, `9000000001` signs in as a coordinator, and voice features show "key not set" until keys are added.

To enable voice, copy `.env.example` to `.env`, add `GROQ_API_KEYS` and `SARVAM_API_KEY`, then run `docker compose up --build` again.

## Live

| What | Where |
| --- | --- |
| Web app | https://carerelay-344920654513.asia-south1.run.app |
| Android APK | GitHub Releases (`carerelay-v1.0.0.apk`) |
| Demo patient | `90000 00002`, code `123456` |
| Demo coordinator | `90000 00001`, code `123456` |
| Real users | SMS OTP through Firebase phone authentication |

## What a user can do by voice

| Say (any of 11 languages) | Result |
| --- | --- |
| "Periods mein bahut dard hota hai" | Concern card routed to the right specialist |
| "Kal shaam 4 baje doctor se milna hai, video call pe" | Appointment card with the nearest partner facility and closest free slot |
| "Roz raat 9 baje iron ki goli yaad dilana" | Medicine reminder, scheduled as a phone notification in the APK |
| "Aaj mera period shuru hua" | Period log, cycle prediction, irregularity flag |
| "Bachchon ki wajah se hospital nahi ja pa rahi" | Barrier recorded, options offered (video consult, nearer facility, JSSK transport) |
| "Mujhe coordinator se baat karni hai" | Callback request in the coordinator queue |
| "Paas wale hospital mein bhej do" | Consent-based referral to a nearer facility |
| "Haan" / "Nahi" | Confirms or cancels the pending card in about 300 ms without calling the model |
| Danger signs (heavy bleeding, fainting, self-harm, violence) | Instant emergency card with 108, 102, 112, 14416, 181 call buttons and a critical coordinator task |

Coordinators see a priority queue, the patient snapshot and call button, and can dictate notes by voice. Every status change and note appears on the patient's timeline.

## Voice pipeline

1. The browser records with echo cancellation and an energy-based voice activity detector that ends the turn after 850 ms of silence.
2. `POST /v1/voice/turn` receives the audio and streams NDJSON events back on the same response.
3. Speech-to-text: Sarvam `saaras:v3` (about 250 ms), falling back to Groq `whisper-large-v3-turbo`.
4. The patient's context (profile, pending cards, appointments, reminders, cycle, nearby facilities) is fetched in parallel with transcription.
5. Groq `openai/gpt-oss-20b` streams the actions JSON first, then the spoken reply. Cards are created before speech starts.
6. Speech is cut into sentence chunks as tokens arrive; each chunk is sent to Sarvam `bulbul:v3` in parallel and played gaplessly through Web Audio in order.
7. Hands-free mode listens again when Sakhi finishes; tapping the orb interrupts her.

Measured on the deployed service: transcript 0.3 s, first token 0.5 s, first audio 0.6 to 1.5 s after the user stops speaking. Cached phrases and the yes/no fast path answer in 0.3 to 0.4 s.

Groq keys are pooled: requests rotate across all keys in `GROQ_API_KEYS`, a key that returns 429 rests for its `retry-after`, and a revoked key rests for an hour.

## Architecture

| Part | Stack |
| --- | --- |
| API | Python 3.12, FastAPI, httpx HTTP/2, Pydantic |
| Storage | SQLite (Docker) or Firestore (Cloud Run) behind one document-store interface |
| Web | React 19, TypeScript, Vite, no UI framework |
| Android | Capacitor 8 shell of the same web app, local notifications for reminders |
| Auth | Firebase phone OTP, verified server-side against Google's signing keys, then a 30-day session token |
| Hosting | Cloud Run `asia-south1`, scale to zero, secrets in Secret Manager |

```
backend/app
  agent/       prompt, streaming turn, actions, reply splitter, yes/no fast path
  api/         routes, session tokens, Firebase verification
  domain/      facilities, slots, cycle prediction, red-flag safety rules
  providers/   Groq (key pool), Sarvam
  services/    cards, effects, tasks, timeline, home snapshot
  store/       SQLite and Firestore document stores
  voice/       languages, STT router, cached TTS, sentence chunker, greetings
web/src
  lib/         API client, recorder, player, conversation hook, i18n
  screens/     Onboarding, Login, Home, Talk, Care, Cycle, Me, Coordinator
```

## Safety and privacy

- Sakhi never diagnoses or prescribes; specialist routing follows fixed rules in the prompt.
- Red-flag phrases in Hindi, Hinglish and English trigger emergency help before the model answers.
- Discreet mode replaces health words on screen and in notifications; quick-hide switches to a neutral notes screen.
- No audio is stored. "Delete my health data" removes conversations, cards, appointments, reminders and cycle history.
- Partner facilities and slots are demo data.

## Development

```bash
cd backend && uv venv -p 3.12 .venv && uv pip install -e ".[dev]" && .venv/bin/pytest
cd web && npm ci && npm run dev
```

`backend/scripts/probe.py` runs a voice turn against any deployment and prints per-event latency.

## Environment

All variables are listed with placeholders in [.env.example](.env.example).
