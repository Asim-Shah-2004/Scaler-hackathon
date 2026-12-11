<div align="center">

<h1>Sakhi</h1>

<h3>A little company. A healthier you.</h3>

<p>Voice-first women's health follow-up for India.<br/>
Speak in your own language. Sakhi turns it into booked visits, reminders and referrals,<br/>
and a real care coordinator follows up until it is done.</p>

<p>
  <a href="https://github.com/Asim-Shah-2004/Scaler-hackathon/actions/workflows/ci.yml"><img alt="CI" src="https://img.shields.io/github/actions/workflow/status/Asim-Shah-2004/Scaler-hackathon/ci.yml?branch=main&label=CI&style=for-the-badge&logo=githubactions&logoColor=white&color=52734D" /></a>
  <a href="LICENSE"><img alt="MIT License" src="https://img.shields.io/badge/license-MIT-365333?style=for-the-badge" /></a>
  <a href="CONTRIBUTING.md"><img alt="PRs welcome" src="https://img.shields.io/badge/PRs-welcome-A9C49A?style=for-the-badge&logo=git&logoColor=white" /></a>
  <a href="https://storage.googleapis.com/carerelay-releases/carerelay-latest.apk"><img alt="Android APK" src="https://img.shields.io/badge/Android-APK-52734D?style=for-the-badge&logo=android&logoColor=white" /></a>
</p>
<p>
  <img alt="Languages" src="https://img.shields.io/badge/languages-11%20Indian-E9EFDF?style=flat-square&labelColor=365333" />
  <img alt="First word" src="https://img.shields.io/badge/first%20spoken%20word-~1s-E9EFDF?style=flat-square&labelColor=365333" />
  <img alt="Python" src="https://img.shields.io/badge/Python-3.12-3776AB?style=flat-square&logo=python&logoColor=white" />
  <img alt="FastAPI" src="https://img.shields.io/badge/FastAPI-0.115-009688?style=flat-square&logo=fastapi&logoColor=white" />
  <img alt="React" src="https://img.shields.io/badge/React-19-61DAFB?style=flat-square&logo=react&logoColor=black" />
  <img alt="TypeScript" src="https://img.shields.io/badge/TypeScript-5.9-3178C6?style=flat-square&logo=typescript&logoColor=white" />
  <img alt="Capacitor" src="https://img.shields.io/badge/Capacitor-8-119EFF?style=flat-square&logo=capacitor&logoColor=white" />
  <img alt="Groq" src="https://img.shields.io/badge/LLM-Groq-F55036?style=flat-square" />
  <img alt="Sarvam" src="https://img.shields.io/badge/Speech-Sarvam%20AI-6C47FF?style=flat-square" />
  <img alt="Cloud Run" src="https://img.shields.io/badge/Google%20Cloud-Run%20%2B%20Firestore-4285F4?style=flat-square&logo=googlecloud&logoColor=white" />
  <img alt="Docker" src="https://img.shields.io/badge/docker%20compose-up-2496ED?style=flat-square&logo=docker&logoColor=white" />
  <img alt="Made in India" src="https://img.shields.io/badge/made%20in-India-FF9933?style=flat-square" />
</p>

<p>
  <a href="https://carerelay-344920654513.asia-south1.run.app/"><b>Website</b></a> ·
  <a href="https://carerelay-344920654513.asia-south1.run.app/app/"><b>Open the app</b></a> ·
  <a href="https://storage.googleapis.com/carerelay-releases/carerelay-latest.apk"><b>Download the Android app</b></a>
</p>

<img src="docs/screenshots/en-IN-06-home.png" width="190" alt="Home" />
<img src="docs/screenshots/en-IN-08-voice.png" width="190" alt="Talking to Sakhi" />
<img src="docs/screenshots/en-IN-10-body.png" width="190" alt="3D body map" />
<img src="docs/screenshots/hi-IN-06-home.png" width="190" alt="Home in Hindi" />

</div>

---

## Why

