import { ArrowLeft, ArrowUpRight, BookOpen, FileText, History as HistoryIcon, House, Layers, MapPin, Mic, Minimize2, Redo2, Scan, Undo2, ZoomIn, ZoomOut } from 'lucide-react'
import { useCallback, useEffect, useRef, useState } from 'react'
import { BodyMap, markPoint, regionLabel, regionPoint, type BodyZoom, type Organ } from '../components/BodyMap'
import { fmt } from '../lib/i18n'
import { CareHistoryEntry, CareSummary, DocumentReview } from '../components/CareNotes'
import { Lessons, type LessonRequest } from '../components/Lessons'
import { MiniVoice } from '../components/MiniVoice'
import { PregnancyWeek } from '../components/PregnancyWeek'
import { ProviderSearch } from '../components/ProviderSearch'
import { ReportComparison } from '../components/ReportComparison'
import { api } from '../lib/api'
import type { BodyEdit, BodyMark, BodyPoint, BodyRegion, CareNote, ProviderSpecialty, WorkspacePanel } from '../lib/types'
import { useApp } from '../state'
import { useVoiceSession } from '../lib/voiceSession'
import '../styles/workspace.css'

export type WorkspaceRequest = LessonRequest & { mode: WorkspacePanel; region?: BodyRegion | null; specialty?: ProviderSpecialty; city?: string | null; edit?: BodyEdit; providerIndex?: number; whatsappDraft?: string; fromOutside?: boolean }

const regions = ['head', 'neck', 'chest', 'upper_abdomen', 'lower_abdomen', 'pelvis', 'left_side', 'right_side', 'upper_back', 'lower_back', 'arm', 'leg'] as const
const backRegions: string[] = ['upper_back', 'lower_back']
const initial = { past: [] as (BodyPoint | null)[], point: null as BodyPoint | null, future: [] as (BodyPoint | null)[] }

type History = typeof initial

const REGION_ORGANS: Partial<Record<BodyRegion, Organ[]>> = {
  head: ['brain', 'eyes'],
  neck: ['airway', 'spine'],
  chest: ['heart', 'lungs', 'breast', 'airway'],
  upper_back: ['lungs', 'spine'],
  upper_abdomen: ['liver', 'pancreas', 'spleen', 'small_intestine'],
  lower_abdomen: ['small_intestine', 'colon', 'uterus', 'bladder'],
  pelvis: ['uterus', 'ovaries', 'tubes', 'bladder', 'colon', 'pelvis_bone'],
  left_side: ['spleen', 'kidneys', 'colon'],
  right_side: ['liver', 'kidneys', 'colon'],
  lower_back: ['kidneys', 'spine'],
}
const FEMALE_ORGANS: Organ[] = ['uterus', 'ovaries', 'tubes', 'breast']

function organsAt(region: BodyRegion | undefined, female: boolean): Organ[] {
  return (region ? REGION_ORGANS[region] ?? [] : []).filter(organ => female || !FEMALE_ORGANS.includes(organ))
}

function organFor(point: BodyPoint, marks: BodyMark[], female: boolean): Organ | null {
  const found = organsAt(point.region, female)
  const note = marks.filter(mark => mark.region === point.region).map(mark => mark.note ?? '').join(' ')
  if (found.includes('breast') && /breast|nipple|lump|स्तन/i.test(note)) return 'breast'
  if (found.includes('bladder') && /urin|pee|bladder|पेशाब/i.test(note)) return 'bladder'
  return found[0] ?? null
}

function move(history: History, direction: 'undo' | 'redo'): History {
  const { past, point, future } = history
  if (direction === 'undo' && past.length) return { past: past.slice(0, -1), point: past.at(-1)!, future: [point, ...future] }
  if (direction === 'redo' && future.length) return { past: [...past, point], point: future[0], future: future.slice(1) }
  return history
}

