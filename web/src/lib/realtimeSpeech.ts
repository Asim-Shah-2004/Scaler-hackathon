export class RealtimeSpeech {
  private queue: ArrayBuffer[] = []
  private started = false
  private ended = false
  private result: Promise<string>
  private complete: (value: string) => void = () => undefined

  constructor(private socket: WebSocket, authenticate: string, partial: (text: string) => void) {
    this.result = new Promise(resolve => { this.complete = resolve })
    socket.addEventListener('open', () => {
      socket.send(authenticate)
      this.flush()
    })
    socket.addEventListener('message', message => {
      if (typeof message.data !== 'string') return
      const event = JSON.parse(message.data) as { event?: string; text?: string }
      if (typeof event.text !== 'string') return
      if (event.event === 'transcript.partial') partial(event.text)
      if (event.event === 'transcript.final') this.complete(event.text.trim())
    })
    socket.addEventListener('close', () => this.complete(''))
    socket.addEventListener('error', () => this.complete(''))
  }

  audio(chunk: ArrayBuffer) {
    if (this.ended) return
    this.queue.push(chunk)
    if (!this.started && this.queue.length > 3) this.queue.shift()
    if (this.queue.length > 50) this.queue.shift()
    this.flush()
  }

  start() {
    this.started = true
    this.flush()
  }

  private flush() {
    if (!this.started || this.socket.readyState !== WebSocket.OPEN) return
    for (const chunk of this.queue) this.socket.send(chunk)
    this.queue = []
    if (this.ended) this.socket.send('finish')
  }

  async finish() {
    this.ended = true
    this.flush()
    const timer = window.setTimeout(() => this.complete(''), 850)
    const text = await this.result
    window.clearTimeout(timer)
    this.close()
    return text
  }

  close() {
    this.ended = true
    this.queue = []
    this.complete('')
    this.socket.close()
  }
}
