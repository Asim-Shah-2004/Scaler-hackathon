# CARE RELAY Agent Instructions

## Working rules

- Build only the backend in this repository.
- Follow the implementation plan and task list in this file.
- Keep Python files under 200 lines and functions under 20 lines.
- No comments, docstrings, TODO, or FIXME markers in Python files.
- Use strict typing, Pydantic boundaries, async persistence, and modular imports.
- Run tests after each phase gate and commit meaningful progress frequently.
- Never log raw identifiers, transcripts, symptoms, audio, or secrets.
- Groq is the AI provider. Local simulation remains fully offline and deterministic.

## Implementation plan

1. Complete configuration, core runtime, database, domain, and action pipeline.
2. Add ledger, conversation, voice, agents, and truth-gate behavior.
3. Add workers, outbox, facility simulators, realtime, and resume.
4. Add REST, auth, WebSocket, seed, scenarios, contracts, and operations.
5. Add security, chaos, performance, documentation, and coverage gates.

## Task list

- P0: baseline config and tooling
- P1: persistence, crypto, pipeline, role matrix
- P2: ledger, truth gate, conversation machine
- P3: voice session, VAD, STT, TTS, epoch barge-in
- P4: Groq registry and guarded agent mesh
- P5: worker, outbox, sweeper, realtime, reconnect
- P6: API, seed data, scenarios, contracts
- P7: chaos, security, performance, walkthrough
- P8: README and release validation
