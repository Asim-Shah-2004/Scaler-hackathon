import { useState } from 'react'
import { useApp } from '../state'
import { Sheet } from './Sheet'

export function ConfirmChange({ title, onClose, onConfirm }: {
  title: string
  onClose: () => void
  onConfirm: () => Promise<void>
}) {
  const { t } = useApp()
  const [busy, setBusy] = useState(false)
  const [failed, setFailed] = useState(false)
  async function confirm() {
    setBusy(true)
    setFailed(false)
    try {
      await onConfirm()
      onClose()
    } catch {
      setFailed(true)
    } finally {
      setBusy(false)
    }
  }
  return <Sheet open label={title} onClose={() => { if (!busy) onClose() }}>
    <section className="stack">
      <h2 className="subtitle">{title}</h2>
      {failed && <p role="alert" className="notice">{t.firstTaskRetry}</p>}
      <button className="btn block clay" type="button" disabled={busy} onClick={() => void confirm()}>{busy ? t.statusThinking : title}</button>
      <button className="btn block ghost" type="button" disabled={busy} onClick={onClose}>{t.back}</button>
    </section>
  </Sheet>
}
