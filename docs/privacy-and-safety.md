# Privacy and safety

## Clinical boundaries

- The assistant does not diagnose, prescribe, or suggest medicines or doses.
- Specialist routing rules are fixed in the system prompt (`backend/app/agent/prompt.py`) and reviewable by a clinician.
- Every write is a proposed card the user confirms by voice or tap, except profile updates, information cards and emergency cards.

## Red flags

Detected by rules in `backend/app/domain/safety.py` before the model runs. A match creates an emergency card and a critical coordinator task.

| Flag | Examples | Helplines |
| --- | --- | --- |
| Self-harm | "jeena nahi", "आत्महत्या", "end my life" | 14416, 112 |
| Violence | "मारते हैं", "hits me" | 181, 112 |
| Heavy bleeding | "bahut khoon", "bleeding won't stop" | 108, 102 |
| Collapse | "behosh", "दौरा", "fainted" | 108, 112 |
| Pregnancy danger | bleeding or pain with pregnancy, "baby not moving" | 102, 108 |

The model may only name these numbers: 108, 102, 112, 14416, 181.

## Data

| Data | Stored | Deletable by user |
| --- | --- | --- |
| Audio | No | n/a |
| Transcripts and replies | Yes, for conversation context | Yes |
| Cards, appointments, reminders, periods, referrals, timeline | Yes | Yes |
| Phone number | Yes, for coordinator callbacks; masked in patient views | Account remains |

## Android Health Connect

- Watch data requests read access to steps, sleep sessions and heart rate.
- The page reads records written by the COROS Android app.
- Sakhi displays readings locally and does not send them to the server or store them in the app.
- Health Connect controls whether any permission is granted or revoked.

## Shared phones

- Discreet mode replaces health words on Home and in notifications.
- Quick-hide shows a neutral notes screen; double-tap returns.
- Session tokens expire after 30 days.

## Access

- Patients can only read and change their own records; card ownership is checked on every confirm and dismiss.
- Coordinator routes require the coordinator role, assigned from `COORDINATOR_PHONES`.
- Firebase ID tokens are verified against Google's signing keys, audience and issuer, and must come from phone sign-in.
