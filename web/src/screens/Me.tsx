import { ChevronRight, Languages, LocateFixed, LogOut, ShieldCheck, Trash2, UserRound } from 'lucide-react'
import { useState, type ReactNode } from 'react'
import { Sheet } from '../components/Sheet'
import { api } from '../lib/api'
import { useApp } from '../state'

function Row({ icon, title, body, right, onClick }: { icon: ReactNode; title: string; body?: string; right?: ReactNode; onClick?: () => void }) {
  return (
    <button className="list-item" style={{ width: '100%', textAlign: 'left' }} onClick={onClick}>
      <span className="disc" style={{ background: 'var(--bg)' }}>
        {icon}
      </span>
      <div className="grow">
        <div style={{ fontWeight: 700 }}>{title}</div>
        {body && <div className="tiny muted">{body}</div>}
      </div>
      {right ?? <ChevronRight size={18} className="muted" />}
    </button>
  )
}

export function Me() {
  const { t, profile, config, language, setLanguage, setProfile, refresh, toast, signOut } = useApp()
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
      (pos) => patch({ lat: pos.coords.latitude, lon: pos.coords.longitude }).then(() => toast(t.confirmed)),
      () => toast('Location permission denied'),
      { enableHighAccuracy: false, timeout: 8000 },
    )

  const wipe = async () => {
    const { removed } = await api.forget()
    setConfirmDelete(false)
    await refresh()
    toast(`${removed} records deleted`)
  }

  return (
    <div className="screen">
      <div className="box ink" style={{ padding: 20 }}>
        <div className="row">
          <span className="disc lg" style={{ background: 'var(--lilac)', color: 'var(--ink)' }}>
            <UserRound size={22} />
          </span>
          <div className="grow">
            <div className="h2">{profile?.name || 'Your profile'}</div>
            <div className="small" style={{ opacity: 0.7 }}>
              {profile?.phone} {profile?.city ? `· ${profile.city}` : ''} {profile?.age ? `· ${profile.age}` : ''}
            </div>
          </div>
          <button className="pill light sm" onClick={() => setEdit(true)}>
            Edit
          </button>
        </div>
      </div>

      <div className="box" style={{ marginTop: 14, padding: '4px 16px' }}>
        <Row icon={<Languages size={18} />} title={t.language} body={current?.native} onClick={() => setPicker(true)} />
        <Row
          icon={<ShieldCheck size={18} />}
          title={t.discreet}
          body={t.discreetBody}
          onClick={() => patch({ discreet: !profile?.discreet })}
          right={<span className={`toggle ${profile?.discreet ? 'on' : ''}`} />}
        />
        <Row icon={<LocateFixed size={18} />} title={t.location} body={profile?.lat ? 'Saved' : undefined} onClick={locate} />
      </div>

      <div className="section-title">Voice</div>
      <div className="box small">
        {(['stt', 'assistant', 'tts'] as const).map((key) => (
          <div key={key} className="row" style={{ justifyContent: 'space-between', padding: '6px 0' }}>
            <span>{{ stt: 'Speech recognition', assistant: 'Sakhi assistant', tts: 'Spoken replies' }[key]}</span>
            <span className="tag" style={{ background: 'var(--bg)' }}>
              <span className="dot" style={{ background: config?.voice[key] ? 'var(--ok)' : 'var(--red)' }} />
              {config?.voice[key] ? 'Ready' : t.keyNotSet}
            </span>
          </div>
        ))}
      </div>

      <div className="box" style={{ marginTop: 14, padding: '4px 16px' }}>
        <Row icon={<Trash2 size={18} />} title={t.deleteData} body="Conversations, cards, reminders, records" onClick={() => setConfirmDelete(true)} />
        <Row icon={<LogOut size={18} />} title={t.signOut} onClick={signOut} />
      </div>

      <p className="tiny muted" style={{ margin: '18px 6px', lineHeight: 1.6 }}>
        CARE RELAY does not diagnose or prescribe. Clinical decisions stay with qualified doctors. In an emergency call 108
        or 112. Partner facilities shown are demo data.
      </p>

      <Sheet open={picker} onClose={() => setPicker(false)}>
        <div className="h2" style={{ marginBottom: 12 }}>
          {t.chooseLanguage}
        </div>
        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10 }}>
          {config?.languages.map((lang) => (
            <button
              key={lang.code}
              className={`box tap ${lang.code === language ? 'ink' : ''}`}
              style={{ textAlign: 'left' }}
              onClick={() => {
                setLanguage(lang.code)
                setPicker(false)
              }}
            >
              <div style={{ fontWeight: 700, fontSize: 17 }}>{lang.native}</div>
              <div className="tiny" style={{ opacity: 0.6 }}>
                {lang.name}
              </div>
            </button>
          ))}
        </div>
      </Sheet>

      <Sheet open={confirmDelete} onClose={() => setConfirmDelete(false)}>
        <div className="h2">{t.deleteData}?</div>
        <p className="muted" style={{ margin: '8px 0 18px' }}>
          This permanently deletes your conversations, cards, appointments, reminders and cycle history. It cannot be undone.
        </p>
        <button className="pill block danger" onClick={wipe}>
          Delete permanently
        </button>
      </Sheet>

      <Sheet open={edit} onClose={() => setEdit(false)}>
        <div className="h2" style={{ marginBottom: 12 }}>
          Profile
        </div>
        <div className="col">
          {(['name', 'age', 'city'] as const).map((field) => (
            <label key={field} className="field" style={{ fontSize: 16 }}>
              <span className="muted small" style={{ width: 44 }}>
                {field}
              </span>
              <input
                value={form[field]}
                inputMode={field === 'age' ? 'numeric' : 'text'}
                onChange={(event) => setForm({ ...form, [field]: event.target.value })}
              />
            </label>
          ))}
          <button
            className="pill block"
            onClick={() =>
              patch({ name: form.name || null, city: form.city || null, age: form.age ? Number(form.age) : null })
                .then(() => setEdit(false))
                .catch(() => toast('Please check the details'))
            }
          >
            Save
          </button>
        </div>
      </Sheet>
    </div>
  )
}
