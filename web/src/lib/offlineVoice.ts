import type { SupportedLanguage, SwanadaStream } from 'swanada'
import { prepareModel } from './offlineModels'

const speechRepo = 'https://huggingface.co/gnumanth/swanada/resolve/dc90f8c11705cf8fb9606fb559cbb8e7bbe73cb2/'
const voiceRepo = 'https://huggingface.co/gnumanth/ninada/resolve/25143ee2842dd7bd9e2955b94797d43590ca676e/'
const cacheName = 'sakhi-offline-voice-v1'

function code(language: string): SupportedLanguage {
  return (language === 'od-IN' ? 'or' : language.split('-')[0]) as SupportedLanguage
}

function files(language: string) {
  const lang = code(language)
  return {
    model: speechRepo + `onnx_mobile/swanada_mobile_${lang}_ctc_int8.onnx`,
    vocab: speechRepo + `vocabularies/${lang}_vocab.json`,
    voice: voiceRepo + `onnx_mobile/${lang}_female.onnx`,
  }
}

export async function prepareOfflineVoice(language: string) {
  return prepareModel(`speech-v1-${code(language)}`, files(language))
}

async function initialize(language: string) {
  const { model, vocab } = files(language)
  const local = await prepareOfflineVoice(language)
  const cache = await caches.open(cacheName)
  const cachedModel = await cache.match(model)
  if (!local && !cachedModel) throw new Error('Offline voice is preparing')
  if (local && !cachedModel) {
    const downloaded = await fetch(local + 'model')
    if (!downloaded.ok) throw new Error('Missing offline voice model')
    await cache.put(model, downloaded)
  }
  const vocabulary = local ? await fetch(local + 'vocab') : await cache.match(vocab)
  const voice = local ? await fetch(local + 'voice') : await cache.match(files(language).voice)
  if (!vocabulary?.ok || !voice?.ok) throw new Error('Incomplete offline voice pack')
  const [{ Swanada }, { default: ninada }, ort] = await Promise.all([
    import('swanada'), import('ninada'), import('onnxruntime-web'),
  ])
  ort.env.wasm.numThreads = 1
  const vocabUrl = URL.createObjectURL(await vocabulary.blob())
  try {
    const stt = await Swanada.create({
      language: code(language), modelPath: model, vocabPath: vocabUrl, cacheStorageName: cacheName,
      executionProvider: 'wasm', numThreads: 1,
    })
    try {
      const tts = await ninada({
        lang: code(language), voice: 'female', device: 'wasm', ort,
        model: await voice.arrayBuffer(), providers: ['wasm'],
      })
      return { stt, tts }
    } catch (error) {
      await stt.release()
      throw error
    }
  } finally {
    URL.revokeObjectURL(vocabUrl)
  }
}

let engine: { language: string; promise: ReturnType<typeof initialize> } | undefined

function getEngine(language: string) {
  if (engine?.language === language) return engine.promise
  const previous = engine
  const promise = (async () => {
    if (previous) {
      const loaded = await previous.promise.catch(() => undefined)
      if (loaded) await Promise.allSettled([loaded.stt.release(), loaded.tts.dispose()])
    }
    return initialize(language)
  })()
  engine = { language, promise }
  void promise.catch(() => {
    if (engine?.promise === promise) engine = undefined
  })
  return promise
}

export async function offlineCapture(language: string, onPartial: (text: string) => void) {
  const { stt } = await getEngine(language)
  const stream: SwanadaStream = stt.createStream({ chunkSizeSamples: 9600 })
  stream.on('partial', (event: { text?: string }) => { if (event.text) onPartial(event.text) })
  let pending: Promise<unknown> = Promise.resolve()
  let closed = false
  return {
    push(chunk: ArrayBuffer) {
      if (closed) return
      const pcm = Float32Array.from(new Int16Array(chunk), value => value / 32768)
      pending = pending.then(() => closed ? undefined : stream.push(pcm))
      void pending.catch(() => undefined)
    },
    async finish() {
      await pending
      closed = true
      return (await stream.finish()).text.trim()
    },
    close() { closed = true },
  }
}

export async function* offlineSpoken(text: string, language: string, signal: AbortSignal) {
  const { tts } = await getEngine(language)
  for await (const chunk of tts.stream(text, { signal, lang: code(language) })) {
    if (signal.aborted) break
    yield chunk.wav
  }
}
