<div align="center">

<img src="web/public/icon.svg" width="120" alt="Sakhi, the care relay companion" />

<h1>care relay</h1>

<h3>A little company. A healthier you.</h3>

<p>Voice-first women's health follow-up for India.<br/>
Speak in your own language. Sakhi turns it into booked visits, reminders and referrals,<br/>
and a real care coordinator follows up until it is done.</p>

<p>
  <a href="https://github.com/Asim-Shah-2004/Scaler-hackathon/actions/workflows/ci.yml"><img alt="CI" src="https://img.shields.io/github/actions/workflow/status/Asim-Shah-2004/Scaler-hackathon/ci.yml?branch=main&label=CI&style=for-the-badge&logo=githubactions&logoColor=white&color=52734D" /></a>
  <a href="LICENSE"><img alt="MIT License" src="https://img.shields.io/badge/license-MIT-365333?style=for-the-badge" /></a>
  <a href="CONTRIBUTING.md"><img alt="PRs welcome" src="https://img.shields.io/badge/PRs-welcome-A9C49A?style=for-the-badge&logo=git&logoColor=white" /></a>
  <a href="https://github.com/Asim-Shah-2004/Scaler-hackathon/releases/latest"><img alt="Android APK" src="https://img.shields.io/badge/Android-APK-52734D?style=for-the-badge&logo=android&logoColor=white" /></a>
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
  <a href="https://storage.googleapis.com/carerelay-releases/carerelay-latest.apk"><b>Download APK</b></a> ·
  <a href="docs/api.md"><b>API</b></a> ·
  <a href="CONTRIBUTING.md"><b>Contribute</b></a>
</p>

<img src="docs/screenshots/en-IN-10-home.png" width="200" alt="Home" />
<img src="docs/screenshots/en-IN-13-voice.png" width="200" alt="Voice" />
<img src="docs/screenshots/en-IN-12-chat.png" width="200" alt="Chat with action cards" />
<img src="docs/screenshots/hi-IN-10-home.png" width="200" alt="Home in Hindi" />

</div>

---

## Why

Millions of women in India live with painful periods, PCOS, pregnancy follow-ups or test results that never get a next step. Forms, typing, travel, children, money and stigma all get in the way. care relay makes the whole journey a conversation: she speaks, Sakhi prepares the next step, she says "haan", and a coordinator makes sure it happens.

## Links

| What | Link |
| --- | --- |
| Website | https://carerelay-344920654513.asia-south1.run.app/ |
| Website (GitHub Pages mirror) | https://vvinayakkk.github.io/carerelay/ |
| Web app | https://carerelay-344920654513.asia-south1.run.app/app/ |
| Android APK, latest | https://storage.googleapis.com/carerelay-releases/carerelay-latest.apk |
| Android APK, v1.3.0 release | https://github.com/Asim-Shah-2004/Scaler-hackathon/releases/tag/v1.3.0 |
| Update manifest read by the app | https://storage.googleapis.com/carerelay-releases/latest.json |
| API health | https://carerelay-344920654513.asia-south1.run.app/v1/health |
| Pitch deck | [docs/deck/CARE-RELAY-deck.pdf](docs/deck/CARE-RELAY-deck.pdf) |
| Demo video script | [docs/demo-script.md](docs/demo-script.md) |
| Demo questions | [docs/demo-questions.md](docs/demo-questions.md) |
| API reference | [docs/api.md](docs/api.md) |
| Deployment guide | [docs/deployment.md](docs/deployment.md) |
| Privacy and safety | [docs/privacy-and-safety.md](docs/privacy-and-safety.md) |

## Try it in 30 seconds

| | |
| --- | --- |
| Web app | https://carerelay-344920654513.asia-south1.run.app/app/ |
| Demo patient | `90000 00002`, code `123456` |
| Demo coordinator | `90000 00001`, code `123456` |
| Any other number | Real SMS OTP |
| Default language | English; switch to any of 11 languages on the first screen or in Profile |

Or run it locally with one command:

```bash
docker compose up --build
```

Open http://localhost:8000 for the website and http://localhost:8000/app/ for the app. No keys needed: any 10-digit number with code `123456` signs in, `9000000001` opens the coordinator desk, and voice features show "key not set" until you add keys.

## Features

