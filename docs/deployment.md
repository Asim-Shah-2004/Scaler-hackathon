# Deployment

## Docker Compose

1. `docker compose up --build`
2. Open http://localhost:8000 for the website and http://localhost:8000/app/ for the app.
3. Optional: `cp .env.example .env`, add `GROQ_API_KEYS` and `SARVAM_API_KEY`, rebuild.

Data is stored in the `carerelay-data` volume (SQLite). Networks that block pypi.org or npmjs.org can pass mirrors: `PIP_INDEX_URL=<pypi mirror> PIP_TRUSTED_HOST=<host> NPM_CONFIG_REGISTRY=<npm mirror> docker compose up --build`.

## Google Cloud Run

| Setting | Value |
| --- | --- |
| Region | `asia-south1` |
| Service | `carerelay` |
| Service account | `carerelay-run` with `roles/datastore.user` and secret accessor on the three secrets |
| Resources | 1 vCPU, 512 MiB, concurrency 40, timeout 120 s, CPU boost |
| Scaling | min 0, max 2 instances |
| Storage | Firestore native database `(default)` in `asia-south1`, collections prefixed `carerelay_` |
| Secrets | `carerelay-groq-keys` → `GROQ_API_KEYS`, `carerelay-sarvam-key` → `SARVAM_API_KEY`, `carerelay-session-secret` → `SESSION_SECRET` |
| Plain env | `STORE_BACKEND=firestore`, Firebase web config, `DEMO_PHONES`, `COORDINATOR_PHONES` |

Image build and deploy:

1. `docker build --platform linux/amd64 -t asia-south1-docker.pkg.dev/<project>/cloud-run-source-deploy/carerelay:<tag> .`
2. `docker push asia-south1-docker.pkg.dev/<project>/cloud-run-source-deploy/carerelay:<tag>`
3. `gcloud run deploy carerelay --image <image> --region asia-south1` with the settings above.
4. Add the service host to Firebase Authentication authorized domains.

## Android APK

1. `cd web && npx vite build && npx cap sync android`
2. Put `storeFile`, `storePassword`, `keyAlias`, `keyPassword` in `web/android/keystore.properties` (not committed).
3. `cd android && JAVA_HOME=<jdk21> ./gradlew assembleRelease`
4. Output: `web/android/app/build/outputs/apk/release/app-release.apk`.

The APK loads the hosted app at `/app/`, so web deploys reach installed apps on the next launch. A bundled copy opens only when the hosted app cannot load. Microphone and notification permissions are requested on first use. `CAP_SERVER_URL` overrides the hosted URL for development.

Android 1.8.0 supports a square picture-in-picture preview on compatible devices while voice is active. The preview shows only voice status and the Sakhi orb. Closing the window ends the voice session.

The body mesh is bundled into the Android package and made available to the hosted interface through the `BodyMesh` Capacitor plugin. Web clients and older APKs use the web asset. The mesh uses CC0 MakeHuman Community core assets and contains the external body surface.

Provider search uses the optional `GOOGLE_PLACES_API_KEY` server setting. Enable Places API (New) for that key and configure it through Secret Manager in Cloud Run. The app reports an unavailable directory when the setting is absent.
The backend allows up to 100 directory requests across all users per IST calendar day.

`SPEECH_REALTIME=true` enables live in-app transcription with Sarvam and falls back to clip-based transcription when the stream is unavailable.

WhatsApp linking requires a dedicated Twilio WhatsApp sender in `WHATSAPP_NUMBER`, a public HTTPS `WHATSAPP_WEBHOOK_URL` ending in `/v1/whatsapp/inbound`, and `TWILIO_AUTH_TOKEN` from Secret Manager. Set the sender's incoming message webhook to the configured URL with POST. The app opens a prefilled message for the user to send and only links after a signed webhook from the same phone number. The link code expires after ten minutes. Profile supports disconnecting the channel.
Linked WhatsApp messages accept text, an image with an optional question, or a voice note. Send `TALK` to open voice inside the app. The inbound HTTPS route verifies the Twilio signature before processing messages. The optional delivery status callback is `POST /v1/whatsapp/status`. Photo originals up to 600 KB and their analysis can be saved to the linked profile. Care record changes requested through chat require confirmation in the app.

## Releasing an APK update

1. Bump `version` in `web/package.json` and `versionCode`/`versionName` in `web/android/app/build.gradle`.
2. Build the APK as above.
3. Upload `carerelay-vX.Y.Z.apk` and copy it to `carerelay-latest.apk` in `gs://carerelay-releases`.
4. Update `latest.json` there with the new version, URL and notes (`Cache-Control: no-cache`).
5. Installed apps show an update sheet after checking the manifest. Changes to the bundled UI or Android code require a new APK.

Android 2.0.6 opens Sakhi sign-in in a browser tab. The user can approve an active browser session or verify their number with Firebase. The hosted page issues a one-time code tied to the installed app's random verifier. The code expires after three minutes and never carries a Sakhi session token. Approving a browser session preserves its expiration. Deploy the hosted web app and the Android authorization and redemption endpoints before publishing the APK.

Provider maps use a separate Google Maps JavaScript browser key in `GOOGLE_MAPS_BROWSER_KEY`. Restrict it to the application origins and the Maps JavaScript API. The server-side Places key remains private. Search and on-demand listing details share the daily Places request limit.

## Android offline build

- `npm run cap:sync` from the web directory builds the app with a local asset root and copies it into Android. `CAP_SERVER_URL` can target a hosted WebView for development. `VITE_API_URL` selects the backend for a native build.
- The bundled Android app uses the `https://localhost` WebView origin. The API must have the corresponding CORS allowlist entry and the `/v1/offline` endpoints before distributing the APK. Only native Android changes require a new APK.
- Android WorkManager downloads the selected voice pack and Qwen3.5-0.8B Q4 for llama.cpp on unmetered networks. Laya downloads on devices with WebGPU FP16 support.
- Android WorkManager sends queued changes on reconnect, including while the app is backgrounded. Profile shows pending edits and changes held for review.
