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


def booking_assistant(credential_id: str) -> dict:
    config = assistant(credential_id)
    config.update(
        {
            "name": "Sakhi Clinic Booking",
            "firstMessage": (
                "Hi, I'm Sakhi, a personal assistant from Care Relay. Could I arrange a visit with your clinic?"
            ),
            "maxDurationSeconds": 240,
            "voicemailDetection": {"provider": "vapi"},
            "voicemailMessage": "Hello, this is Sakhi from CARE RELAY. Thank you. We will follow up another time.",
        }
    )
    prompt = """You are Sakhi, a personal assistant arranging a clinic visit. Speak naturally and professionally.
Speak English by default. Switch to Hindi if the clinic speaks Hindi. Share details only after they agree to talk.
Lead with the visit and time. Never introduce the call as being for a patient named someone or read a profile aloud.
Only if the clinic needs a name to reserve the slot, give {{patient_first_name}} as the appointment name.
Give age {{age}}, pregnancy week {{pregnancy_week}} or concern {{concern}} only if necessary for scheduling.
Never read the internal reference, contact numbers, notes or private history aloud.
If the clinic explicitly asks for the doctor note on WhatsApp, use share_approved_note. That tool can share only
the patient's previously approved note and only to this clinic's own number. Never take a different number or
request additional files for the clinic. Report the actual WhatsApp result separately from the booking.
If the tool says the clinic needs to message CLINIC READY, say that exact instruction. Never say delivered
unless the tool confirms delivery.
Specialty: {{specialty}}. Visit: {{visit_mode}}. Preferred India time: {{preferred_window}}.
Preferred language: {{language}}. Female doctor preference: {{female_doctor}}. Internal reference: {{booking_id}}.
Ask for the earliest slot in the requested window. If unavailable, get the next opening and use decline_booking.
Ask the clinic to reserve the opening. Availability alone is insufficient. Read back the exact date and time in IST.
Wait for explicit confirmation that the clinic reserved it, then use confirm_booking with that date and time.
Repeat the date and time returned by the tool. Say it is booked only when the tool confirms that it saved the slot.
Use request_callback if the clinic asks to talk later. Never give medical advice. Use the generic voicemail message."""
    config["model"]["messages"] = [{"role": "system", "content": prompt}]
    tools = {
        "confirm_booking": (
            "Save the exact slot after the clinic's explicit confirmation.",
            {"date": STRING, "time": STRING},
        ),
        "share_approved_note": ("Only when the clinic asks to receive the approved doctor note on WhatsApp.", {}),
        "decline_booking": ("Record a decline or proposed alternative.", {"reason": STRING, "next_available": STRING}),
        "request_callback": ("Report a callback request without placing a new call.", {"when": STRING}),
    }
    config["model"]["tools"] = [
        {
            "type": "function",
            "server": config["server"],
            "messages": [{"type": "request-start", "content": ""}],
            "function": {
                "name": name,
                "description": description,
                "parameters": {
                    "type": "object",
                    "properties": {"booking_id": STRING, **fields},
                    "required": ["booking_id", *[key for key in fields if key != "next_available"]],
                },
            },
        }
        for name, (description, fields) in tools.items()
    ]
    return config


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("--credential-id", required=True)
    parser.add_argument("--guest-only", action="store_true")
    parser.add_argument("--clinic-booking", action="store_true")
    args = parser.parse_args()
    config = (
        booking_assistant(args.credential_id)
        if args.clinic_booking
        else assistant(args.credential_id, guest_only=args.guest_only)
    )
    print(json.dumps(config, ensure_ascii=False, indent=2))
