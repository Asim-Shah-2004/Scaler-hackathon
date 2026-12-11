import type { Strings } from './i18n'
import type { CarePlan, PlanStep } from './types'

const W = 1190
const H = 1684
const FONT = 'Poppins, system-ui, sans-serif'
const TONE: Record<PlanStep['kind'], [string, string]> = {
  concern: ['#f8d7e4', '#8e3a5f'],
  visit: ['#E9EFDF', '#365333'],
  reminder: ['#eee6f8', '#5b3f8c'],
  meal: ['#fbe9d0', '#8a5a1c'],
  message: ['#e3eef6', '#2f5875'],
  whatsapp: ['#dcf5e3', '#1d7a46'],
}
const GLYPH: Record<PlanStep['kind'], string> = { concern: '!', visit: '+', reminder: '⏰', meal: '◐', message: '✉', whatsapp: '➤' }

function wrap(ctx: CanvasRenderingContext2D, text: string, width: number) {
  const lines: string[] = []
  let line = ''
  for (const word of text.split(/\s+/)) {
    const next = line ? `${line} ${word}` : word
    if (ctx.measureText(next).width > width && line) {
      lines.push(line)
      line = word
    } else line = next
  }
  if (line) lines.push(line)
  return lines
}

function round(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number, fill: string) {
  ctx.fillStyle = fill
  ctx.beginPath()
  ctx.roundRect(x, y, w, h, r)
  ctx.fill()
}

export function statusLabel(step: PlanStep, t: Strings) {
  return {
    done: t.planStatusDone, calling: t.planStatusCalling, ready: t.planStatusReady,
    sending: t.planStatusSending, skipped: t.planStatusSkipped, failed: t.planStatusFailed,
  }[step.status]
}

export async function drawPlan(plan: CarePlan, t: Strings, name: string) {
  await document.fonts.ready
  const canvas = document.createElement('canvas')
  canvas.width = W
  canvas.height = H
  const ctx = canvas.getContext('2d')!
  ctx.fillStyle = '#F7F6F2'
  ctx.fillRect(0, 0, W, H)

  round(ctx, 50, 50, W - 100, 300, 36, '#E9EFDF')
  ctx.fillStyle = '#52734D'
  ctx.font = `600 24px ${FONT}`
  ctx.fillText(t.planPdfTitle.toUpperCase(), 100, 120)
  ctx.fillStyle = '#1f2a1d'
  ctx.font = `700 54px ${FONT}`
  wrap(ctx, plan.goal, 720).slice(0, 2).forEach((line, i) => ctx.fillText(line, 100, 190 + i * 64))
  ctx.fillStyle = '#5d6a58'
  ctx.font = `400 26px ${FONT}`
  ctx.fillText(`${name} · ${new Date(plan.created_at).toLocaleDateString('en-IN', { day: 'numeric', month: 'long', year: 'numeric' })}`, 100, 320)

  const done = plan.steps.filter((s) => ['done', 'ready', 'sending'].includes(s.status)).length
  const cx = W - 200
  const cy = 200
  ctx.lineWidth = 22
  ctx.strokeStyle = '#ffffff'
  ctx.beginPath(); ctx.arc(cx, cy, 90, 0, Math.PI * 2); ctx.stroke()
  ctx.strokeStyle = '#52734D'
  ctx.lineCap = 'round'
  ctx.beginPath(); ctx.arc(cx, cy, 90, -Math.PI / 2, -Math.PI / 2 + (Math.PI * 2 * done) / Math.max(1, plan.steps.length)); ctx.stroke()
  ctx.fillStyle = '#365333'
  ctx.textAlign = 'center'
  ctx.font = `700 52px ${FONT}`
  ctx.fillText(`${done}/${plan.steps.length}`, cx, cy + 18)
  ctx.textAlign = 'left'

  let y = 420
  ctx.fillStyle = '#52734D'
  ctx.font = `600 24px ${FONT}`
  ctx.fillText(t.planPdfDone.toUpperCase(), 70, y)
  y += 30
  const rows = plan.steps.filter((s) => s.kind !== 'message')
  for (const [i, step] of rows.entries()) {
    const [bg, ink] = TONE[step.kind]
    ctx.font = `400 25px ${FONT}`
    const lines = wrap(ctx, step.outcome, 760).slice(0, 2)
    const h = 96 + lines.length * 34
    round(ctx, 70, y, W - 140, h, 26, '#ffffff')
    if (i < rows.length - 1) {
      ctx.fillStyle = '#d7dfd0'
      ctx.fillRect(132, y + h, 4, 22)
    }
    round(ctx, 98, y + 28, 72, 72, 36, bg)
    ctx.fillStyle = ink
    ctx.textAlign = 'center'
    ctx.font = `700 34px ${FONT}`
    ctx.fillText(GLYPH[step.kind], 134, y + 76)
    ctx.textAlign = 'left'
    ctx.fillStyle = '#1f2a1d'
    ctx.font = `600 30px ${FONT}`
    ctx.fillText(step.title, 200, y + 58)
    ctx.fillStyle = '#5d6a58'
    ctx.font = `400 25px ${FONT}`
    lines.forEach((line, j) => ctx.fillText(line, 200, y + 98 + j * 34))
    const label = step.status === 'sending' ? t.planStatusDone : statusLabel(step, t)
    ctx.font = `600 22px ${FONT}`
    const lw = ctx.measureText(label).width + 36
    round(ctx, W - 100 - lw, y + 30, lw, 42, 21, bg)
    ctx.fillStyle = ink
    ctx.fillText(label, W - 82 - lw, y + 59)
    y += h + 22
  }

  const message = plan.steps.find((s) => s.kind === 'message')
  if (message?.draft && y < H - 560) {
    y += 10
    ctx.fillStyle = '#52734D'
    ctx.font = `600 24px ${FONT}`
    ctx.fillText(t.planPdfMessage.toUpperCase(), 70, y)
    ctx.font = `italic 400 27px ${FONT}`
    const lines = wrap(ctx, `“${message.draft}”`, W - 260).slice(0, 3)
    const h = 60 + lines.length * 40
    round(ctx, 70, y + 24, W - 140, h, 28, '#e3eef6')
    ctx.fillStyle = '#2f5875'
    ctx.fillRect(70, y + 24, 8, h)
    ctx.fillStyle = '#1f2a1d'
    lines.forEach((line, j) => ctx.fillText(line, 110, y + 78 + j * 40))
  }

  drawWeek(ctx, plan, t)
  ctx.fillStyle = '#7d8a78'
  ctx.font = `400 22px ${FONT}`
  ctx.textAlign = 'center'
  ctx.fillText(t.planPdfFooter, W / 2, H - 60)
  ctx.textAlign = 'left'
  return canvas
}