Millions of women in India live with painful periods, PCOS, pregnancy follow-ups or test results that never get a next step. Forms, typing, travel, children, money and stigma all get in the way. care relay makes the whole journey a conversation: she speaks, Sakhi prepares the next step, she says "haan", and a coordinator makes sure it happens.

## Links

| | |
| --- | --- |
| Website | https://carerelay-344920654513.asia-south1.run.app/ |
| App | https://carerelay-344920654513.asia-south1.run.app/app/ |
| Android app (latest) | https://storage.googleapis.com/carerelay-releases/carerelay-latest.apk |

## Run it locally

```bash
docker compose up --build
```

Open http://localhost:8000 for the website and http://localhost:8000/app/ for the app. No keys are needed to start; voice features show "key not set" until you add them to `.env`.

## Features

| | |
| --- | --- |
| **Talk to Sakhi** | Full-screen voice conversation, hands-free turn taking, barge-in, live captions |
| **Call Sakhi** | Phone icon on Home and Voice starts a live voice call inside the app, or opens the dialer with Sakhi's number. Inbound calls, auto language detection, clinic guidance and emergency numbers; saving to her account on calls is built and switched off until fully tested |
| **Clinic booking calls** | An approved in-person demo visit can trigger an outbound call to the selected demo doctor. The app shows the clinic’s confirmation, or lets the patient retry if the clinic couldn’t confirm. |
| **Voice controls the app** | "Open my reminders", "switch to Hindi", "turn on discreet mode", "start the tour": commands run about 1 ms after speech is transcribed, while Sakhi keeps talking from a floating bar and suggests what to do on the new screen |
| **11 languages** | हिन्दी, English, मराठी, বাংলা, தமிழ், తెలుగు, ಕನ್ನಡ, മലയാളം, ગુજરાતી, ਪੰਜਾਬੀ, ଓଡ଼ିଆ for voice and every screen |
| **Action cards** | Concern, visit, reminder, period, barrier, callback, referral. Sakhi listens first and offers in words; a card appears only once she agrees or asks directly, and repeats are never shown |
| **Sakhi remembers** | Opens with a follow-up: how the visit went, day 5 of iron tablets, a late period, an open concern |
| **Undo** | Every saved card has Undo, or she can just say "undo that" |
| **Photo reading** | Photograph a prescription or report in chat; Sakhi explains it in her language in about a second and offers medicine reminders from the dose codes |
| **Care canvas** | Open independent tools for symptom mapping, provider search, document review, and care summaries while voice stays available |
| **3D symptom map** | Mark an area by touch or start with a region Sakhi highlights. Rotate or zoom on the full-page model. Undo or redo a draft marker, then confirm it to add it to your history |
| **Understand your body** | Source-linked answers explain common anatomy and health questions before opening the 3D viewer. Explore twelve reference models with Sakhi, live captions, surface marks and voice navigation |
| **Document review** | Follow photo preparation and extraction, zoom the source photo, confirm extracted values, attach the source photo, compare reports with matching test names and units, and set a follow-up reminder |
| **Care summary** | Review and edit a dated summary of confirmed body marks and care notes before copying it to share |
| **WhatsApp** | With a configured sender, link your sign-in number and ask questions. Sakhi sends links to the app for reviews and account changes |
| **Provider search** | Find listings by area and specialty, select pins on Google Maps, shortlist entries, and open listed hours and contact details. Appointment availability and fees require clinic confirmation The map sits above the results and a listing opens its details in a sheet. |
| **Pick another time** | Visit cards show the next free slots as chips; one tap moves the booking and its reminder |
| **Instant acknowledgement** | A short spoken "hmm, okay" covers the wait while the answer is prepared |
| **ASHA workers** | Community health workers dictate home visits; Sakhi files them to each woman, rates risk and alerts the coordinator |
| **Reminder buttons** | Medicine notifications have Taken and Remind me later |
| **Visits** | Nearest partner clinic and closest free slot, in person or video, with a same-day reminder |
| **Reminders** | Medicines and tests, scheduled as Android notifications |
| **Cycle** | Phase colors, day summaries and tips, private diary, period-length and mood charts, and diary trends. Pregnancy progress uses a saved estimated due date, and check-ins surface recorded symptoms. Sakhi can switch months, select dates, and prepare period or diary changes. Make a change by voice or chat and say “save this entry” after reviewing the form |
| **Barriers** | Children, travel, money, family, work: recorded with practical options and free schemes |
| **Referrals** | Consent-based moves to a clinic near home |
| **Coordinator desk** | Priority queue, patient snapshot, one-tap call, voice-dictated notes, timeline updates |
| **Safety first** | Red-flag phrases trigger 108, 102, 112, 14416 and 181 before the model replies |
| **Privacy** | One-tap eye on Home blurs health details on every screen, neutral reminder words, delete-all, no audio stored |
| **Getting started** | Language preview, phone OTP with resend and SMS auto-read on Android, then Sakhi greets her by voice and learns her name, city and needs in conversation |
| **Government benefits** | Schemes she may qualify for in her state (PMMVY, JSY, JSSK, PMSMA and more), with cash amounts, what each covers and how to claim |
| **Doctor note** | A one-page clinical summary of concerns, warning signs, where it hurts, history and medicines, ready to show or send to a doctor |
| **Pregnancy week by week** | Baby size, body changes, this week's to-dos and danger signs from her due date, inside the 3D body view |
| **Body and organs** | The 3D body opens on the skin; a switch shows 18 organs inside, each with a plain-language explanation |
| **Gender aware** | Women's health pages and topics stay hidden for men, and Sakhi never raises them |
| **Private words** | She can set her own word for periods; Sakhi uses it in every reply and on screen |
| **Meal plans** | Calendar meal menus, diet and health-focus filters, recipe swaps, ingredient weights and protein estimates based on USDA food-composition data. Pregnancy guidance links to NHS and ICMR–NIN resources |
| **Visit brief** | Review selected cycle records, saved reports, reminders, visits, and questions in one editable text brief |
| **Ask Sakhi anywhere** | A floating Sakhi button on every screen starts live voice without leaving the page; haptic feedback on taps, confirmations and voice turns |
| **Updates** | Web releases reach installed apps automatically; new APKs are offered in-app |
| **Desktop** | Sidebar layout on wide screens, split-screen sign-in, centred dialogs |
| **Website** | Marketing site at `/` with an English/Hindi switch; the app lives at `/app/` |