| | |
| --- | --- |
| **Talk to Sakhi** | Full-screen voice conversation, hands-free turn taking, barge-in, live captions |
| **Voice controls the app** | "Open my reminders", "switch to Hindi", "turn on discreet mode", "start the tour": commands run about 1 ms after speech is transcribed, while Sakhi keeps talking from a floating bar and suggests what to do on the new screen |
| **11 languages** | हिन्दी, English, मराठी, বাংলা, தமிழ், తెలుగు, ಕನ್ನಡ, മലയാളം, ગુજરાતી, ਪੰਜਾਬੀ, ଓଡ଼ିଆ for voice and every screen |
| **Action cards** | Concern, visit, reminder, period, barrier, callback, referral. Nothing is saved until she says "haan" |
| **Visits** | Nearest partner clinic and closest free slot, in person or video, with a same-day reminder |
| **Reminders** | Medicines and tests, scheduled as Android notifications |
| **Cycle** | Voice or tap logging, predictions, fertile window, irregular-cycle prompt |
| **Barriers** | Children, travel, money, family, work: recorded with practical options and free schemes |
| **Referrals** | Consent-based moves to a clinic near home |
| **Coordinator desk** | Priority queue, patient snapshot, one-tap call, voice-dictated notes, timeline updates |
| **Safety first** | Red-flag phrases trigger 108, 102, 112, 14416 and 181 before the model replies |
| **Privacy** | One-tap eye on Home blurs health details on every screen, neutral reminder words, delete-all, no audio stored |
| **Onboarding** | Native splash, language choice, OTP login with SMS auto-read on Android, voice onboarding, a Home tour and a short guide the first time each screen opens |
| **Ask Sakhi anywhere** | A floating Sakhi button on every screen starts live voice without leaving the page; haptic feedback on taps, confirmations and voice turns |
| **Updates** | Web releases reach installed apps automatically; new APKs are offered in-app |
| **Desktop** | Sidebar layout on wide screens, split-screen sign-in, centred dialogs |
| **Website** | Marketing site at `/` with an English/Hindi switch; the app lives at `/app/` |

<details>
<summary><b>All screens</b></summary>
<br/>

| Splash | Language | Login | Onboarding |
| --- | --- | --- | --- |
| <img src="docs/screenshots/en-IN-01-splash.png" width="180"/> | <img src="docs/screenshots/en-IN-02-language.png" width="180"/> | <img src="docs/screenshots/en-IN-03-login.png" width="180"/> | <img src="docs/screenshots/en-IN-05-onboarding-name.png" width="180"/> |

| Tour | Home | Toolkit | Chat |
| --- | --- | --- | --- |
| <img src="docs/screenshots/en-IN-09-tour-1.png" width="180"/> | <img src="docs/screenshots/en-IN-10-home.png" width="180"/> | <img src="docs/screenshots/en-IN-11-home-tools.png" width="180"/> | <img src="docs/screenshots/en-IN-12-chat.png" width="180"/> |

| Voice | Visits | Reminders | Cycle |
| --- | --- | --- | --- |
| <img src="docs/screenshots/en-IN-13-voice.png" width="180"/> | <img src="docs/screenshots/en-IN-14-visits.png" width="180"/> | <img src="docs/screenshots/en-IN-15-reminders.png" width="180"/> | <img src="docs/screenshots/en-IN-16-cycle.png" width="180"/> |

| Care team | Clinics | Profile | Coordinator |
| --- | --- | --- | --- |
| <img src="docs/screenshots/en-IN-17-care-team.png" width="180"/> | <img src="docs/screenshots/en-IN-18-clinics.png" width="180"/> | <img src="docs/screenshots/en-IN-19-profile.png" width="180"/> | <img src="docs/screenshots/en-IN-20-coordinator.png" width="180"/> |

</details>

<details>
<summary><b>Desktop</b></summary>
<br/>

| Sign in | Home |
| --- | --- |
| <img src="docs/screenshots/desktop-en-IN-03-login.png" width="420"/> | <img src="docs/screenshots/desktop-en-IN-10-home.png" width="420"/> |

| Chat | Coordinator |
| --- | --- |
| <img src="docs/screenshots/desktop-en-IN-12-chat.png" width="420"/> | <img src="docs/screenshots/desktop-en-IN-20-coordinator.png" width="420"/> |

</details>

## How the voice loop stays fast

1. The browser records Opus audio with echo cancellation; voice activity detection ends the turn after 850 ms of silence.
2. `POST /v1/voice/turn` streams NDJSON events back on the same response.
3. Speech-to-text runs on Sarvam `saaras:v3` (about 250 ms) with Groq Whisper as fallback, while her context loads in parallel.
4. Groq `gpt-oss-20b` streams the actions JSON first, then the reply. Cards render before speech begins.
5. The reply is cut into sentence chunks as it streams; each chunk goes to Sarvam `bulbul:v3` in parallel and plays gaplessly through Web Audio.
6. "Haan" or "nahi" with a pending card skips the model entirely and answers in about 0.3 s, in all 11 languages.

Groq keys are pooled: requests rotate across every key in `GROQ_API_KEYS`, rate-limited keys rest for their `retry-after`, and a larger fallback model takes over if the primary is unavailable.

## Architecture

| Layer | Stack |
| --- | --- |
| API | Python 3.12, FastAPI, httpx HTTP/2, Pydantic |
| Storage | SQLite (Docker) or Firestore (Cloud Run) behind one document-store interface |
| Web app | React 19, TypeScript, Vite, hand-written CSS design system |
| Android | Capacitor 8 shell of the live web app, local notifications, in-app update prompt |
| Website | Static HTML/CSS/JS on GitHub Pages |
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
| `FIREBASE_*` | Phone OTP; without them demo login is used |
| `STORE_BACKEND` | `sqlite` or `firestore` |
| `DEMO_PHONES` | Restrict demo login to these numbers in production |
| `APK_MANIFEST_URL` | JSON describing the latest APK for in-app update prompts |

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
