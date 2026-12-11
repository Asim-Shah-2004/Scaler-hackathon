import { Landmark, Stethoscope, ChevronRight, Compass, FileHeart, Settings, SlidersHorizontal, Languages, LogOut, ShieldCheck, Trash2, Watch } from 'lucide-react'
import { useEffect, useState, type ReactNode } from 'react'
import { LanguageOptions } from '../components/LanguageOptions'
import { PatientBrief } from '../components/PatientBrief'
import { ProfilePreferences } from '../components/ProfilePreferences'
import { CareHistoryEntry } from '../components/CareNotes'
import { ClinicDoctorSettings } from '../components/ClinicDoctorSettings'
import type { CareNote, Profile as ProfileData } from '../lib/types'
import { Orb } from '../components/Orb'
import { Sheet } from '../components/Sheet'
import { PageHead, TopBar } from '../components/TopBar'
import { WhatsappConnection } from '../components/WhatsappConnection'
import { api, offlineConflicts } from '../lib/api'
import { fmt } from '../lib/i18n'
import { offlineEnabled } from '../lib/offlineStore'
import { APP_VERSION } from '../lib/version'
import { haptic } from '../lib/haptics'
import { useVoiceSession } from '../lib/voiceSession'
import { useApp } from '../state'

function Row({ icon, title, body, right, onClick }: { icon: ReactNode; title: string; body?: string; right?: ReactNode; onClick?: () => void }) {
  return (
    <button className="list-row" onClick={onClick}>
      <span className="glyph-sm">{icon}</span>
      <div className="grow">
        <div className="strong">{title}</div>
        {body && <div className="small">{body}</div>}
      </div>
      {right ?? <ChevronRight size={18} color="var(--faint)" />}
    </button>
  )
}