## Screenshots

### Getting started

| Splash | Language | Sign in | Code |
| --- | --- | --- | --- |
| <img src="docs/screenshots/en-IN-01-splash.png" width="180"/> | <img src="docs/screenshots/en-IN-02-language.png" width="180"/> | <img src="docs/screenshots/en-IN-03-login.png" width="180"/> | <img src="docs/screenshots/en-IN-04-otp.png" width="180"/> |

### Home and voice

| Home | Health details hidden | Talk to Sakhi | Chat |
| --- | --- | --- | --- |
| <img src="docs/screenshots/en-IN-06-home.png" width="180"/> | <img src="docs/screenshots/en-IN-07-hidden.png" width="180"/> | <img src="docs/screenshots/en-IN-08-voice.png" width="180"/> | <img src="docs/screenshots/en-IN-09-chat.png" width="180"/> |

| Ask Sakhi anywhere | Arrival | Care canvas on Android |
| --- | --- | --- |
| <img src="docs/screenshots/en-IN-24-mini-voice.png" width="180"/> | <img src="docs/screenshots/en-IN-05-arrival.png" width="180"/> | <img src="docs/screenshots/en-IN-care-canvas.png" width="180"/> |

### Body and pregnancy

| 3D body | Organs inside | Doctor note | Government benefits |
| --- | --- | --- | --- |
| <img src="docs/screenshots/en-IN-10-body.png" width="180"/> | <img src="docs/screenshots/en-IN-23-body-organs.png" width="180"/> | <img src="docs/screenshots/en-IN-15-doctor-note.png" width="180"/> | <img src="docs/screenshots/en-IN-14-benefits.png" width="180"/> |

### Your care