function drawWeek(ctx: CanvasRenderingContext2D, plan: CarePlan, t: Strings) {
  const times = plan.steps.filter((s) => s.kind === 'reminder').flatMap((s) => s.times ?? [])
  const slot = plan.steps.find((s) => s.kind === 'visit')?.slot
  const top = H - 330
  ctx.fillStyle = '#52734D'
  ctx.font = `600 24px ${FONT}`
  ctx.fillText(t.planPdfWeek.toUpperCase(), 70, top)
  const start = new Date(plan.created_at)
  const gap = 12
  const w = (W - 140 - gap * 6) / 7
  for (let i = 0; i < 7; i++) {
    const day = new Date(start.getTime() + i * 86400000)
    const visit = Boolean(slot?.startsWith(day.toLocaleDateString('en-CA')))
    const x = 70 + i * (w + gap)
    round(ctx, x, top + 24, w, 190, 22, visit ? '#52734D' : '#ffffff')
    ctx.textAlign = 'center'
    ctx.fillStyle = visit ? '#E9EFDF' : '#7d8a78'
    ctx.font = `600 20px ${FONT}`
    ctx.fillText(day.toLocaleDateString('en-IN', { weekday: 'short' }).toUpperCase(), x + w / 2, top + 60)
    ctx.fillStyle = visit ? '#ffffff' : '#1f2a1d'
    ctx.font = `700 40px ${FONT}`
    ctx.fillText(String(day.getDate()), x + w / 2, top + 106)
    let py = top + 128
    if (visit) {
      ctx.font = `600 18px ${FONT}`
      ctx.fillText(t.planPdfVisit, x + w / 2, py + 18)
      py += 30
    }
    for (const time of times.slice(0, visit ? 1 : 2)) {
      round(ctx, x + 14, py, w - 28, 30, 15, visit ? '#E9EFDF' : '#eee6f8')
      ctx.fillStyle = '#5b3f8c'
      ctx.font = `600 17px ${FONT}`
      ctx.fillText(time, x + w / 2, py + 21)
      py += 36
    }
    ctx.textAlign = 'left'
  }
}

export async function buildPlanPdf(plan: CarePlan, t: Strings, name: string) {
  const { jsPDF } = await import('jspdf')
  const canvas = await drawPlan(plan, t, name)
  const pdf = new jsPDF({ compress: true, format: 'a4' })
  pdf.setProperties({ title: `${t.planPdfTitle}: ${plan.goal}`, creator: 'Sakhi' })
  pdf.addImage(canvas.toDataURL('image/jpeg', 0.86), 'JPEG', 0, 0, 210, 297)
  return pdf
}
