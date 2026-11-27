# API reference

Base path `/v1`. JSON unless noted. Authenticated routes need `Authorization: Bearer <session token>`.

## Public

| Method | Path | Purpose |
| --- | --- | --- |
| GET | `/health` | Liveness, store backend, healthy Groq key count |
| GET | `/config` | Firebase web config (or `null`), demo login flags, voice readiness, languages |
| POST | `/auth/demo` | `{phone, code}` demo sign-in; restricted to `DEMO_PHONES` when set |
| POST | `/auth/firebase` | `{id_token}` Firebase phone sign-in; returns session token |
| GET | `/voice/greeting?language=&first=` | Greeting audio (`audio/mpeg`) |
| GET | `/voice/greeting/text?language=&first=` | Greeting text |

## Patient

| Method | Path | Purpose |
| --- | --- | --- |
| GET | `/me` | Profile |
| PATCH | `/me` | Update name, age, city, lat, lon, language, pregnant, due_date, discreet, onboarded |
| DELETE | `/me/data` | Delete conversations, cards, appointments, reminders, periods, events, referrals |
| GET | `/home` | Profile, pending cards, upcoming appointments, reminders, cycle, periods, timeline, care status |
| GET | `/history` | Conversation messages, oldest first |
| POST | `/cards/{id}/confirm` | Confirm a proposed card and apply its effect |
| POST | `/cards/{id}/dismiss` | Cancel a proposed card |
| DELETE | `/reminders/{id}` | Stop a reminder |
| DELETE | `/appointments/{id}` | Cancel an appointment |
| POST | `/periods` | `{start_date?, flow?, pain?}` log a period; returns cycle summary |
| GET | `/facilities?specialty=` | Nearest partner facilities |

## Voice

| Method | Path | Purpose |
| --- | --- | --- |
| POST | `/voice/turn` | Multipart `audio` or `text`, plus `language`; streams NDJSON events |
| POST | `/voice/speak` | `{text, language}` returns `audio/mpeg` |
| POST | `/voice/transcribe` | Multipart `audio`, `language`; returns `{text}` |

Voice routes allow a burst of 15 requests per user, refilling one every 5 seconds.

### Turn events

| `type` | Fields | Meaning |
| --- | --- | --- |
| `transcript` | `text`, `ms` | What the user said |
| `card` | `card` | Card created or updated (proposed, confirmed, dismissed, done) |
| `profile` | `profile` | Profile fields changed by voice |
| `text` | `index`, `text` | Next sentence of the spoken reply |
| `audio` | `index`, `mime`, `data` | Base64 MP3 for that sentence, or `null` when TTS is unavailable |
| `error` | `code`, `message` | `stt_failed`, `empty`, `key_not_set`, `llm_unavailable` |
| `done` | `timings` | Server milliseconds: `stt`, `llm_first_token`, `actions`, `first_audio`, `llm_done` |

## Coordinator

| Method | Path | Purpose |
| --- | --- | --- |
| GET | `/coordinator/tasks` | All tasks sorted by priority, plus stats (open, in_progress, done, urgent) |
| PATCH | `/coordinator/tasks/{id}` | `{status?, note?}`; each change adds a patient timeline event |
| GET | `/coordinator/patients/{user_id}` | Patient home snapshot with full phone number |

## Card types

| Type | Created from | Confirm effect |
| --- | --- | --- |
| `concern` | `log_concern` | Coordinator task; priority from severity |
| `appointment` | `book_appointment` | Appointment, same-day reminder, low-priority task |
| `reminder` | `set_reminder` | Active reminder |
| `period` | `log_period` | Period entry; task when pain ≥ 8 or heavy flow |
| `barrier` | `record_barrier` | Medium-priority task with suggested options |
| `callback` | `request_callback` | High-priority task |
| `referral` | `refer_nearer` | Referral with consent, high-priority task |
| `profile` | `update_profile` | Applied immediately |
| `info` | `show_info` | Display only |
| `emergency` | red-flag rules or `emergency` | Helplines shown, critical task |