| Visits | Reminders | Cycle | Meal plans |
| --- | --- | --- | --- |
| <img src="docs/screenshots/en-IN-11-visits.png" width="180"/> | <img src="docs/screenshots/en-IN-12-reminders.png" width="180"/> | <img src="docs/screenshots/en-IN-13-cycle.png" width="180"/> | <img src="docs/screenshots/en-IN-20-nutrition.png" width="180"/> |

| Find a doctor | Upload a report | Visit brief | Care team |
| --- | --- | --- | --- |
| <img src="docs/screenshots/en-IN-16-providers.png" width="180"/> | <img src="docs/screenshots/en-IN-18-documents.png" width="180"/> | <img src="docs/screenshots/en-IN-19-summary.png" width="180"/> | <img src="docs/screenshots/en-IN-21-care-team.png" width="180"/> |

| Profile |
| --- |
| <img src="docs/screenshots/en-IN-22-profile.png" width="180"/> |

### Care coordinator and ASHA worker

| Queue | Patient task | ASHA home visits | Visit saved |
| --- | --- | --- | --- |
| <img src="docs/screenshots/en-IN-30-coordinator.png" width="180"/> | <img src="docs/screenshots/en-IN-31-coordinator-task.png" width="180"/> | <img src="docs/screenshots/en-IN-32-asha.png" width="180"/> | <img src="docs/screenshots/en-IN-33-asha-saved.png" width="180"/> |

### हिन्दी

| होम | सखी से बात | चैट | शरीर |
| --- | --- | --- | --- |
| <img src="docs/screenshots/hi-IN-06-home.png" width="180"/> | <img src="docs/screenshots/hi-IN-08-voice.png" width="180"/> | <img src="docs/screenshots/hi-IN-09-chat.png" width="180"/> | <img src="docs/screenshots/hi-IN-10-body.png" width="180"/> |

| लाभ | चक्र | कोऑर्डिनेटर | आशा |
| --- | --- | --- | --- |
| <img src="docs/screenshots/hi-IN-14-benefits.png" width="180"/> | <img src="docs/screenshots/hi-IN-13-cycle.png" width="180"/> | <img src="docs/screenshots/hi-IN-30-coordinator.png" width="180"/> | <img src="docs/screenshots/hi-IN-33-asha-saved.png" width="180"/> |

### Desktop

| Sign in | Home |
| --- | --- |
| <img src="docs/screenshots/desktop-en-IN-03-login.png" width="420"/> | <img src="docs/screenshots/desktop-en-IN-06-home.png" width="420"/> |

| Chat | 3D body |
| --- | --- |
| <img src="docs/screenshots/desktop-en-IN-09-chat.png" width="420"/> | <img src="docs/screenshots/desktop-en-IN-10-body.png" width="420"/> |

| Benefits | Coordinator |
| --- | --- |
| <img src="docs/screenshots/desktop-en-IN-14-benefits.png" width="420"/> | <img src="docs/screenshots/desktop-en-IN-30-coordinator.png" width="420"/> |

## How the voice loop stays fast

1. The browser records Opus audio with echo cancellation. Voice activity detection ends the turn after 850 ms of silence and can interrupt reply playback when new speech is detected.
2. `POST /v1/voice/turn` streams NDJSON events back on the same response.
3. Speech-to-text runs on Sarvam `saaras:v3` (about 250 ms) with Groq Whisper as fallback, while her context loads in parallel.
4. Groq `gpt-oss-20b` streams the actions JSON first, then the reply. Cards render before speech begins.
5. The reply is cut into sentence chunks as it streams. Each chunk goes to Sarvam `bulbul:v3` in parallel. Playback cancels queued audio when interrupted.
6. "Haan" or "nahi" with a pending card skips the model entirely and answers in about 0.3 s, in all 11 languages.

Groq keys are pooled: requests rotate across every key in `GROQ_API_KEYS`, rate-limited keys rest for their `retry-after`, and a larger fallback model takes over if the primary is unavailable.

## Architecture

