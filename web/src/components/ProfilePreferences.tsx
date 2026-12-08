import { useState } from 'react'
import { Sparkles } from 'lucide-react'
import { api } from '../lib/api'
import { useApp } from '../state'
import { Sheet } from './Sheet'

export function ProfilePreferences({ onClose }: { onClose: () => void }) {
  const { t, profile, setProfile, refresh } = useApp()
  const [value, setValue] = useState((profile?.profile_preferences ?? []).join('\n'))
  const [alias, setAlias] = useState(profile?.period_alias ?? '')
  const [status, setStatus] = useState<'idle' | 'busy' | 'retry' | 'unavailable' | 'draft'>('idle')

  async function draft() {
    setStatus('busy')
    try {
      const result = await api.preferenceDraft()
      if (result.generated) {
        setValue(current => [...new Set([...current.split('\n').filter(line => line.trim()), ...result.preferences])].slice(0, 10).join('\n'))
      }
      setStatus(result.generated ? 'draft' : 'unavailable')
    } catch { setStatus('retry') }
  }

  async function save() {
    setStatus('busy')
    try {
      setProfile(await api.updateMe({
        profile_preferences: value.split('\n').map(line => line.trim().replace(/^[-•]\s*/, '')).filter(Boolean).slice(0, 10).map(line => line.slice(0, 240)),
        ...(profile?.gender === 'female' ? { period_alias: alias.trim() } : {}),
      }))
      void refresh().catch(() => undefined)
      onClose()
    } catch { setStatus('retry') }
  }

  return <Sheet open onClose={onClose} label={t.setupPreferences}>
    <section className="patient-brief private">
      <h2>{t.setupPreferences}</h2><p>{t.setupPreferencesBody}</p>
      <button type="button" className="btn soft" disabled={status === 'busy'} onClick={() => void draft()}><Sparkles size={17} />{t.setupDraft}</button>
      {status === 'draft' && <p role="status">{t.setupDraftReady}</p>}
      {status === 'unavailable' && <p role="status">{t.setupDraftUnavailable}</p>}
      {status === 'retry' && <p role="alert">{t.networkProblem}</p>}
      <label className="workspace-field">{t.setupOnePerLine}<textarea rows={7} maxLength={2410} value={value} onChange={event => setValue(event.target.value)} /></label>
      {profile?.gender === 'female' && <label className="workspace-field">{t.setupAlias}<input maxLength={32} value={alias} onChange={event => setAlias(event.target.value)} /></label>}
      <button className="btn" type="button" disabled={status === 'busy'} onClick={() => void save()}>{t.save}</button>
    </section>
  </Sheet>
}
