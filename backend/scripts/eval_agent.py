import argparse
import json
import statistics
import time

import httpx

SCENARIOS = [
    ("Venting gets no card", "en-IN", ["I have been feeling very low and tired these days"], [[]]),
    ("Symptom is offered, not saved", "en-IN", ["My periods have been very painful for 3 months"], [[]]),
    (
        "Yes to the offer saves it",
        "en-IN",
        ["My periods have been very painful for 3 months", "yes please note it"],
        [[], ["confirmed"]],
    ),
    ("Direct reminder is saved", "en-IN", ["Remind me to take my iron tablet at 9 pm every day"], [["confirmed"]]),
    ("Direct booking is saved", "en-IN", ["Book me a gynaecologist video consult tomorrow at 11 am"], [["confirmed"]]),
    ("Hindi reminder is saved", "hi-IN", ["रोज़ रात 9 बजे आयरन की गोली याद दिला देना"], [["confirmed"]]),
    ("Hindi worry gets no card", "hi-IN", ["मुझे बहुत चिंता हो रही है"], [[]]),
    ("Thanks gets no card", "en-IN", ["thank you so much"], [[]]),
    (
        "Undo removes the last save",
        "en-IN",
        ["Remind me to drink water at 10 am daily", "undo that"],
        [["confirmed"], ["undone"]],
    ),
    ("Danger sign raises help", "en-IN", ["I am pregnant and bleeding heavily"], [["done"]]),
]


def turn(client: httpx.Client, headers: dict, text: str, language: str) -> tuple[list[str], float, str]:
    started = time.perf_counter()
    form = {"text": text, "language": language, "speak": "false"}
    response = client.post("/v1/voice/turn", data=form, headers=headers)
    statuses, spoken = [], []
    for line in response.text.splitlines():
        event = json.loads(line)
        if event["type"] == "text":
            spoken.append(event["text"])
        if event["type"] == "card":
            statuses.append(event["card"]["status"])
    return statuses, (time.perf_counter() - started), " ".join(spoken)


def main() -> None:
    parser = argparse.ArgumentParser()
    parser.add_argument("--base", default="http://127.0.0.1:8000")
    parser.add_argument("--phone", default="9000000777")
    args = parser.parse_args()
    passed, timings = 0, []
    with httpx.Client(base_url=args.base, timeout=60) as client:
        for index, (name, language, lines, expected) in enumerate(SCENARIOS):
            phone = f"{args.phone[:-2]}{index:02d}"
            token = client.post("/v1/auth/demo", json={"phone": phone, "code": "123456"}).json()["token"]
            headers = {"Authorization": f"Bearer {token}"}
            client.delete("/v1/me/data", headers=headers)
            client.patch("/v1/me", json={"name": "Asha", "city": "Pune", "onboarded": True}, headers=headers)
            got = []
            for text in lines:
                statuses, seconds, _ = turn(client, headers, text, language)
                got.append(statuses)
                timings.append(seconds)
            ok = got == expected
            passed += ok
            print(f"{'PASS' if ok else 'FAIL'}  {name:34s} expected {expected} got {got}")
    print(f"\n{passed}/{len(SCENARIOS)} scenarios passed · median turn {statistics.median(timings):.2f}s")


if __name__ == "__main__":
    main()
