# CARE RELAY Backend

CARE RELAY is an offline-first, voice-aware healthcare coordination backend. The default mode is local simulation; Groq remains optional and is used only for live AI roles.

## Run

```powershell
python -m pip install -e ".[dev]"
make reset
make run
```

The API starts on port 8000. Open `/v1/health` for readiness and model configuration.

## Test

```powershell
make test
make lint
make contracts
make scenarios
```

## Decisions

- SQLite WAL is the zero-setup default and PostgreSQL is selectable through `CARERELAY_DATABASE_URL`.
- Local simulation is the deterministic offline provider.
- Groq model IDs are resolved at runtime instead of guessed by the application.
- All factual speech passes through the commitment ledger and Truth Gate.
- No audio or raw transcript is stored by default.
- Clinic staff alone may record completed visits.

## Architecture

API routes depend on the action pipeline and unit of work. The pipeline enforces role, consent, identity, care-plan version, and idempotency guards. Handlers mutate persistence repositories. Every mutation appends a hash-chained timeline event and outbox work in one transaction.

Voice providers feed the state machine and ledger. Groq, Gemini Live, and local simulation implement the same provider interface. The realtime hub replays persisted monotonic events after reconnect.

## Environment

Use `.env.example` as the full local template. Never place a real Groq key or JWT secret in tracked files.

## Scenarios

Run `python -m carerelay.seed.scenarios run all` for S1 through S10 in deterministic local-simulation mode.

## Latency report

The performance endpoint reports local-simulation conditions honestly. Live Groq latency requires `GROQ_API_KEY` and remains separate from offline benchmark results.
