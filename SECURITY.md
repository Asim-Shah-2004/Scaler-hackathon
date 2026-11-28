# Security policy

care relay handles sensitive health conversations, so we take security reports seriously.

## Reporting a vulnerability

Please do not open a public issue. Use GitHub's "Report a vulnerability" (private security advisory) on this repository. Include steps to reproduce, the impact, and any suggested fix.

We aim to acknowledge reports within 3 days and to ship a fix or mitigation for confirmed issues as quickly as possible.

## Scope

- Authentication and session handling (`backend/app/api/security.py`, `deps.py`)
- Access to another user's cards, records or coordinator data
- Leakage of keys, phone numbers or conversation content
- Prompt injection that leads to unsafe medical advice or data exposure

## Good practice for contributors

- Keys only in `.env` or a secret manager, never in code or commits.
- Log identifiers, not transcripts or audio.
- Every new route must check ownership or role.
