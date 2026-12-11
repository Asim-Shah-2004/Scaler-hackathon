import { Capacitor, registerPlugin } from '@capacitor/core'
import type { BriefSection } from './patientBrief'

const NativePdf = registerPlugin<{ save(value: { base64: string; filename?: string }): Promise<void> }>('PatientPdf')

export async function buildBrief(title: string, stamp: string, footer: string, sections: BriefSection[], clinical?: { summary: string; quote: string }) {
  const { jsPDF } = await import('jspdf')
  await document.fonts.ready
  const pdf = new jsPDF({ compress: true, format: 'a4' })
  pdf.setProperties({ title, subject: footer, creator: 'Sakhi' })
  const canvas = document.createElement('canvas')
  canvas.width = 1190
  canvas.height = 1684
  const ctx = canvas.getContext('2d')
  if (!ctx) throw new Error('PDF rendering unavailable')
  const font = 'Poppins, system-ui, sans-serif'
  const width = clinical ? 1000 : 1050
  const left = clinical ? 116 : 70
  const lineX = left + (clinical ? 0 : 24)
  let y = 0
  let pages = 0

  function openPage() {
    ctx!.fillStyle = '#f9f7f2'
    ctx!.fillRect(0, 0, canvas.width, canvas.height)
    ctx!.strokeStyle = '#c6d6c9'
    ctx!.lineWidth = 2
    ctx!.strokeRect(34, 34, 1122, 1616)
    if (clinical) {
      ctx!.fillStyle = '#fff'
      ctx!.fillRect(49, 61, 1092, 1520)
      ctx!.strokeStyle = '#e9eee7'
      for (let line = 126; line < 1580; line += 56) {
        ctx!.beginPath()
        ctx!.moveTo(51, line)
        ctx!.lineTo(1140, line)
        ctx!.stroke()
      }
      ctx!.fillStyle = '#bf5a4c'
      ctx!.fillRect(49, 61, 2, 1520)
      ctx!.fillRect(54, 61, 2, 1520)
      ctx!.fillStyle = '#365333'
      ctx!.font = '600 35px ' + font
      ctx!.fillText('Clinical summary', left, 133)
      ctx!.textAlign = 'right'
      ctx!.font = '27px ' + font
      ctx!.fillStyle = '#566657'
      ctx!.fillText(stamp, left + width, 133)
      ctx!.textAlign = 'left'
      y = 213
      return
    }
    ctx!.fillStyle = '#16483c'
    ctx!.fillRect(0, 0, canvas.width, 226)
    ctx!.fillStyle = '#d2edd9'
    ctx!.font = '600 25px ' + font
    ctx!.fillText('SAKHI  /  ' + stamp, 70, 73, width)
    ctx!.fillStyle = '#ffffff'
    ctx!.font = '600 52px ' + font
    ctx!.fillText(title, 70, 157, width)
    y = 292
  }
  function finishPage() {
    ctx!.strokeStyle = '#d4ded5'
    ctx!.beginPath()
    ctx!.moveTo(70, 1572)
    ctx!.lineTo(1120, 1572)
    ctx!.stroke()
    ctx!.font = '22px ' + font
    ctx!.fillStyle = '#416458'
    ctx!.fillText(footer, 70, 1620, 970)
    ctx!.fillText(String(++pages), 1095, 1620, 25)
    if (pages > 1) pdf.addPage()
    pdf.addImage(canvas.toDataURL('image/jpeg', .87), 'JPEG', 0, 0, 210, 297)
  }
  function wraps(raw: string, max = width - 30) {
    const output: string[] = []
    for (const paragraph of raw.split(/\r?\n/)) {
      let line = ''
      for (const word of paragraph.split(/\s+/)) {
        const next = line ? line + ' ' + word : word
        if (line && ctx!.measureText(next).width > max) {
          output.push(line)
          line = word
        } else line = next
        while (ctx!.measureText(line).width > max) {
          const chars = Array.from(line)
          let breakAt = Math.floor(chars.length * .8)
          while (breakAt > 1 && ctx!.measureText(chars.slice(0, breakAt).join('')).width > max) breakAt--
          output.push(chars.slice(0, breakAt).join(''))
          line = chars.slice(breakAt).join('')
        }
      }
      output.push(line)
    }
    return output
  }
  function sectionHeading(heading: string) {
    if (clinical) {
      ctx!.fillStyle = '#52734d'
      ctx!.font = '700 27px ' + font
      ctx!.fillText(heading.toLocaleUpperCase(), left, y, width)
      y += 49
      return
    }
    ctx!.fillStyle = '#e0eee1'
    ctx!.fillRect(70, y - 36, width, 68)
    ctx!.fillStyle = '#183e34'
    ctx!.font = '600 30px ' + font
    ctx!.fillText(heading, 94, y + 7, width - 48)
    y += 83
  }
  function drawTable(table: NonNullable<BriefSection['table']>, heading: string) {
    if (!table.columns.length) return
    const cellWidth = width / table.columns.length
    const layout = (cells: string[], header: boolean) => {
      ctx!.font = (header ? '600 24px ' : '24px ') + font
      return table.columns.map((_, index) => wraps(cells[index] ?? '', cellWidth - 25))
    }
    const rowHeight = (lines: string[][]) => Math.max(...lines.map(cell => cell.length)) * 33 + 24
    const row = (lines: string[][], header: boolean, alternate = false) => {
      const height = rowHeight(lines)
      ctx!.font = (header ? '600 24px ' : '24px ') + font
      lines.forEach((cell, index) => {
        const left = 70 + index * cellWidth
        ctx!.fillStyle = header ? '#d5e9db' : alternate ? '#eff3eb' : '#ffffff'
        ctx!.fillRect(left, y, cellWidth, height)
        ctx!.strokeStyle = '#c6d6c9'
        ctx!.strokeRect(left, y, cellWidth, height)
        ctx!.fillStyle = '#183e34'
        cell.forEach((line, offset) => ctx!.fillText(line, left + 12, y + 32 + offset * 33, cellWidth - 24))
      })
      y += height
    }
    const headings = layout(table.columns, true)
    if (y + rowHeight(headings) + 64 > 1535) { finishPage(); openPage(); sectionHeading(heading) }
    row(headings, true)
    table.rows.forEach((cells, index) => {
      const lines = layout(cells, false)
      if (y + rowHeight(lines) > 1535) { finishPage(); openPage(); sectionHeading(heading); row(headings, true) }
      row(lines, false, index % 2 === 1)
    })
  }
  openPage()
  if (clinical?.summary) {
    ctx.font = '600 40px ' + font
    ctx.fillStyle = '#222a22'
    for (const line of wraps(clinical.summary)) {
      ctx.fillText(line, left, y)
      y += 53
    }
    y += 17
  }
  for (const section of sections) {
    if (y > 1390) { finishPage(); openPage() }
    sectionHeading(section.heading)
    if (section.image) {
      const height = clinical ? 510 : Math.min(520, section.image.height * 420 / section.image.width)
      const drawn = section.image.width * height / section.image.height
      if (y + height > 1510) { finishPage(); openPage(); sectionHeading(section.heading) }
      ctx.drawImage(section.image, left + (width - drawn) / 2, y - 26, drawn, height)
      y += height + 10
    }
    for (const item of section.lines) {
      ctx.font = '29px ' + font
      let firstLine = true
      for (const line of wraps(item, width - (clinical ? 42 : 30))) {
        if (y > 1510) {
          finishPage()
          openPage()
          sectionHeading(section.heading)
          ctx.font = '29px ' + font
        }
        ctx.fillStyle = '#23332e'
        if (clinical && firstLine) ctx.fillText('•', lineX, y)
        ctx.fillText(line, lineX + (clinical ? 36 : 0), y, width - (clinical ? 42 : 30))
        firstLine = false
        y += 43
      }
      y += 16
    }
    if (section.table) drawTable(section.table, section.heading)
    y += section.table ? 54 : 27
  }
  if (clinical?.quote) {
    ctx.font = 'italic 29px ' + font
    const lines = wraps('“' + clinical.quote + '”', width - 40)
    if (y + lines.length * 42 > 1510) { finishPage(); openPage(); ctx.font = 'italic 29px ' + font }
    ctx.fillStyle = '#a9c29e'
    ctx.fillRect(left, y - 28, 5, lines.length * 42)
    ctx.fillStyle = '#566657'
    for (const line of lines) { ctx.fillText(line, left + 24, y); y += 42 }
  }
  finishPage()
  return pdf
}

export async function saveBrief(pdf: Awaited<ReturnType<typeof buildBrief>>, filename = 'sakhi-patient-brief.pdf') {
  if (Capacitor.isPluginAvailable('PatientPdf')) {
    await NativePdf.save({ base64: pdf.output('datauristring').split(',')[1], filename })
  } else {
    pdf.save(filename)
  }
}

export async function downloadBrief(title: string, stamp: string, footer: string, sections: BriefSection[], filename?: string) {
  await saveBrief(await buildBrief(title, stamp, footer, sections), filename)
}
