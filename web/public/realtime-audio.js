class RelayAudio extends AudioWorkletProcessor {
  constructor() {
    super()
    this.phase = 0
    this.sum = 0
    this.samples = 0
    this.chunk = new Int16Array(1600)
    this.position = 0
  }

  process(inputs) {
    const input = inputs[0]?.[0]
    if (!input) return true
    for (const value of input) {
      this.sum += value
      this.samples += 1
      this.phase += 16000
      if (this.phase < sampleRate) continue
      this.phase -= sampleRate
      const mono = Math.max(-1, Math.min(1, this.sum / this.samples))
      this.chunk[this.position++] = mono * (mono < 0 ? 32768 : 32767)
      this.sum = 0
      this.samples = 0
      if (this.position === this.chunk.length) {
        this.port.postMessage(this.chunk.buffer, [this.chunk.buffer])
        this.chunk = new Int16Array(1600)
        this.position = 0
      }
    }
    return true
  }
}
registerProcessor('relay-audio', RelayAudio)
