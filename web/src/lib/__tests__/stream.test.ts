import { afterEach, describe, expect, it, vi } from 'vitest'
import { streamTurn } from '../api'

function ndjsonResponse(chunks: string[]): Response {
  const body = new ReadableStream<Uint8Array>({
    start(controller) {
      const encoder = new TextEncoder()
      chunks.forEach((chunk) => controller.enqueue(encoder.encode(chunk)))
      controller.close()
    },
  })
  return new Response(body, { status: 200 })
}

afterEach(() => vi.unstubAllGlobals())

describe('streamTurn', () => {
  it('parses events split across network chunks', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async () =>
        ndjsonResponse(['{"type":"transcript","text":"हाँ"}\n{"type":"te', 'xt","index":0,"text":"ठीक है"}\n', '{"type":"done","timings":{}}']),
      ),
    )
    const events = []
    for await (const event of streamTurn({ text: 'हाँ', language: 'hi-IN' })) events.push(event)
    expect(events.map((e) => e.type)).toEqual(['transcript', 'text', 'done'])
  })

  it('throws on server errors', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => new Response('no', { status: 503 })))
    await expect(streamTurn({ text: 'x', language: 'hi-IN' }).next()).rejects.toThrow('Could not reach Sakhi')
  })
})
