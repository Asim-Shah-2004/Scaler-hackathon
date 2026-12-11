import { createElement } from 'react'
import { createRoot } from 'react-dom/client'
import { BodyMap, markPoint, regionLabel } from '../components/BodyMap'
import type { Strings } from './i18n'
import { buildBrief } from './briefPdf'
import type { BriefSection } from './patientBrief'
import type { BodyMark, DoctorNote } from './types'

async function snapshotBodyMap(marks: BodyMark[], t: Strings): Promise<HTMLCanvasElement | undefined> {
  const host = document.createElement('div')
  host.setAttribute('aria-hidden', 'true')
  host.style.cssText = 'position:fixed;left:-1200px;top:0;width:540px;height:590px;pointer-events:none'
  document.body.append(host)
  const root = createRoot(host)
  try {
    root.render(createElement('div', { className: 'rx-body-map', style: { height: '590px' } },
      createElement(BodyMap, { point: null, back: markPoint(marks[0]).z < 0, t, marks, still: true })))
    const deadline = performance.now() + 6000
    while (performance.now() < deadline) {
      await new Promise(resolve => window.setTimeout(resolve, 60))
      const canvas = host.querySelector('[data-model-ready="true"] canvas')
      if (!(canvas instanceof HTMLCanvasElement) || !canvas.width || !canvas.height) continue
      await new Promise(resolve => window.setTimeout(resolve, 80))
      const picture = document.createElement('canvas')
      picture.width = canvas.width
      picture.height = canvas.height
      const context = picture.getContext('2d')
      if (!context) return undefined
      context.drawImage(canvas, 0, 0)
      return picture
    }
  } finally {
    root.unmount()
    host.remove()
  }
}

export async function buildDoctorNotePdf(note: DoctorNote, marks: BodyMark[], t: Strings, language: string, image?: HTMLCanvasElement) {
  const sections: BriefSection[] = [
    { id: 'flags', heading: 'Warning signs', lines: note.red_flags },
    { id: 'history', heading: 'History', lines: note.history },
    { id: 'meds', heading: 'Medicines', lines: note.medications },
    { id: 'cycle', heading: 'Cycle', lines: note.cycle ? [note.cycle] : [] },
    { id: 'reports', heading: 'Reports', lines: note.reports },
    { id: 'questions', heading: "Patient's questions", lines: note.questions },
  ].filter(section => section.lines.length)
  if (marks.length) sections.splice(note.red_flags.length ? 1 : 0, 0, {
    id: 'body',
    heading: 'Where it hurts',
    lines: marks.slice(0, 6).map(mark => regionLabel(t, mark.region) + (mark.note ? ': ' + mark.note : '')),
    image: image ?? await snapshotBodyMap(marks.slice(0, 6), t),
  })
  const stamp = new Intl.DateTimeFormat(language, { timeZone: 'Asia/Kolkata' }).format(new Date(note.created_at))
  return buildBrief('Clinical summary', stamp, t.briefFooter, sections, { summary: note.chief_complaint, quote: note.her_words })
}
