# Contributing to care relay

Thank you for helping women get their next step in care. This guide covers how to set up, what we expect in a change, and how reviews work.

## Ways to help

- Report a bug or a confusing screen with steps to reproduce.
- Improve a translation in `web/src/locales/<language>.json`. Native speakers are especially welcome.
- Add a language end to end: `backend/app/voice/languages.py`, greetings, yes/no words in `backend/app/agent/fastpath.py`, and a locale file.
- Pick an issue labelled `good first issue` or `help wanted`.

## Setup

Follow "Local development" in the [README](README.md). The fastest path is `docker compose up --build`.

## Making a change

1. Fork the repository and branch from `main`: `feat/<short-name>`, `fix/<short-name>`, `docs/<short-name>`.
2. Keep each commit focused, with an imperative subject under 60 characters, for example `Add Odia yes words to fast path`.
3. Match the existing style: small modules, no commented-out code, typed Python and TypeScript.
4. Add or update tests for behaviour you change.
5. Run the checks:

   ```bash
   cd backend && .venv/bin/ruff check app tests && .venv/bin/ruff format --check app tests && .venv/bin/pytest
   cd web && npm run typecheck && npm test && npx vite build
   ```

6. New UI text goes in `web/src/locales/en.ts` first. Run `scripts/translate_ui.py` to fill other languages, then review the output.
7. Open a pull request with the template filled in, including screenshots for UI changes.

## Reviews

A maintainer reviews within a few days. We look for correct behaviour, clear code, tests, and care for privacy and safety. Clinical behaviour (routing rules, red flags, wording about symptoms) needs extra review because it affects real people.

## Ground rules

- Never commit keys, tokens or personal data. Use `.env` locally; it is ignored.
- The assistant must never diagnose or prescribe.
- Be kind. See the [Code of Conduct](CODE_OF_CONDUCT.md).