| Layer | Stack |
| --- | --- |
| API | Python 3.12, FastAPI, httpx HTTP/2, Pydantic |
| Storage | SQLite (Docker) or Firestore (Cloud Run) behind one document-store interface |
| Web app | React 19, TypeScript, Vite, hand-written CSS design system |
| Android | Capacitor 8 shell of the live web app, local notifications, in-app update prompt |
| Website | Static HTML/CSS/JS served at `/` by the same service |
| Auth | Firebase phone OTP verified server-side, then a 30-day session token |
| Hosting | Cloud Run `asia-south1`, scale to zero, Secret Manager |

```
backend/app   agent/ api/ domain/ providers/ services/ store/ voice/
web/src       components/ lib/ locales/ screens/ styles/
site/         marketing website
docs/         API, deployment, privacy, screenshots, pitch deck
```

## Local development

**Requirements:** Python 3.12, Node 22, [uv](https://docs.astral.sh/uv/) (optional), Docker (optional), JDK 21 + Android SDK (APK only).

```bash
git clone https://github.com/Asim-Shah-2004/Scaler-hackathon.git
cd Scaler-hackathon
cp .env.example .env
```

Backend:

```bash
cd backend
uv venv -p 3.12 .venv
uv pip install -e ".[dev]"
.venv/bin/uvicorn app.main:app --reload --port 8000
```

Web app (proxies `/v1` to the backend):

```bash
cd web
npm ci
npm run dev
```

Agent scorecard against a running server (10 scripted conversations in English and Hindi):

```bash
cd backend && .venv/bin/python scripts/eval_agent.py
```

Tests and checks:

```bash
cd backend && .venv/bin/ruff check app tests && .venv/bin/pytest
cd web && npm run typecheck && npm test
```

Android APK:

```bash
cd web && npx vite build && npx cap sync android
cd android && ./gradlew assembleRelease
```

Screenshots of every screen:

```bash
cd web && node scripts/screenshots.mjs
LANG_CODE=hi-IN node scripts/screenshots.mjs
DESKTOP=1 node scripts/screenshots.mjs
```

New UI strings: add them to `web/src/locales/en.ts`, then fill every language with

```bash
cd backend && PYTHONPATH=. .venv/bin/python scripts/translate_ui.py
```

## Configuration

Every variable is listed with placeholders in [.env.example](.env.example). The ones that matter most:

| Variable | Purpose |
| --- | --- |
| `GROQ_API_KEYS` | Comma-separated Groq keys for the assistant and fallback speech-to-text |
| `SARVAM_API_KEY` | Indian-language speech-to-text and text-to-speech |
| `FIREBASE_*` | Phone OTP sign-in |
| `STORE_BACKEND` | `sqlite` or `firestore` |
| `APK_MANIFEST_URL` | JSON describing the latest APK for in-app update prompts |
| `ASHA_PHONES` | Numbers that open the ASHA home-visit desk |
| `VISION_MODEL` | Groq model that reads prescription and report photos |

Deployment steps for Cloud Run, Firestore, Secret Manager and the APK are in [docs/deployment.md](docs/deployment.md).

## Contributing

Contributions of every size are welcome: a translation fix, a new language, a bug report, a feature.

1. Read [CONTRIBUTING.md](CONTRIBUTING.md) and the [Code of Conduct](CODE_OF_CONDUCT.md).
2. Pick an issue labelled `good first issue` or open one describing what you want to change.
3. Fork, create a branch such as `feat/odia-voice-tuning`, keep commits small and focused.
4. Run the checks above, then open a pull request using the template.

Ideas we would love help with:

- Native speaker review of the translations in `web/src/locales/`
- An IVR line for feature phones on the same voice pipeline
- ABDM health record integration with consent
- More partner facility data sources
- Offline queueing of turns on poor networks

Security issues: please follow [SECURITY.md](SECURITY.md) instead of opening a public issue.

## Safety

care relay does not diagnose or prescribe. Specialist routing follows fixed rules a clinician can review, red flags are handled before the model answers, and every write needs the user's confirmation. See [docs/privacy-and-safety.md](docs/privacy-and-safety.md).

## License

[MIT](LICENSE)

<div align="center">
<br/>
<sub>Every concern heard. Every next step tracked.</sub>
</div>
