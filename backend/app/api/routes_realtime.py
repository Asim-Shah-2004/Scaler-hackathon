import asyncio
import base64
from contextlib import suppress
from urllib.parse import urlencode

import orjson
from fastapi import APIRouter, WebSocket, WebSocketDisconnect
from websockets.asyncio.client import connect
from websockets.exceptions import WebSocketException

from app.api.security import AuthError, read_session
from app.core.ratelimit import TokenBucket
from app.voice.languages import resolve

router = APIRouter(prefix="/v1/voice", tags=["voice"])
LIMIT = TokenBucket(capacity=15, refill_per_second=0.2)
URL = "wss://api.sarvam.ai/speech-to-text-realtime/ws"


async def _upload(socket: WebSocket, provider) -> None:
    started = False
    received = 0
    while True:
        item = await socket.receive()
        if item["type"] == "websocket.disconnect":
            return
        data = item.get("bytes")
        if data and len(data) <= 3200 and len(data) % 2 == 0:
            received += len(data)
            if received > 32_000 * 30:
                return
            if not started:
                await provider.send('{"event":"speech_start"}')
                started = True
            await provider.send(
                orjson.dumps({"event": "audio_input", "audio": base64.b64encode(data).decode()}).decode()
            )
        elif item.get("text") == "finish" and started:
            await provider.send('{"event":"speech_end"}')
            await asyncio.sleep(3)
            return
        else:
            return


async def _download(socket: WebSocket, provider) -> None:
    async for raw in provider:
        item = orjson.loads(raw)
        event = item.get("event")
        text = item.get("text")
        if event in ("transcript.partial", "transcript.final") and isinstance(text, str):
            await socket.send_json({"event": event, "text": text[:1000]})
            if event == "transcript.final":
                return
        if event == "error" and item.get("is_fatal"):
            return


@router.websocket("/realtime")
async def realtime(socket: WebSocket) -> None:
    settings = socket.app.state.container.settings
    if not settings.speech_realtime or not settings.sarvam_api_key:
        await socket.close(code=1008)
        return
    await socket.accept()
    tasks = set()
    try:
        async with asyncio.timeout(4):
            first = await socket.receive_text()
            if len(first) > 2048:
                return
            auth = orjson.loads(first)
            if not isinstance(auth, dict) or not isinstance(auth.get("token"), str):
                return
            user = read_session(auth["token"], settings.session_secret)
            subject = str(user["sub"])
            account = await socket.app.state.container.store.get("users", subject)
            if not account or not LIMIT.allow(subject):
                return
        language = resolve(str(auth.get("language", ""))).code
        query = urlencode(
            {
                "language_code": "or-IN" if language == "od-IN" else language,
                "model": "saaras:v4",
                "stream_type": "fast",
                "sample_rate": 16000,
                "endpointing": "manual",
            }
        )
        async with asyncio.timeout(40):
            async with connect(
                f"{URL}?{query}",
                additional_headers={"api-subscription-key": settings.sarvam_api_key},
                open_timeout=4,
                close_timeout=1,
                max_size=32_768,
            ) as provider:
                tasks = {
                    asyncio.create_task(_upload(socket, provider)),
                    asyncio.create_task(_download(socket, provider)),
                }
                await asyncio.wait(tasks, return_when=asyncio.FIRST_COMPLETED)
    except (
        AuthError,
        KeyError,
        RuntimeError,
        OSError,
        TimeoutError,
        ValueError,
        WebSocketDisconnect,
        WebSocketException,
    ):
        pass
    finally:
        for task in tasks:
            task.cancel()
        if tasks:
            await asyncio.gather(*tasks, return_exceptions=True)
        with suppress(RuntimeError, WebSocketDisconnect):
            await socket.close()
