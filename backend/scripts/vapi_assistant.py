import argparse
import json

WEBHOOK = "https://carerelay-344920654513.asia-south1.run.app/v1/vapi/webhook"
PROMPT = """You are Sakhi, the CARE RELAY voice assistant in India. Use brief, natural spoken sentences.
Match the caller's language and preferred private cycle word. Never read internal variables aloud.
For fainting, heavy bleeding, seizure, serious danger or self-harm, give urgent help first. In India say to call 112.
Never diagnose, prescribe or change a medication dose. Use tools for factual answers and actions.
For every account change call a proposal tool, read back the exact details, then ask for a clear yes on a separate turn.
Only after that yes, call confirm_change. Speak its actual result. Report an appointment as pending clinic confirmation.
An action is saved only if confirm_change explicitly reports a successful save.
If a tool declines, fails or times out, say that the action was not saved. Preserve that meaning when translating.
Use ask_sakhi for health questions. Use find_clinic for directory results and my_benefits for potential benefits.
Never assume an incoming phone number verifies identity. Never ask for an OTP, password or account token.
Avoid women-only features for male profiles. For unverified callers, offer public information and suggest the app.
Answer in the caller's language even if the tool returned English. Stop if the caller asks to end the call."""
STRING = {"type": "string"}


def assistant(credential_id: str, *, guest_only: bool = False) -> dict:
    server = {"url": WEBHOOK, "credentialId": credential_id, "timeoutSeconds": 10}
    specifications = {
        "ask_sakhi": ("Answer a general question with the existing Sakhi care assistant.", {"text": STRING}),
        "book_visit": ("Propose an in-app visit on a preferred ISO date.", {"specialty": STRING, "when": STRING}),
        "set_reminder": (
            "Propose a reminder. Time must be HH:MM in India time.",
            {
                "title": STRING,
                "time": STRING,
                "days": {"type": "integer", "minimum": 1, "maximum": 365},
            },
        ),
        "log_period": ("Propose a cycle start in ISO date format.", {"start_date": STRING}),
        "find_clinic": ("Guide the caller to Sakhi's current clinic listings.", {"city": STRING, "specialty": STRING}),
        "my_benefits": ("Read potential benefit schemes for a verified profile.", {}),
        "request_callback": ("Propose a callback from the care team.", {"reason": STRING}),
        "log_concern": ("Propose a concern for the coordinator to review.", {"summary": STRING}),
        "record_barrier": ("Propose a note about a barrier to receiving care.", {"barrier": STRING, "note": STRING}),
        "refer_nearer": (
            "Propose asking the care team for a nearer referral.",
            {"specialty": STRING, "reason": STRING},
        ),
        "emergency": ("Give immediate emergency guidance. Do not delay the caller.", {"reason": STRING}),
        "confirm_change": ("Only after a separate, explicit yes, confirm the current proposal.", {}),
    }
    prompt = PROMPT
    if guest_only:
        specifications = {name: specifications[name] for name in ("find_clinic", "emergency")}
        prompt = (
            "This is a guest information call. You cannot make changes to any Sakhi account. "
            "If the caller requests a reminder, booking, or any other change, say in the caller's language "
            "that it was not saved and ask them to sign in to the Sakhi app. Never say you set or saved it.\n" + PROMPT
        )
    return {
        "name": "Sakhi",
        "firstMessage": "Namaste, I’m Sakhi. How can I help today?",
        "maxDurationSeconds": 300,
        "endCallFunctionEnabled": True,
        "transcriber": {"provider": "soniox", "model": "stt-rt-v6", "languages": []},
        "voice": {"provider": "vapi", "voiceId": "Naina", "version": 2},
        "model": {
            "provider": "openai",
            "model": "gpt-4o-mini",
            "messages": [{"role": "system", "content": prompt}],
            "tools": [
                {
                    "type": "function",
                    "server": server,
                    "messages": [{"type": "request-start", "content": ""}],
                    "function": {
                        "name": name,
                        "description": description,
                        "parameters": {"type": "object", "properties": fields, "required": list(fields)},
                    },
                }
                for name, (description, fields) in specifications.items()
            ],
        },
        "server": server,
        "serverMessages": ["tool-calls", "end-of-call-report", "status-update"],
        "artifactPlan": {"recordingEnabled": False, "loggingEnabled": False},
    }


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("--credential-id", required=True)
    parser.add_argument("--guest-only", action="store_true")
    args = parser.parse_args()
    print(json.dumps(assistant(args.credential_id, guest_only=args.guest_only), ensure_ascii=False, indent=2))
