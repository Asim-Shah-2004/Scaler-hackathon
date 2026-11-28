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

The APK loads the deployed web app at `/app/` (`CAP_SERVER_URL`, default the Cloud Run URL plus `/app/`), so web releases reach the app without reinstalling. Microphone and notification permissions are requested on first use.

## Releasing an APK update

1. Bump `version` in `web/package.json` and `versionCode`/`versionName` in `web/android/app/build.gradle`.
2. Build the APK as above.
3. Upload `carerelay-vX.Y.Z.apk` and copy it to `carerelay-latest.apk` in `gs://carerelay-releases`.
4. Update `latest.json` there with the new version, URL and notes (`Cache-Control: no-cache`).
5. Installed apps show an update sheet within a few minutes. Web-only changes need no APK: installed apps load `/app/` and refresh themselves after each deploy.
