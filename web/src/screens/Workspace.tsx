import { Background, BackgroundVariant, ControlButton, Controls, ReactFlow, ViewportPortal, type ReactFlowInstance } from '@xyflow/react'
import { ArrowLeft, ArrowUpRight, BookOpen, FileText, History as HistoryIcon, House, MapPin, Maximize, Redo2, Scan, Undo2, ZoomIn, ZoomOut } from 'lucide-react'
import { useCallback, useEffect, useRef, useState } from 'react'
import { BodyMap, regionLabel, regionPoint, type BodyZoom } from '../components/BodyMap'
import { CareHistoryEntry, CareSummary, DocumentReview } from '../components/CareNotes'
import { Lessons, type LessonRequest } from '../components/Lessons'
import { MiniVoice } from '../components/MiniVoice'
import { ProviderSearch } from '../components/ProviderSearch'
import { ReportComparison } from '../components/ReportComparison'
import { api } from '../lib/api'
import type { BodyEdit, BodyMark, BodyPoint, BodyRegion, CareNote, ProviderSpecialty, WorkspacePanel } from '../lib/types'
import { useApp } from '../state'
import '@xyflow/react/dist/style.css'
import '../styles/workspace.css'

export type WorkspaceRequest = LessonRequest & { mode: WorkspacePanel; region?: BodyRegion | null; specialty?: ProviderSpecialty; city?: string | null; edit?: BodyEdit; providerIndex?: number; fromOutside?: boolean }

const regions = ['head', 'chest', 'lower_abdomen', 'left_side', 'right_side', 'lower_back'] as const
const homeViewport = { x: 16, y: 16, zoom: 1 }
const initial = { past: [] as (BodyPoint | null)[], point: null as BodyPoint | null, future: [] as (BodyPoint | null)[] }

type History = typeof initial

function move(history: History, direction: 'undo' | 'redo'): History {
  const { past, point, future } = history
  if (direction === 'undo' && past.length) return { past: past.slice(0, -1), point: past.at(-1)!, future: [point, ...future] }
  if (direction === 'redo' && future.length) return { past: [...past, point], point: future[0], future: future.slice(1) }
  return history
}

