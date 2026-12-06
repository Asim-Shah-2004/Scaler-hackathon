import { ArrowLeft, ArrowRight, BookOpen, ExternalLink, Volume2, ZoomIn, ZoomOut } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { useVoiceSession } from '../lib/voiceSession'
import type { BodyRegion, LessonTopic } from '../lib/types'
import type { StringKey } from '../lib/i18n'
import { useApp } from '../state'
import { BodyMap, regionPoint, type BodyZoom } from './BodyMap'

type Lesson = {
  name: StringKey
  text: [StringKey, StringKey, StringKey]
  region: [BodyRegion | null, BodyRegion | null]
  answer: boolean
  source: [string, string]
}

const lessons: Record<LessonTopic, Lesson> = {
  fibroids: {
    name: 'careFibroidTopic', text: ['lessonFibroidIntro', 'lessonFibroidPractice', 'lessonFibroidCheck'],
    region: ['lower_abdomen', 'lower_back'], answer: true, source: ['MedlinePlus', 'https://medlineplus.gov/uterinefibroids.html'],
  },
  pcos: {
    name: 'carePcosTopic', text: ['lessonPcosIntro', 'lessonPcosPractice', 'lessonPcosCheck'],
    region: ['lower_abdomen', null], answer: false, source: ['WHO', 'https://www.who.int/news-room/fact-sheets/detail/polycystic-ovary-syndrome'],
  },
  anaemia: {
    name: 'careAnaemiaTopic', text: ['lessonAnaemiaIntro', 'lessonAnaemiaPractice', 'lessonAnaemiaCheck'],
    region: [null, null], answer: true, source: ['WHO', 'https://www.who.int/health-topics/anaemia'],
  },
  endometriosis: {
    name: 'lessonEndometriosis', text: ['lessonEndometriosisIntro', 'lessonEndometriosisPractice', 'lessonEndometriosisCheck'],
    region: ['lower_abdomen', 'lower_back'], answer: true, source: ['WHO', 'https://www.who.int/news-room/fact-sheets/detail/endometriosis'],
  },
  menopause: {
    name: 'lessonMenopause', text: ['lessonMenopauseIntro', 'lessonMenopausePractice', 'lessonMenopauseCheck'],
    region: [null, null], answer: true, source: ['WHO', 'https://www.who.int/news-room/fact-sheets/detail/menopause'],
  },
  cycle: {
    name: 'lessonCycle', text: ['lessonCycleIntro', 'lessonCyclePractice', 'lessonCycleCheck'],
    region: ['lower_abdomen', null], answer: true, source: ['Office on Women’s Health', 'https://womenshealth.gov/menstrual-cycle'],
  },
}

export type LessonRequest = { topic?: LessonTopic | null; lessonStep?: 'next' | 'previous' | 'read' | null }

export function Lessons({ request }: { request: LessonRequest | null }) {
  const { t, config, selectBodyRegion } = useApp()
  const { convo: { phase, speakText } } = useVoiceSession()
  const [topic, setTopic] = useState<LessonTopic>(request?.topic ?? 'fibroids')
  const [step, setStep] = useState(0)
  const [answer, setAnswer] = useState<boolean>()
  const [zoom, setZoom] = useState<BodyZoom | null>(null)
  const handled = useRef<LessonRequest | null>(null)
  const lesson = lessons[topic]
  const text = t[lesson.text[step]]
  const region = step < 2 ? lesson.region[step] : null
  const goTo = (next: number) => {
    setStep(Math.max(0, Math.min(2, next)))
    setAnswer(undefined)
  }
  const choose = (id: LessonTopic) => {
    setTopic(id)
    setZoom(null)
    goTo(0)
  }
  useEffect(() => {
    selectBodyRegion(region ?? undefined)
    return () => selectBodyRegion()
  }, [region, selectBodyRegion])
  useEffect(() => {
    if (!request || handled.current === request) return
    if (request.lessonStep === 'read' && phase !== 'idle' && phase !== 'listening') return
    handled.current = request
    if (request.topic) choose(request.topic)
    if (request.lessonStep === 'read') void speakText(text).catch(() => undefined)
    if (request.lessonStep === 'next') goTo(step + 1)
    if (request.lessonStep === 'previous') goTo(step - 1)
  }, [phase, request, speakText, step, text])

  return <section className="lesson-studio">
    <label className="workspace-field">
      {t.lessonChoose}
      <select value={topic} onChange={event => choose(event.target.value as LessonTopic)}>
        {Object.entries(lessons).map(([id, entry]) => <option key={id} value={id}>{t[entry.name]}</option>)}
      </select>
    </label>
    <div className="lesson-scene">
      {step < 2 && region && <div className="lesson-body">
        <BodyMap point={regionPoint(region)} back={region === 'lower_back'} t={t} zoom={zoom} />
        <div className="body-tools">
          <button className="icon-btn" onClick={() => setZoom({ direction: 'in' })} aria-label={t.zoomIn}><ZoomIn size={20} /></button>
          <button className="icon-btn" onClick={() => setZoom({ direction: 'out' })} aria-label={t.zoomOut}><ZoomOut size={20} /></button>
        </div>
        <small>{t.lessonIllustration}</small>
      </div>}
      <article className="lesson-step" key={topic + step}>
        <div className="lesson-progress" aria-label={step + 1 + ' / 3'}>
          {[0, 1, 2].map(index => <span key={index} data-reached={index <= step} />)}
        </div>
        <h2>{step === 2 ? t.lessonCheck : t[lesson.name]}</h2>
        <p>{text}</p>
        {step === 2 && <div className="workspace-actions">
          <button className="btn sm ghost" aria-pressed={answer === true} onClick={() => setAnswer(true)}>{t.lessonTrue}</button>
          <button className="btn sm ghost" aria-pressed={answer === false} onClick={() => setAnswer(false)}>{t.lessonFalse}</button>
          {answer !== undefined && <strong role="status">{answer === lesson.answer ? t.lessonCorrect : t.lessonRetry}</strong>}
        </div>}
        <div className="lesson-controls">
          <button className="icon-btn" type="button" disabled={step === 0} onClick={() => goTo(step - 1)} aria-label={t.lessonPrevious}><ArrowLeft size={19} /></button>
          <button className="btn ghost sm" disabled={!config?.voice.tts} onClick={() => void speakText(text).catch(() => undefined)}><Volume2 size={17} /> {t.lessonListen}</button>
          <button className="icon-btn" type="button" disabled={step === 2} onClick={() => goTo(step + 1)} aria-label={t.lessonNext}><ArrowRight size={19} /></button>
        </div>
        <a href={lesson.source[1]} target="_blank" rel="noreferrer"><BookOpen size={15} /> {lesson.source[0]} <ExternalLink size={13} /></a>
      </article>
    </div>
  </section>
}

export function reportLesson(text: string): LessonTopic | undefined {
  if (/fibroid|फाइब्रॉइड/i.test(text)) return 'fibroids'
  if (/\b(?:pcos|pcod)\b|पीसीओएस/i.test(text)) return 'pcos'
  if (/an[ae]emia|ha?emoglobin|एनीमिया/i.test(text)) return 'anaemia'
  if (/endometriosis|एंडोमेट्रियोसिस/i.test(text)) return 'endometriosis'
}
