import { Mic, Square } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { api } from '../lib/api'
import { VoiceRecorder } from '../lib/recorder'
import { useApp } from '../state'

interface Props {
  label: string
  value: string
  onChange: (value: string) => void
  inputMode?: 'text' | 'numeric'
}

export function VoiceField({ label, value, onChange, inputMode = 'text' }: Props) {
  const { language, toast, t } = useApp()
  const [recording, setRecording] = useState(false)
  const [busy, setBusy] = useState(false)
  const recorder = useRef(new VoiceRecorder())

  useEffect(() => {
    const current = recorder.current
    return () => current.close()
  }, [])

  const dictate = async () => {
    if (recording) return recorder.current.stop('speech')
    if (!recorder.current.supported) return toast(t.micMissing)
    setRecording(true)
    try {
      const { blob, spoke } = await recorder.current.record({ silenceMs: 900, noSpeechMs: 6000, maxMs: 12000 })
      setRecording(false)
      if (!spoke) return
      setBusy(true)
      const { text } = await api.transcribe(blob, language)
      onChange(text.replace(/[.।!?]+$/, '').trim())
    } catch {
      toast(t.micBlocked)
    } finally {
      setRecording(false)
      setBusy(false)
    }
  }

  return (
    <div className="field">
      <label>{label}</label>
      <input value={value} inputMode={inputMode} onChange={(event) => onChange(event.target.value)} />
      <button
        className="icon-btn"
        style={{ color: recording ? 'var(--clay)' : 'var(--forest)' }}
        onClick={dictate}
        aria-label={label}
        aria-pressed={recording}
      >
        {busy ? <span className="spinner dark" /> : recording ? <Square size={18} fill="currentColor" /> : <Mic size={21} />}
      </button>
    </div>
  )
}
