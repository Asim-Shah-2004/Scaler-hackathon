import { Stethoscope } from 'lucide-react'
import { useEffect, useState } from 'react'
import { api } from '../lib/api'
import type { ClinicDoctorPreferences } from '../lib/types'
import { useApp } from '../state'
import { Sheet } from './Sheet'

export function ClinicDoctorSettings({ onClose }: { onClose: () => void }) {
  const { t, toast } = useApp()
  const [preferences, setPreferences] = useState<ClinicDoctorPreferences>()
  const [selected, setSelected] = useState<string | null>(null)
  const [saving, setSaving] = useState(false)
  const [failed, setFailed] = useState(false)

  useEffect(() => {
    let open = true
    void api.clinicDoctors().then(value => {
      if (!open) return
      setPreferences(value)
      setSelected(value.selected_id)
    }).catch(() => { if (open) setFailed(true) })
    return () => { open = false }
  }, [])

  const save = async () => {
    if (!selected || saving) return
    setSaving(true)
    setFailed(false)
    try {
      await api.setClinicDoctor(selected)
      toast(t.saved)
      onClose()
    } catch {
      setFailed(true)
    } finally {
      setSaving(false)
    }
  }

  return <Sheet open label={t.profileSettingsTitle} onClose={() => { if (!saving) onClose() }}>
    <div className="stack">
      <h2 className="title">{t.profileSettingsTitle}</h2>
      <div className="row">
        <span className="glyph-sm"><Stethoscope size={18} /></span>
        <h3 className="subtitle">{t.clinicDoctorTitle}</h3>
      </div>
      {failed && <p className="notice" role="alert">{t.firstTaskRetry}</p>}
      {!preferences && !failed && <div className="spinner dark" role="status" />}
      {preferences?.doctors.length === 0 && <p className="small">{t.clinicDoctorUnavailable}</p>}
      {!!preferences?.doctors.length && <>
        <p className="small">{t.clinicDoctorHint}</p>
        <div role="radiogroup" aria-label={t.clinicDoctorTitle}>
          {preferences.doctors.map(doctor => <label className="list-row" key={doctor.id}>
            <input type="radio" name="clinic-default-doctor" value={doctor.id} checked={selected === doctor.id}
              disabled={saving} onChange={() => setSelected(doctor.id)} style={{ accentColor: 'var(--forest)' }} />
            <span className="grow strong">+91 •••••• {doctor.phone_ending}</span>
            {doctor.is_default && <span className="pill-tag">{t.clinicDoctorRecommended}</span>}
          </label>)}
        </div>
        <button type="button" className="btn block" disabled={saving || !selected || selected === preferences.selected_id}
          onClick={() => void save()}>{t.save}</button>
      </>}
    </div>
  </Sheet>
}