export function Profile({ onTour }: { onTour: () => void }) {
  const { t, profile, config, language, go, setLanguage, setProfile, refresh, toast, signOut, toggleDiscreet } = useApp()
  const voice = useVoiceSession()
  const [syncStatus, setSyncStatus] = useState({ pending: 0, needsReview: 0 })
  const [conflicts, setConflicts] = useState<Awaited<ReturnType<typeof offlineConflicts>>>([])
  const [reviewing, setReviewing] = useState(false)
  useEffect(() => {
    if (!offlineEnabled) return
    const onSync = (event: Event) => setSyncStatus((event as CustomEvent<typeof syncStatus>).detail)
    window.addEventListener('sakhi-sync', onSync)
    void offlineConflicts().then(items => setSyncStatus(status => ({ ...status, needsReview: items.length })))
    return () => window.removeEventListener('sakhi-sync', onSync)
  }, [])

  const [personalSheet, setPersonalSheet] = useState<'brief' | 'preferences' | null>(null)
  const [showSettings, setShowSettings] = useState(false)
  const [documents, setDocuments] = useState<CareNote[]>([])
  const [gender, setGender] = useState<ProfileData['gender']>(profile?.gender)
  const genders = { female: t.genderFemale, male: t.genderMale, other: t.genderOther, undisclosed: t.genderUndisclosed } as const
  useEffect(() => {
    if (profile?.discreet) return
    let active = true
    void api.careNotes().then(notes => { if (active) setDocuments(notes) }).catch(() => undefined)
    return () => { active = false }
  }, [profile?.discreet, profile?.id])
  const [confirmSignOut, setConfirmSignOut] = useState(false)
  const [picker, setPicker] = useState(false)
  const [chosenLanguage, setChosenLanguage] = useState(language)
  const [confirmDelete, setConfirmDelete] = useState(false)
  const [edit, setEdit] = useState(false)
  const [form, setForm] = useState({ name: profile?.name ?? '', age: String(profile?.age ?? ''), city: profile?.city ?? '' })
  const current = config?.languages.find((lang) => lang.code === language)

  const patch = async (changes: Parameters<typeof api.updateMe>[0]) => {
    setProfile(await api.updateMe(changes))
    await refresh()
  }

  const wipe = async () => {
    const { removed } = await api.forget()
    setConfirmDelete(false)
    await refresh()
    toast(fmt(t.deleted, { n: removed }))
  }

  return (
    <div className="page">
      <TopBar right={<button type="button" className="icon-btn" aria-label={t.profileSettingsTitle} onClick={() => setShowSettings(true)}>
        <Settings size={20} />
      </button>} />
      {showSettings && <ClinicDoctorSettings onClose={() => setShowSettings(false)} />}
      <PageHead eyebrow={t.profileTitle} title={profile?.name || t.yourProfile} />
      <div className="card meadow row">
        <Orb size={58} still />
        <div className="grow">
          <div className="strong">{profile?.phone}</div>
          <div className="small">{[profile?.city, profile?.age].filter(Boolean).join(' · ')}</div>
        </div>
        <button className="btn soft sm" style={{ background: '#fff' }} onClick={() => setEdit(true)}>
          {t.edit}
        </button>
      </div>
      <WhatsappConnection profileShortcut />
      <section className="card" style={{ marginTop: 14, padding: '4px 18px' }}>
        <Row icon={<FileHeart size={18} />} title={t.briefTitle} onClick={() => setPersonalSheet('brief')} />
        <Row icon={<SlidersHorizontal size={18} />} title={t.setupPreferences} onClick={() => setPersonalSheet('preferences')} />
      </section>
      {personalSheet === 'brief' && <PatientBrief provider={{ name: '' }} onClose={() => setPersonalSheet(null)} />}
      {personalSheet === 'preferences' && <ProfilePreferences onClose={() => setPersonalSheet(null)} />}
      <div className="card" style={{ marginTop: 14, padding: '4px 18px' }} data-tour="settings">
        <h2 className="settings-group">{t.language}</h2>
        <Row icon={<Languages size={18} />} title={t.language} body={current?.native} onClick={() => { setChosenLanguage(language); setPicker(true) }} />
        <h2 className="settings-group">{t.settingsPrivacy}</h2>
        <Row
          icon={<ShieldCheck size={18} />}
          title={t.discreet}
          onClick={toggleDiscreet}
          right={<span className={`toggle ${profile?.discreet ? 'on' : ''}`} />}
        />
        <Row icon={<Compass size={18} />} title={t.takeTour} onClick={onTour} />
      </div>
      {offlineEnabled && (syncStatus.pending > 0 || syncStatus.needsReview > 0) && <section className="card">
        {syncStatus.pending > 0 && <p role="status">{fmt(t.offlineWaiting, { n: syncStatus.pending })}</p>}
        {syncStatus.needsReview > 0 && <button type="button" className="btn ghost" onClick={() => {
          void offlineConflicts().then(items => { setConflicts(items); setReviewing(true) })
        }}>{fmt(t.offlineReview, { n: syncStatus.needsReview })}</button>}
      </section>}
      <Sheet open={reviewing} label={t.offlineReviewLocal} onClose={() => setReviewing(false)}>
        <h2 className="subtitle">{t.offlineReviewLocal}</h2>
        <ul className="private">
          {conflicts.map(edit => <li key={edit.operation}>
            {edit.kind === 'rename' ? `${edit.before} → ${edit.title}`
              : edit.kind === 'newReminder' ? edit.reminder.title
                : edit.kind === 'period' ? `${edit.day} · ${edit.after.end_date ?? ''} ${edit.after.flow ?? ''}`
                  : `${edit.day} · ${edit.after.note || edit.after.symptoms.join(', ') || edit.after.flow || t.cycleTitle}`}
          </li>)}
        </ul>
      </Sheet>
      <div className="section">
        <h2 className="settings-group">{t.settingsConnectedApps}</h2>
        <Row icon={<Landmark size={18} />} title={t.benefitsTitle} body={t.benefitsProfileHint} onClick={() => go('benefits')} />
        <Row icon={<Stethoscope size={18} />} title={t.doctorNoteTitle} body={t.doctorNoteProfileHint} onClick={() => go('doctor')} />
        <Row icon={<Watch size={18} />} title={t.watchData} body={t.watchProfileHint} onClick={() => go('watch')} />
        {!profile?.discreet && documents.length > 0 && <details className="card private">
          <summary>{t.savedDocuments} · {documents.length}</summary>
          {documents.map(note => <CareHistoryEntry key={note.id} note={note} onUpdated={updated => setDocuments(rows => rows.map(row => row.id === updated.id ? updated : row))} />)}
        </details>}
      </div>
      <div className="card" style={{ marginTop: 14, padding: '4px 18px' }}>
        <Row icon={<Trash2 size={18} />} title={t.deleteData} body={t.deleteBody} onClick={() => setConfirmDelete(true)} />
        <Row icon={<LogOut size={18} />} title={t.signOut} body={profile?.phone ?? undefined} onClick={() => setConfirmSignOut(true)} />
      </div>
      <p className="tiny" style={{ margin: '20px 4px 0', lineHeight: 1.6 }}>
        {t.disclaimer}
      </p>
      <p className="tiny center" style={{ marginTop: 12 }}>
        {fmt(t.version, { v: APP_VERSION })}
      </p>

      <Sheet open={picker} onClose={() => setPicker(false)} label={t.langTitle}>
        {picker && <div className="profile-language-picker">
          <div className="profile-language-heading"><Languages size={23} /><h2>{t.langTitle}</h2></div>
          <p className="body">{t.langSubtitle}</p>
          <LanguageOptions selected={chosenLanguage} onSelect={setChosenLanguage} />
          <button type="button" className="btn block" onClick={() => { setLanguage(chosenLanguage); setPicker(false) }}>{t.save}</button>
        </div>}
      </Sheet>
      <Sheet open={confirmDelete} onClose={() => setConfirmDelete(false)}>
        <div className="title">{t.deleteData}</div>
        <p className="body" style={{ margin: '10px 0 20px' }}>{t.deleteWarning}</p>
        <button className="btn clay block" onClick={wipe}>
          {t.deleteForever}
        </button>
      </Sheet>
      <Sheet open={confirmSignOut} onClose={() => setConfirmSignOut(false)}>
        <div className="title">{t.signOutTitle}</div>
        <p className="body" style={{ margin: '10px 0 20px' }}>{t.signOutBody}</p>
        <div className="stack" style={{ gap: 10 }}>
          <button
            className="btn block"
            onClick={() => {
              haptic.press()
              setConfirmSignOut(false)
              voice.end()
              signOut()
            }}
          >
            <LogOut size={18} /> {t.signOut}
          </button>
          <button className="btn ghost block" onClick={() => setConfirmSignOut(false)}>
            {t.stayIn}
          </button>
        </div>
      </Sheet>
      <Sheet open={edit} onClose={() => setEdit(false)}>
        <div className="title" style={{ marginBottom: 18 }}>{t.profileTitle}</div>
        <div className="stack" style={{ gap: 18 }}>
          {(['name', 'age', 'city'] as const).map((field) => (
            <div key={field} className="field">
              <label>{t[field]}</label>
              <input
                value={form[field]}
                inputMode={field === 'age' ? 'numeric' : 'text'}
                onChange={(event) => setForm({ ...form, [field]: event.target.value })}
              />
            </div>
          ))}
          <label className="workspace-field">{t.genderLabel}
            <select value={gender ?? 'undisclosed'} onChange={event => setGender(event.target.value as keyof typeof genders)}>
              {Object.entries(genders).map(([value, label]) => <option value={value} key={value}>{label}</option>)}
            </select>
          </label>
          <button
            className="btn block"
            onClick={() =>
              patch({ gender, name: form.name || null, city: form.city || null, age: form.age ? Number(form.age) : null })
                .then(() => setEdit(false))
                .catch(() => toast(t.invalidPhone))
            }
          >
            {t.save}
          </button>
        </div>
      </Sheet>
    </div>
  )
}
