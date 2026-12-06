import {
  ArrowLeft, ArrowRight, BookOpen, CircleHelp, Eraser, Globe, Hand, Mic, Pencil, PhoneOff,
  RotateCw, Scan, Trash2, Undo2, Volume2, ZoomIn, ZoomOut,
} from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { anatomyContent, anatomyModels, anatomyTopics, type AnatomyFocus } from '../lib/anatomy'
import { fmt } from '../lib/i18n'
import type { AnatomyAction, LessonTopic } from '../lib/types'
import { useVoiceSession } from '../lib/voiceSession'
import { useApp } from '../state'
import { MiniVoice } from './MiniVoice'
import { AnatomyStage, prepareAnatomyModel, type AnatomyTool, type StageAction, type StageSketches } from './AnatomyStage'
import '../styles/anatomy.css'

export type LessonRequest = { topic?: LessonTopic | null; lessonStep?: AnatomyAction | null }

export function Lessons({ request }: { request: LessonRequest | null }) {
  const { t, config, setAnatomyView, route } = useApp()
  const { convo, active, begin, end } = useVoiceSession()
  const [topic, setTopic] = useState<LessonTopic | null>(request?.topic ?? null)
  const [stage, setStage] = useState<'answer' | 'model' | 'finish'>('answer')
  const [viewIndex, setViewIndex] = useState(0)
  const [tool, setTool] = useState<AnatomyTool>('orbit')
  const [action, setAction] = useState<StageAction | null>(null)
  const [lastCallItem, setLastCallItem] = useState(0)
  const applied = useRef<LessonRequest | null>(null)
  const sketches = useRef<StageSketches>(new Map())
  const lesson = topic ? anatomyContent[topic] : null
  const model = lesson?.models[viewIndex]
  const spoken = lesson ? t[lesson.answer] : ''
  const catalog = !lesson
  const isLastView = lesson && viewIndex === lesson.models.length - 1
  const callItems = convo.items.slice(lastCallItem).reverse()
  const latestUser = callItems.find(item => item.kind === 'user')
  const latestReply = callItems.find(item => item.kind === 'assistant')
  const voiceStatus = {
    idle: t.statusIdle, listening: t.statusListening, thinking: t.statusThinking, speaking: t.statusSpeaking,
  }[convo.phase]

  function openModel() {
    setLastCallItem(convo.items.length)
    setStage('model')
  }

  function selectTopic(next: LessonTopic | null) {
    setTopic(next)
    setStage('answer')
    setViewIndex(0)
    setAction(null)
    setTool('orbit')
  }

  function nextView() {
    if (!lesson) return
    if (stage !== 'model') { openModel(); return }
    setAction(null)
    if (isLastView) setStage('finish')
    else setViewIndex(viewIndex + 1)
  }

  useEffect(() => {
    if (route === 'workspace') setAnatomyView(topic ?? undefined, stage === 'model' ? model : undefined)
    return () => setAnatomyView()
  }, [model, route, setAnatomyView, stage, topic])

  useEffect(() => {
    if (route !== 'workspace' || !model || stage === 'finish') return
    void prepareAnatomyModel(model).catch(() => undefined)
    const next = lesson?.models[viewIndex + 1]
    if (stage !== 'model' || !next) return
    const timer = window.setTimeout(() => { void prepareAnatomyModel(next).catch(() => undefined) }, 350)
    return () => window.clearTimeout(timer)
  }, [lesson, model, route, stage, viewIndex])

  useEffect(() => {
    if (!request || request === applied.current || route !== 'workspace') return
    const step = request.lessonStep
    if (step === 'read' && convo.phase !== 'idle' && convo.phase !== 'listening') return
    applied.current = request
    if (request.topic && (request.topic !== topic || !step)) {
      selectTopic(request.topic)
      return
    }
    if (!step) { selectTopic(null); return }
    if (!lesson) return
    if (step === 'open') openModel()
    else if (step === 'next') nextView()
    else if (step === 'previous') {
      setAction(null)
      if (viewIndex) setViewIndex(viewIndex - 1)
      else setStage('answer')
    } else if (step === 'read') {
      if (spoken) void convo.speakText(spoken)
    } else if (stage === 'model') {
      if (step === 'rotate' || step === 'zoom_in' || step === 'zoom_out') setAction({ kind: step })
      else if (step === 'mark') setAction({ kind: 'mark' })
      else if (step.startsWith('mark_')) setAction({ kind: 'mark', focus: step.slice(5) as AnatomyFocus })
    }
  }, [request, route, topic, lesson, model, stage, viewIndex, spoken, convo.phase, convo.speakText])

  if (catalog) return (
    <section className="anatomy-studio">
      <h2>{t.anatomyIntroTitle}</h2>
      <p>{t.anatomyIntroBody}</p>
      <div className="workspace-voice"><MiniVoice inline /></div>
      <div className="anatomy-questions">
        {anatomyTopics.map(item => (
          <button type="button" className="anatomy-question" key={item} onClick={() => selectTopic(item)}>
            <CircleHelp size={19} aria-hidden /><span>{t[anatomyContent[item].question]}</span><ArrowRight size={18} aria-hidden />
          </button>
        ))}
      </div>
    </section>
  )

  const source = <a className="anatomy-source" href={lesson.source[1]} target="_blank" rel="noreferrer">
    <Globe size={15} aria-hidden /> {lesson.source[0]}
  </a>

  if (stage !== 'model' || !model) return (
    <section className="anatomy-studio">
      <button className="btn sm ghost" type="button" onClick={() => selectTopic(null)}><ArrowLeft size={17} /> {t.anatomyMore}</button>
      <article className="anatomy-answer" data-anatomy-answer>
        <h2>{t[lesson.question]}</h2>
        <p>{spoken}</p>
        <div className="anatomy-answer-row">
          <strong>{t.anatomyLookFor}</strong>
          <p>{t[lesson.inspect]}</p>
        </div>
        <div className="anatomy-answer-row">
          <strong>{t.anatomyNextStep}</strong>
          <p>{t[lesson.followup]}</p>
        </div>
        {source}
      </article>
      <div className="workspace-actions">
        <button className="btn" type="button" onClick={openModel}><Scan size={18} />{t.anatomyOpen}</button>
        {config?.voice.tts && <button className="btn sm ghost" type="button" onClick={() => void convo.speakText(spoken)}>
          <Volume2 size={18} /> {t.lessonListen}
        </button>}
      </div>
      <div className="workspace-voice"><MiniVoice inline /></div>
    </section>
  )

  return (
    <section className="anatomy-studio anatomy-live">
      <header className="anatomy-live-header">
        <button className="icon-btn" type="button" aria-label={viewIndex ? t.anatomyPreviousModel : t.anatomyBackAnswer} onClick={() => {
          setAction(null)
          if (viewIndex) setViewIndex(viewIndex - 1)
          else setStage('answer')
        }}><ArrowLeft size={20} /></button>
        <div><small>{fmt(t.anatomyModelCount, { n: viewIndex + 1, total: lesson.models.length })}</small><h2>{t[anatomyModels[model]]}</h2></div>
        <button className="btn sm ghost" type="button" onClick={nextView} aria-label={isLastView ? t.anatomyContinue : t.anatomyNextModel}>
          {isLastView ? t.done : <ArrowRight size={20} />}
        </button>
      </header>
      <div className="anatomy-model-wrap">
        <div className="anatomy-tools" role="group" aria-label={t.anatomyReference}>
          <button className="icon-btn" type="button" aria-label={t.anatomyOrbit} aria-pressed={tool === 'orbit'} onClick={() => setTool('orbit')}><Hand size={18} /></button>
          <button className="icon-btn" type="button" aria-label={t.anatomyMark} aria-pressed={tool === 'draw'} onClick={() => setTool('draw')}><Pencil size={18} /></button>
          <button className="icon-btn" type="button" aria-label={t.anatomyErase} aria-pressed={tool === 'erase'} onClick={() => setTool('erase')}><Eraser size={18} /></button>
          <button className="icon-btn" type="button" aria-label={t.bodyUndo} onClick={() => setAction({ kind: 'undo' })}><Undo2 size={18} /></button>
          <button className="icon-btn" type="button" aria-label={t.anatomyClear} onClick={() => setAction({ kind: 'clear' })}><Trash2 size={18} /></button>
          <button className="icon-btn" type="button" aria-label={t.zoomIn} onClick={() => setAction({ kind: 'zoom_in' })}><ZoomIn size={18} /></button>
          <button className="icon-btn" type="button" aria-label={t.zoomOut} onClick={() => setAction({ kind: 'zoom_out' })}><ZoomOut size={18} /></button>
          <button className="icon-btn" type="button" aria-label={t.anatomyRotate} onClick={() => setAction({ kind: 'rotate' })}><RotateCw size={17} /></button>
        </div>
        {route === 'workspace' && <AnatomyStage key={model} model={model} tool={tool} action={action} sketchKey={topic + '/' + model} sketches={sketches.current} zoomLabels />}
      </div>
      <div className="anatomy-transcript">
        <small><span className={`live-dot ${active ? 'on' : ''}`} /> {active ? voiceStatus : t.voiceEyebrow}</small>
        {!!(convo.phase === 'listening' && active && convo.heard || latestUser?.text) && <div><strong>{t.youSaid}</strong>
          <p>{convo.phase === 'listening' && active && convo.heard ? convo.heard : latestUser?.text}</p>
        </div>}
        <p aria-live="polite">{latestReply?.text || t[lesson.inspect]}</p>
      </div>
      <div className="anatomy-actions">
        <button className="btn sm ghost" type="button" onClick={() => {
          setAction({ kind: 'mark', focus: model === 'overview' ? (topic === 'fibroids' ? 'uterus' : 'bladder') : undefined })
          if (config?.voice.tts && convo.phase === 'idle') void convo.speakText(t[lesson.inspect])
        }}>{t.anatomyHighlight}</button>
        <button className="round sage" type="button" aria-label={t.askSakhi} onClick={() => { begin(); convo.tap() }}><Mic size={21} /></button>
        {active && <button className="round clay" type="button" aria-label={t.endConversation} onClick={end}><PhoneOff size={21} /></button>}
      </div>
      <div className="workspace-actions anatomy-live-links">
        <button className="btn sm ghost" type="button" onClick={() => setStage('answer')}><BookOpen size={16} /> {t.anatomyBackAnswer}</button>
        <a className="anatomy-source" href={`${import.meta.env.BASE_URL}anatomy/credits.txt`} target="_blank" rel="noreferrer">{t.anatomyModelCredit}</a>
      </div>
    </section>
  )
}

export function reportLesson(text: string): LessonTopic | undefined {
  if (/fibroid|फाइब्रॉइड/i.test(text)) return 'fibroids'
  if (/\b(?:pcos|pcod)\b|पीसीओएस/i.test(text)) return 'pcos'
  if (/an[ae]emia|ha?emoglobin|एनीमिया/i.test(text)) return 'anaemia'
  if (/endometriosis|एंडोमेट्रियोसिस/i.test(text)) return 'endometriosis'
  if (/placenta|प्लेसेंटा/i.test(text)) return 'pregnancy'
  if (/cervix|cervical|गर्भाशय ग्रीवा/i.test(text)) return 'screening'
}
