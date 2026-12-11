import { Share2 } from 'lucide-react'
import { useEffect, useState } from 'react'
import { api } from '../lib/api'
import type { ClinicDoctorPreferences, ClinicNoteApproval, DoctorNote } from '../lib/types'
import { useApp } from '../state'
import { Sheet } from './Sheet'

export function ClinicNoteSharing({ note, preparePdf }: { note: DoctorNote; preparePdf: () => Promise<void> }) {
  const { t, language } = useApp()
  const [preferences, setPreferences] = useState<ClinicDoctorPreferences>()
  const [approval, setApproval] = useState<ClinicNoteApproval | null>()
  const [open, setOpen] = useState(false)
  const [busy, setBusy] = useState(false)
  const [failed, setFailed] = useState(false)

  useEffect(() => {
    let mounted = true
    void Promise.all([api.clinicDoctors(), api.clinicNoteApproval()]).then(([doctors, { approval }]) => {
      if (mounted) {
        setPreferences(doctors)
        setApproval(approval)
      }
    }).catch(() => undefined)
    return () => { mounted = false }
  }, [])

  const selected = preferences?.doctors.find(doctor => doctor.id === preferences.selected_id)
  async function preview() {
    setFailed(false)
    try {
      await preparePdf()
      const url = URL.createObjectURL(await api.doctorNotePdf())
      const link = document.createElement('a')
      link.href = url
      link.download = 'sakhi-doctor-note.pdf'
      link.click()
      window.setTimeout(() => URL.revokeObjectURL(url), 10_000)
    } catch {
      setFailed(true)
    }
  }

  async function change(mode?: ClinicNoteApproval['mode']) {
    if (busy || !selected) return
    setBusy(true)
    setFailed(false)
    try {
      if (mode) await preparePdf()
      const result = mode
        ? await api.approveClinicNote(selected.id, note.created_at, mode)
        : await api.revokeClinicNote()
      setApproval(result.approval)
    } catch {
      setFailed(true)
    } finally {
      setBusy(false)
    }
  }

  if (!selected) return null
  const active = approval && approval.expires_at * 1000 > Date.now()
  const expiry = active ? new Intl.DateTimeFormat(language, { timeStyle: 'short' }).format(approval.expires_at * 1000) : ''
  return <>
    <button type="button" className="btn soft" onClick={() => {
      setOpen(true)
      void Promise.all([api.clinicDoctors(), api.clinicNoteApproval()]).then(([doctors, result]) => {
        setPreferences(doctors)
        setApproval(result.approval)
      }).catch(() => undefined)
    }}><Share2 size={18} />{t.clinicNoteShare}</button>
    <Sheet open={open} label={t.clinicNoteShare} onClose={() => { if (!busy) setOpen(false) }}>
      <div className="stack">
        <h2 className="subtitle">{t.clinicNoteShare}</h2>
        <p>{t.clinicNoteConsent.replace('{digits}', selected.phone_ending)}</p>
        <button type="button" className="btn ghost" onClick={() => void preview()}>{t.clinicNotePdf}</button>
        {active ? <>
          <p role="status">{t.clinicNoteApproved.replace('{time}', expiry)}</p>
          <button type="button" className="btn soft" disabled={busy} onClick={() => void change()}>{t.clinicNoteRevoke}</button>
        </> : <>
          <button type="button" className="btn" disabled={busy} onClick={() => void change('auto')}>{t.clinicNoteAfterBooking}</button>
          <button type="button" className="btn soft" disabled={busy} onClick={() => void change('request')}>{t.clinicNoteOnRequest}</button>
        </>}
        {failed && <p role="alert" className="notice">{t.firstTaskRetry}</p>}
      </div>
    </Sheet>
  </>
}