export function Workspace({ requested }: { requested: WorkspaceRequest | null }) {
  const { back: goBack, go, t, language, selectBodyRegion, selectWorkspacePanel, profile } = useApp()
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
  const flow = useRef<ReactFlowInstance | null>(null)
  const handledRequest = useRef<WorkspaceRequest | null>(null)
  const trail = useRef<(WorkspacePanel | null)[]>([])
  const pick = useCallback((point: BodyPoint) => {
    pending.current = null
    selectBodyRegion(point.region)
    setHistory(({ past, point: previous }) => ({ past: [...past.slice(-39), previous], point, future: [] }))
    setError(false)
    setConfirmed(false)
  }, [selectBodyRegion])

  const reload = useCallback(async (current: () => boolean = () => true) => {
    try {
      const data = await api.bodyMarks()
      if (!current()) return
      setMarks(data)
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
      setBack(requested.region === 'lower_back')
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
  const bodyPanel = (
    <section className="body-studio" aria-label={t.bodyMap}>
      <BodyMap point={history.point} back={back} t={t} onSelect={pick} zoom={zoom} />
      <div className="body-tools">
        <button className="icon-btn" type="button" onClick={() => setZoom({ direction: 'in' })} aria-label={t.zoomIn}><ZoomIn size={20} /></button>
        <button className="icon-btn" type="button" onClick={() => setZoom({ direction: 'out' })} aria-label={t.zoomOut}><ZoomOut size={20} /></button>
        <button className="icon-btn" type="button" disabled={!history.past.length} onClick={() => navigateHistory('undo')} aria-label={t.bodyUndo}><Undo2 size={18} /></button>
        <button className="icon-btn" type="button" disabled={!history.future.length} onClick={() => navigateHistory('redo')} aria-label={t.bodyRedo}><Redo2 size={18} /></button>
        {!profile?.discreet && <button className="icon-btn" type="button" onClick={() => setShowHistory(!showHistory)} aria-expanded={showHistory} aria-label={t.bodyHistory}><HistoryIcon size={20} /></button>}
        <button className="icon-btn" type="button" aria-label={t.careResearch} onClick={() => openLesson()}><BookOpen size={19} /></button>
      </div>
      <div className="body-dock">
      <div className="body-view" role="group" aria-label={t.bodyMap}>
        <button type="button" aria-pressed={!back} onClick={() => setBack(false)}>{t.bodyViewFront}</button>
        <button type="button" aria-pressed={back} onClick={() => setBack(true)}>{t.bodyViewBack}</button>
      </div>
      <div className="workspace-regions" aria-label={t.bodyChoose} role="group">
        {regions.map((region) => (
          <button key={region} className="chip" type="button" aria-pressed={history.point?.region === region} onClick={() => {
            pick(regionPoint(region))
            setBack(region === 'lower_back')
          }}>{regionLabel(t, region)}</button>
        ))}
      </div>
      <div className="body-confirm">
      <div className="workspace-status" role="status">
        {error ? t.networkProblem : confirmed ? t.saved : history.point ? regionLabel(t, history.point.region) : t.bodyChoose}
      </div>
      {history.point && <button className="btn sm" type="button" disabled={saving || confirmed} onClick={() => void save()}>{saving ? t.statusThinking : t.bodySave}</button>}
      </div>
      </div>
    </section>
  )
  return (
    <div className={`page workspace-page${mode === 'body' ? ' workspace-full-body' : ''}`}>
      <header className="topbar workspace-topbar">
        <button className="icon-btn" onClick={() => trail.current.length ? showPanel(trail.current.pop() ?? null, false) : goBack()} aria-label={t.back}><ArrowLeft size={22} /></button>
        <h1>{panels.find(([name]) => name === mode)?.[1] ?? t.careWorkspace}</h1>
        <button className="icon-btn" type="button" onClick={() => go('home')} aria-label={t.navHome}><House size={19} /></button>
      </header>
      {mode !== 'research' && <div className="workspace-voice"><MiniVoice inline compact={mode === 'body'} /></div>}
      {!mode && <nav className="workspace-directory" aria-label={t.careWorkspace}>
        {panels.map(([next, name, Icon]) => (
          <button key={next} type="button" onClick={() => showPanel(next)}><Icon size={21} /><span>{name}</span><ArrowUpRight size={18} /></button>
        ))}
      </nav>}
      {mode === 'body' && bodyPanel}
      {mode === 'providers' && <ProviderSearch request={requested?.mode === 'providers' ? requested : null} />}
      {mode === 'documents' && <DocumentReview onSaved={addNote} openLesson={openLesson} />}
      {mode === 'research' && <Lessons request={lessonRequest} />}
      {mode === 'summary' && <div className="workspace-grid" aria-label={t.careWorkspace}>
        <ReactFlow
          key={mode}
          style={{ colorScheme: 'light', background: 'var(--bg)' }}
          onInit={(instance) => { flow.current = instance }}
          defaultViewport={homeViewport}
          minZoom={0.55}
          maxZoom={1.5}
          nodesDraggable={false}
          nodesConnectable={false}
          elementsSelectable={false}
          zoomOnScroll={false}
          proOptions={{ hideAttribution: true }}
        >
          <Background gap={20} size={1} variant={BackgroundVariant.Dots} />
          <ViewportPortal><div className="workspace-node nodrag nopan"><CareSummary notes={notes} marks={marks} /></div></ViewportPortal>
          <Controls showInteractive={false} showFitView={false} position="bottom-right">
            <ControlButton onClick={() => { void flow.current?.setViewport(homeViewport) }} title={t.careCenterCanvas} aria-label={t.careCenterCanvas}>
              <Maximize size={16} />
            </ControlButton>
          </Controls>
        </ReactFlow>
      </div>}
      {!profile?.discreet && mode === 'body' && showHistory && (
        <section className="workspace-history" aria-label={t.bodyHistory} ref={historySection}>
          <h2>{t.bodyHistory}</h2>
          {loadError && <button className="btn sm ghost" onClick={() => void reload()}>{t.retry}</button>}
          {!loadError && !marks.length && <p>{t.bodyNoMarks}</p>}
          {compared.length === 2 && <div className="workspace-provider-compare" aria-label={t.bodyCompare}>
            {compared.map(mark => <section className="workspace-card" key={mark.id}>
              <strong>{regionLabel(t, mark.region)}</strong>
              <BodyMap point={mark} back={mark.z < 0} t={t} />
            </section>)}
          </div>}
          {marks.map(mark => <div key={mark.id} className="workspace-entry">
            <button className="link" onClick={() => { pick(mark); setBack(mark.z < 0); setConfirmed(true) }}>
              {regionLabel(t, mark.region)} · <time dateTime={mark.created_at}>{new Intl.DateTimeFormat(language, { dateStyle: 'medium', timeZone: 'Asia/Kolkata' }).format(new Date(mark.created_at))}</time>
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
          {notes.map((note) => <CareHistoryEntry key={note.id} note={note} />)}
        </section>
      )}
    </div>
  )
}
