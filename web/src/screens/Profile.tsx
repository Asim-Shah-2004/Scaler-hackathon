import { ChevronRight, Compass, Languages, LocateFixed, LogOut, ShieldCheck, Trash2, Watch } from 'lucide-react'
import { useState, type ReactNode } from 'react'
import { Orb } from '../components/Orb'
import { Sheet } from '../components/Sheet'
import { PageHead, TopBar } from '../components/TopBar'
import { WhatsappConnection } from '../components/WhatsappConnection'
import { api } from '../lib/api'
import { fmt } from '../lib/i18n'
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
  const [confirmSignOut, setConfirmSignOut] = useState(false)
  const [picker, setPicker] = useState(false)
  const [confirmDelete, setConfirmDelete] = useState(false)
  const [edit, setEdit] = useState(false)
  const [form, setForm] = useState({ name: profile?.name ?? '', age: String(profile?.age ?? ''), city: profile?.city ?? '' })
  const current = config?.languages.find((lang) => lang.code === language)

  const patch = async (changes: Parameters<typeof api.updateMe>[0]) => {
    setProfile(await api.updateMe(changes))
    await refresh()
  }

  const locate = () =>
    navigator.geolocation?.getCurrentPosition(
      (pos) => patch({ lat: pos.coords.latitude, lon: pos.coords.longitude }).then(() => toast(t.locationSaved)),
      () => toast(t.locationTypeInstead),
      { timeout: 8000 },
    )

  const wipe = async () => {
    const { removed } = await api.forget()
    setConfirmDelete(false)
    await refresh()
    toast(fmt(t.deleted, { n: removed }))
  }

  return (
    <div className="page">
      <TopBar />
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
      <div className="card" style={{ marginTop: 14, padding: '4px 18px' }} data-tour="settings">
        <h2 className="settings-group">{t.language}</h2>
        <Row icon={<Languages size={18} />} title={t.language} body={current?.native} onClick={() => setPicker(true)} />
        <h2 className="settings-group">{t.settingsPrivacy}</h2>
        <Row
          icon={<ShieldCheck size={18} />}
          title={t.discreet}
          body={t.sharedPhoneHint}
          onClick={toggleDiscreet}
          right={<span className={`toggle ${profile?.discreet ? 'on' : ''}`} />}
        />
        <Row icon={<LocateFixed size={18} />} title={t.location} body={profile?.lat ? t.locationSaved : t.locationBody} onClick={locate} />
        <Row icon={<Compass size={18} />} title={t.takeTour} onClick={onTour} />
      </div>
      <div className="section">
        <h2 className="settings-group">{t.settingsConnectedApps}</h2>
        <Row icon={<Watch size={18} />} title={t.watchData} body={t.watchProfileHint} onClick={() => go('watch')} />
        <WhatsappConnection />
        <div className="eyebrow" style={{ marginBottom: 10 }}>{t.voiceStatus}</div>
        <div className="card" style={{ padding: '4px 18px' }}>
          {(['stt', 'assistant', 'tts'] as const).map((key) => (
            <div key={key} className="list-row">
              <span className="grow">{{ stt: t.speechRecognition, assistant: t.assistant, tts: t.spokenReplies }[key]}</span>
              <span className={`pill-tag ${config?.voice[key] ? '' : 'clay'}`}>
                {config?.voice[key] ? t.ready : t.keyNotSet}
              </span>
            </div>
          ))}
        </div>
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

      <Sheet open={picker} onClose={() => setPicker(false)}>
        <div className="title" style={{ marginBottom: 14 }}>{t.langTitle}</div>
        <div className="stack" style={{ gap: 8 }}>
          {config?.languages.map((lang) => (
            <button
              key={lang.code}
              className="card tap row"
              style={{ padding: '12px 16px', borderColor: lang.code === language ? 'var(--sage)' : undefined }}
              onClick={() => {
                setLanguage(lang.code)
                setPicker(false)
              }}
            >
              <span className="grow strong">{lang.native}</span>
              <span className="tiny">{lang.name}</span>
            </button>
          ))}
        </div>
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
          <button
            className="btn block"
            onClick={() =>
              patch({ name: form.name || null, city: form.city || null, age: form.age ? Number(form.age) : null })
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
