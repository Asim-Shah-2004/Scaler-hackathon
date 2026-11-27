export type RecorderEnd = 'speech' | 'silence' | 'cancel' | 'limit'

export interface RecorderOptions {
  onLevel?: (level: number) => void
  onSpeechStart?: () => void
  silenceMs?: number
  noSpeechMs?: number
  maxMs?: number
}

const MIME_CANDIDATES = ['audio/webm;codecs=opus', 'audio/webm', 'audio/mp4', 'audio/ogg;codecs=opus']

function pickMime(): string {
  if (typeof MediaRecorder === 'undefined') return ''
  return MIME_CANDIDATES.find((mime) => MediaRecorder.isTypeSupported(mime)) ?? ''
}

export class VoiceRecorder {
  private stream: MediaStream | null = null
  private context: AudioContext | null = null
  private analyser: AnalyserNode | null = null
  private timer = 0
  private finish: ((end: RecorderEnd) => void) | null = null

  get supported(): boolean {
    return Boolean(navigator.mediaDevices?.getUserMedia) && typeof MediaRecorder !== 'undefined'
  }

  async open(): Promise<void> {
    if (this.stream?.active) return
    this.stream = await navigator.mediaDevices.getUserMedia({
      audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true, channelCount: 1 },
    })
    this.context = new AudioContext()
    this.analyser = this.context.createAnalyser()
    this.analyser.fftSize = 1024
    this.context.createMediaStreamSource(this.stream).connect(this.analyser)
  }

  async record(options: RecorderOptions = {}): Promise<{ blob: Blob; end: RecorderEnd; spoke: boolean }> {
    await this.open()
    if (this.context?.state === 'suspended') await this.context.resume()
    const mime = pickMime()
    const recorder = new MediaRecorder(this.stream!, mime ? { mimeType: mime, audioBitsPerSecond: 24000 } : undefined)
    const chunks: Blob[] = []
    recorder.ondataavailable = (event) => event.data.size && chunks.push(event.data)
    const ended = new Promise<RecorderEnd>((resolve) => (this.finish = resolve))
    const spoke = this.watch(options)
    recorder.start(250)
    const end = await ended
    window.clearInterval(this.timer)
    const stopped = new Promise((resolve) => (recorder.onstop = resolve))
    if (recorder.state !== 'inactive') recorder.stop()
    await stopped
    return { blob: new Blob(chunks, { type: recorder.mimeType || mime || 'audio/webm' }), end, spoke: spoke() }
  }

  stop(end: RecorderEnd = 'speech'): void {
    this.finish?.(end)
    this.finish = null
  }

  close(): void {
    this.stop('cancel')
    this.stream?.getTracks().forEach((track) => track.stop())
    void this.context?.close()
    this.stream = null
    this.context = null
    this.analyser = null
  }

  private watch(options: RecorderOptions): () => boolean {
    const { silenceMs = 850, noSpeechMs = 7000, maxMs = 30000 } = options
    const samples = new Float32Array(this.analyser!.fftSize)
    const started = performance.now()
    let floor = 0.006
    let speaking = false
    let lastVoice = started
    this.timer = window.setInterval(() => {
      this.analyser!.getFloatTimeDomainData(samples)
      const rms = Math.sqrt(samples.reduce((sum, value) => sum + value * value, 0) / samples.length)
      const now = performance.now()
      options.onLevel?.(Math.min(1, rms * 12))
      if (!speaking) floor = floor * 0.95 + rms * 0.05
      const threshold = Math.max(0.012, floor * 2.8)
      if (rms > threshold) {
        if (!speaking) options.onSpeechStart?.()
        speaking = true
        lastVoice = now
      }
      if (speaking && now - lastVoice > silenceMs) this.stop('speech')
      else if (!speaking && now - started > noSpeechMs) this.stop('silence')
      else if (now - started > maxMs) this.stop('limit')
    }, 50)
    return () => speaking
  }
}
