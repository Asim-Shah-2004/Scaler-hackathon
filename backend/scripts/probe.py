import argparse
import json
import mimetypes
import time

import httpx


def login(client: httpx.Client, phone: str, code: str) -> str:
    response = client.post("/v1/auth/demo", json={"phone": phone, "code": code})
    response.raise_for_status()
    return response.json()["token"]


def turn(client: httpx.Client, token: str, language: str, text: str | None, audio: str | None) -> None:
    files = None
    if audio:
        mime = mimetypes.guess_type(audio)[0] or "audio/webm"
        files = {"audio": (audio.rsplit("/", 1)[-1], open(audio, "rb"), mime)}
    data = {"language": language, **({"text": text} if text else {})}
    started = time.perf_counter()
    marks: dict[str, int] = {}
    with client.stream(
        "POST", "/v1/voice/turn", data=data, files=files, headers={"Authorization": f"Bearer {token}"}
    ) as response:
        response.raise_for_status()
        for line in response.iter_lines():
            event = json.loads(line)
            elapsed = round((time.perf_counter() - started) * 1000)
            marks.setdefault(event["type"], elapsed)
            if event["type"] == "audio":
                event["data"] = len(event["data"] or "")
            print(f"{elapsed:>6} ms  {json.dumps(event, ensure_ascii=False)[:220]}")
    print("client marks:", marks)


def main() -> None:
    parser = argparse.ArgumentParser()
    parser.add_argument("--base", default="http://127.0.0.1:8000")
    parser.add_argument("--phone", default="+919876543210")
    parser.add_argument("--code", default="123456")
    parser.add_argument("--language", default="hi-IN")
    parser.add_argument("--text")
    parser.add_argument("--audio")
    args = parser.parse_args()
    with httpx.Client(base_url=args.base, timeout=60) as client:
        turn(client, login(client, args.phone, args.code), args.language, args.text, args.audio)


if __name__ == "__main__":
    main()