export function Workspace({ requested }: { requested: WorkspaceRequest | null }) {
  const { back: goBack, go, t, language, selectBodyRegion, selectWorkspacePanel, profile, home } = useApp()
  const voice = useVoiceSession()
  const [focus, setFocus] = useState<BodyPoint | null>(null)
  const [inside, setInside] = useState(false)
  const [organ, setOrgan] = useState<Organ | null>(null)
  const [range, setRange] = useState<7 | 30 | 0>(30)
  const [fresh, setFresh] = useState<string | null>(null)
  const seen = useRef<Set<string> | null>(null)
  const marksRef = useRef<BodyMark[]>([])
  const femaleRef = useRef(true)
  femaleRef.current = profile?.gender !== 'male'
  const [history, setHistory] = useState(initial)
  const [marks, setMarks] = useState<BodyMark[]>([])
  const [compared, setCompared] = useState<BodyMark[]>([])
  const [notes, setNotes] = useState<CareNote[]>([])
  const [mode, setMode] = useState<WorkspacePanel | null>(requested?.mode ?? null)
  const [back, setBack] = useState(false)
  const [zoom, setZoom] = useState<BodyZoom | null>(null)
  const [lessonRequest, setLessonRequest] = useState<LessonRequest | null>(requested)
  const [showHistory, setShowHistory] = useState(false)
  const [error, setError] = useState(false)
  const [loadError, setLoadError] = useState(false)
  const [saving, setSaving] = useState(false)
  const [confirmed, setConfirmed] = useState(false)
  const pending = useRef<string | null>(null)
  const historySection = useRef<HTMLElement | null>(null)
  const handledRequest = useRef<WorkspaceRequest | null>(null)
  const trail = useRef<(WorkspacePanel | null)[]>([])
  const pick = useCallback((point: BodyPoint) => {
    pending.current = null
    selectBodyRegion(point.region)
    setHistory(({ past, point: previous }) => ({ past: [...past.slice(-39), previous], point, future: [] }))
    setFocus(point)
    setOrgan(organFor(point, marksRef.current, femaleRef.current))
    setError(false)
    setConfirmed(false)
  }, [selectBodyRegion])

  const reload = useCallback(async (current: () => boolean = () => true) => {
    try {
      const data = await api.bodyMarks()
      if (!current()) return
      const added = seen.current ? data.find(mark => !seen.current!.has(mark.id)) : undefined
      seen.current = new Set(data.map(mark => mark.id))
      setMarks(data)
      marksRef.current = data
      if (added) {
        setFresh(added.id)
        const at = markPoint(added)
        selectBodyRegion(at.region)
        setHistory(({ past, point: previous }) => ({ past: [...past.slice(-39), previous], point: at, future: [] }))
        setFocus(at)
        setOrgan(organFor(at, data, femaleRef.current))
        setBack(at.z < 0)
      }
      setLoadError(false)
    } catch {
      if (current()) setLoadError(true)
    }
  }, [])

  useEffect(() => {
    let active = true
    void reload(() => active)
    void api.careNotes().then((rows) => { if (active) setNotes(rows) }).catch(() => undefined)
    return () => { active = false }
  }, [reload])
  useEffect(() => {
    let active = true
    if (seen.current) void reload(() => active)
    return () => { active = false }
  }, [home, reload])

  const addNote = (note: CareNote) => setNotes((rows) => [note, ...rows.filter((row) => row.id !== note.id)])

  useEffect(() => {
    if (showHistory && mode === 'body') historySection.current?.scrollIntoView({ block: 'nearest' })
  }, [mode, showHistory])

  const navigateHistory = useCallback((direction: 'undo' | 'redo') => {
    const updated = move(history, direction)
    setHistory(updated)
    pending.current = null
    selectBodyRegion(updated.point?.region)
    if (updated.point) setBack(updated.point.z < 0)
    setError(false)
    setConfirmed(false)
  }, [history, selectBodyRegion])

  useEffect(() => {
    if (!requested || handledRequest.current === requested) return
    handledRequest.current = requested
    if (requested.fromOutside) trail.current = []
    else if (mode !== requested.mode) trail.current = [...trail.current.slice(-8), mode]
    setMode(requested.mode)
    if (requested.mode === 'research') setLessonRequest(requested)
    if (requested.region) {
      pick(regionPoint(requested.region))
      setBack(backRegions.includes(requested.region))
    } else if (requested.edit === 'undo' || requested.edit === 'redo') {
      navigateHistory(requested.edit)
    } else if (requested.edit === 'zoom_in' || requested.edit === 'zoom_out') {
      setZoom({ direction: requested.edit === 'zoom_in' ? 'in' : 'out' })
    } else if (requested.edit && history.point) {
      const step = 0.045
      const dx = requested.edit === 'left' ? step : requested.edit === 'right' ? -step : 0
      const dy = requested.edit === 'up' ? step : requested.edit === 'down' ? -step : 0
      const clamp = (value: number) => Math.min(1, Math.max(-1, value))
      pick({ ...history.point, x: clamp(history.point.x + dx), y: clamp(history.point.y + dy) })
    }
  }, [history.point, mode, navigateHistory, pick, requested])

  const save = async () => {
    if (!history.point || saving || confirmed) return
    const id = pending.current ??= crypto.randomUUID()
    setSaving(true)
    setError(false)
    try {
      const mark = await api.saveBodyMark({ id, ...history.point })
      setMarks((list) => [mark, ...list.filter((other) => other.id !== mark.id)])
      if (pending.current === id) setConfirmed(true)
    } catch {
      if (pending.current === id) setError(true)
    } finally {
      setSaving(false)
    }
  }

  const panels = [
    ['body', t.toolWhereItHurts, Scan], ['providers', t.firstTaskDoctor, MapPin],
    ['documents', t.firstTaskReport, FileText], ['summary', t.toolPrepareVisit, BookOpen],
    ['research', t.careResearch, BookOpen],
  ] as const
  const showPanel = (next: WorkspacePanel | null, remember = true) => {
    if (remember && mode !== next) trail.current = [...trail.current.slice(-8), mode]
    selectBodyRegion(next === 'body' ? history.point?.region : undefined)
    selectWorkspacePanel(next ?? undefined)
    setMode(next)
  }
  const openLesson = (topic?: LessonRequest['topic']) => {
    setLessonRequest({ topic })
    showPanel('research')
  }
  const since = range ? Date.now() - range * 86400000 : 0
  const shown = marks.filter(mark => new Date(mark.created_at).getTime() >= since)
  const here = history.point ? shown.filter(mark => mark.region === history.point!.region) : []
  const organNames: Record<Organ, [string, string]> = { uterus: [t.organUterus, t.organUterusAbout], ovaries: [t.organOvaries, t.organOvariesAbout], tubes: [t.organTubes, t.organTubesAbout], bladder: [t.organBladder, t.organBladderAbout], pelvis_bone: [t.organPelvis, t.organPelvisAbout], heart: [t.organHeart, t.organHeartAbout], breast: [t.organBreast, t.organBreastAbout], kidneys: [t.organKidneys, t.organKidneysAbout], brain: [t.organBrain, t.organBrainAbout], eyes: [t.organEyes, t.organEyesAbout], airway: [t.organAirway, t.organAirwayAbout], lungs: [t.organLungs, t.organLungsAbout], liver: [t.organLiver, t.organLiverAbout], pancreas: [t.organPancreas, t.organPancreasAbout], spleen: [t.organSpleen, t.organSpleenAbout], small_intestine: [t.organGut, t.organGutAbout], colon: [t.organColon, t.organColonAbout], spine: [t.organSpine, t.organSpineAbout] }
  const organText = organ && inside ? organNames[organ] : null
  const zoomOut = () => { setFocus(null); setOrgan(null) }
  const ask = () => {
    if (!history.point) return
    voice.begin()
    void voice.convo.send({ text: fmt(t.bodyAskSeed, { place: organText?.[0] ?? regionLabel(t, history.point.region) }) })
  }
  const bodyPanel = (
    <section className="body-studio" aria-label={t.bodyMap}>
      <BodyMap female={profile?.gender !== 'male'} point={history.point} back={back} t={t} onSelect={pick} zoom={zoom} marks={shown} focus={focus} inside={inside} organ={inside ? organ : null} fresh={fresh}
        onOrgan={(name, at) => { setOrgan(name); setFocus(at); setInside(true); selectBodyRegion(at.region); setHistory(({ past, point: previous }) => ({ past: [...past.slice(-39), previous], point: at, future: [] })); setConfirmed(false) }} />
      <div className="body-tools">
        <button className="icon-btn" type="button" onClick={() => setZoom({ direction: 'in' })} aria-label={t.zoomIn}><ZoomIn size={20} /></button>
        <button className="icon-btn" type="button" onClick={() => setZoom({ direction: 'out' })} aria-label={t.zoomOut}><ZoomOut size={20} /></button>
        <button className="icon-btn" type="button" aria-pressed={inside} onClick={() => setInside(!inside)} aria-label={t.bodyInside}><Layers size={19} /></button>
        <button className="icon-btn" type="button" disabled={!history.past.length} onClick={() => navigateHistory('undo')} aria-label={t.bodyUndo}><Undo2 size={18} /></button>
        <button className="icon-btn" type="button" disabled={!history.future.length} onClick={() => navigateHistory('redo')} aria-label={t.bodyRedo}><Redo2 size={18} /></button>
        {!profile?.discreet && <button className="icon-btn" type="button" onClick={() => setShowHistory(!showHistory)} aria-expanded={showHistory} aria-label={t.bodyHistory}><HistoryIcon size={20} /></button>}
        <button className="icon-btn" type="button" aria-label={t.careResearch} onClick={() => openLesson()}><BookOpen size={19} /></button>
      </div>
      {!profile?.discreet && marks.length > 0 && <div className="body-range" role="group" aria-label={t.bodyRange}>
        {([7, 30, 0] as const).map(days => <button key={days} type="button" aria-pressed={range === days} onClick={() => setRange(days)}>{days ? fmt(t.bodyLastDays, { n: String(days) }) : t.bodyAllTime}</button>)}
      </div>}
      <div className="body-layer" role="group" aria-label={t.bodyInside}>
        <button type="button" aria-pressed={!inside} onClick={() => { setInside(false); setOrgan(null) }}>{t.bodyOutside}</button>
        <button type="button" aria-pressed={inside} onClick={() => { setInside(true); if (history.point) setOrgan(organFor(history.point, marksRef.current, femaleRef.current)) }}>{t.bodyOrgans}</button>
      </div>
      {inside && !focus && <p className="body-inside-hint">{t.bodyInsideHint}</p>}
      {!focus && !profile?.discreet && <PregnancyWeek onAsk={week => { voice.begin(); void voice.convo.send({ text: fmt(t.pregAskSeed, { n: String(week) }) }) }} />}
      {focus && history.point && <article className="body-focus">
        <header>
          <strong>{organText?.[0] ?? regionLabel(t, history.point.region)}</strong>
          <button className="icon-btn" type="button" onClick={zoomOut} aria-label={t.bodyWholeBody}><Minimize2 size={17} /></button>
        </header>
        {organText && <p>{organText[1]}</p>}
        {inside && organsAt(history.point.region, profile?.gender !== 'male').length > 1 && <div className="body-organs" role="group" aria-label={t.bodyInside}>
          {organsAt(history.point.region, profile?.gender !== 'male').map(name => <button key={name} type="button" aria-pressed={organ === name} onClick={() => setOrgan(name)}>{organNames[name][0]}</button>)}
        </div>}
        {!profile?.discreet && here.slice(0, 3).map(mark => <p key={mark.id} className="body-focus-mark">
          <i style={{ background: ['#e2b84f', '#e2b84f', '#df9a4b', '#d87a45', '#c4614e', '#a63c2c'][mark.severity ?? 2] }} />
          <span>{mark.note || regionLabel(t, mark.region)}</span>
          <time dateTime={mark.created_at}>{new Intl.DateTimeFormat(language, { day: 'numeric', month: 'short', timeZone: 'Asia/Kolkata' }).format(new Date(mark.created_at))}</time>
        </p>)}
        <div className="body-focus-actions">
          <button className="btn sm" type="button" onClick={ask}><Mic size={16} />{t.bodyAskHere}</button>
          <button className="btn sm ghost" type="button" disabled={saving || confirmed} onClick={() => void save()}>{confirmed ? t.saved : saving ? t.statusThinking : t.bodySave}</button>
        </div>
      </article>}
      <div className="body-dock">
      <div className="body-view" role="group" aria-label={t.bodyMap}>
        <button type="button" aria-pressed={!back} onClick={() => { setBack(false); setFocus(null) }}>{t.bodyViewFront}</button>
        <button type="button" aria-pressed={back} onClick={() => { setBack(true); setFocus(null) }}>{t.bodyViewBack}</button>
      </div>
      <div className="workspace-regions" aria-label={t.bodyChoose} role="group">
        {regions.map((region) => (
          <button key={region} className="chip" type="button" aria-pressed={history.point?.region === region} onClick={() => {
            pick(regionPoint(region))
            setBack(backRegions.includes(region))
          }}>{regionLabel(t, region)}</button>
        ))}
      </div>
      <div className="body-confirm">
      <div className="workspace-status" role="status">
        {error ? t.networkProblem : confirmed ? t.saved : history.point ? regionLabel(t, history.point.region) : t.bodyChoose}
      </div>
      </div>
      </div>
    </section>
  )
  return (
    <>
    <div className={`page workspace-page${mode === 'body' ? ' workspace-full-body' : ''}`}>
      <header className="topbar workspace-topbar">
        <button className="icon-btn" onClick={() => trail.current.length ? showPanel(trail.current.pop() ?? null, false) : goBack()} aria-label={t.back}><ArrowLeft size={22} /></button>
        <h1>{panels.find(([name]) => name === mode)?.[1] ?? t.careWorkspace}</h1>
        <button className="icon-btn" type="button" onClick={() => go('home')} aria-label={t.navHome}><House size={19} /></button>
      </header>
      {mode !== 'documents' && mode !== 'research' && <div className="workspace-voice"><MiniVoice inline compact={mode === 'body'} /></div>}
      {!mode && <nav className="workspace-directory" aria-label={t.careWorkspace}>
        {panels.map(([next, name, Icon]) => (
          <button key={next} type="button" onClick={() => showPanel(next)}><Icon size={21} /><span>{name}</span><ArrowUpRight size={18} /></button>
        ))}
      </nav>}
      {mode === 'body' && bodyPanel}
      {mode === 'providers' && <ProviderSearch request={requested?.mode === 'providers' ? requested : null} />}
      {mode === 'documents' && <DocumentReview onSaved={addNote} openLesson={openLesson} />}
      {mode === 'research' && <Lessons request={lessonRequest} />}
      {mode === 'summary' && <CareSummary notes={notes} marks={marks} onDocuments={() => showPanel('documents')} />}
      {!profile?.discreet && mode === 'body' && showHistory && (
        <section className="workspace-history" aria-label={t.bodyHistory} ref={historySection}>
          <h2>{t.bodyHistory}</h2>
          {loadError && <button className="btn sm ghost" onClick={() => void reload()}>{t.retry}</button>}
          {!loadError && !marks.length && <p>{t.bodyNoMarks}</p>}
          {compared.length === 2 && <div className="workspace-provider-compare" aria-label={t.bodyCompare}>
            {compared.map(mark => <section className="workspace-card" key={mark.id}>
              <strong>{regionLabel(t, mark.region)}</strong>
              <BodyMap point={markPoint(mark)} back={markPoint(mark).z < 0} t={t} marks={[mark]} />
            </section>)}
          </div>}
          {marks.map(mark => <div key={mark.id} className="workspace-entry">
            <button className="link" onClick={() => { pick(markPoint(mark)); setBack(markPoint(mark).z < 0); setConfirmed(true) }}>
              {mark.note || regionLabel(t, mark.region)} · <time dateTime={mark.created_at}>{new Intl.DateTimeFormat(language, { dateStyle: 'medium', timeZone: 'Asia/Kolkata' }).format(new Date(mark.created_at))}</time>
            </button>
            {marks.length > 1 && <button className="btn sm ghost" aria-pressed={compared.some(item => item.id === mark.id)} onClick={() => {
              setCompared(items => items.some(item => item.id === mark.id) ? items.filter(item => item.id !== mark.id) : [...items.slice(-1), mark])
            }}>{t.bodyCompare}</button>}
          </div>)}
        </section>
      )}
      {!profile?.discreet && mode === 'documents' && notes.length > 0 && (
        <section className="workspace-history" aria-label={t.careConfirmedNotes}>
          <ReportComparison notes={notes} />
          <h2>{t.careConfirmedNotes}</h2>
          {notes.map((note) => <CareHistoryEntry key={note.id} note={note} onUpdated={addNote} />)}
        </section>
      )}
    </div>
    {mode === 'documents' && <MiniVoice />}
    </>
  )
}
