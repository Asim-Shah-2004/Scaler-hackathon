import { Download, FileText, X } from 'lucide-react'
import { useState } from 'react'
import { downloadBrief } from '../lib/briefPdf'
import type { DocumentSection } from '../lib/types'
import { useVoiceSession } from '../lib/voiceSession'
import { useApp } from '../state'

export function ConversationDocument() {
  const { documentDraft, setDocumentDraft } = useVoiceSession()
  const { t, toast } = useApp()
  const [exporting, setExporting] = useState(false)
  if (!documentDraft) return null

  const updateSection = (index: number, patch: Partial<DocumentSection>) => {
    setDocumentDraft({
      ...documentDraft,
      sections: documentDraft.sections.map((section, position) => position === index ? { ...section, ...patch } : section),
    })
  }

  const exportPdf = async () => {
    setExporting(true)
    try {
      const date = new Intl.DateTimeFormat(undefined, { dateStyle: 'medium' }).format(new Date())
      const sections = documentDraft.sections.map((section, index) => ({
        id: String(index),
        heading: section.heading,
        lines: section.text ? [section.text] : [],
        table: section.columns.length ? { columns: section.columns, rows: section.rows } : undefined,
      }))
      await downloadBrief(documentDraft.title.trim(), date, t.generatedDocument, sections, 'sakhi-document.pdf')
    } catch {
      toast(t.documentExportFailed)
    } finally {
      setExporting(false)
    }
  }

  return <section className="conversation-document" aria-label={t.generatedDocument}>
    <header>
      <FileText size={19} />
      <strong>{t.generatedDocument}</strong>
      <button type="button" className="icon-btn" aria-label={t.cancelVisit} onClick={() => setDocumentDraft()}><X size={18} /></button>
    </header>
    <input className="document-editor-title" aria-label={t.name} maxLength={100} value={documentDraft.title}
      onChange={event => setDocumentDraft({ ...documentDraft, title: event.target.value })} />
    {documentDraft.sections.map((section, index) => <div className="document-editor-section" key={index}>
      <input aria-label={`${t.name} ${index + 1}`} value={section.heading} maxLength={100}
        onChange={event => updateSection(index, { heading: event.target.value })} />
      <textarea aria-label={`${t.careReviewText} ${index + 1}`} rows={3} maxLength={1200} value={section.text}
        onChange={event => updateSection(index, { text: event.target.value })} />
      {!!section.columns.length && <table aria-label={t.documentTable}>
        <thead><tr>{section.columns.map((heading, column) => <th key={column} scope="col">
          <input aria-label={`${t.documentTable} ${column + 1}`} maxLength={70} value={heading}
            onChange={event => updateSection(index, { columns: section.columns.map((cell, c) => c === column ? event.target.value : cell) })} />
        </th>)}</tr></thead>
        <tbody>{section.rows.map((row, rowIndex) => <tr key={rowIndex}>{section.columns.map((_, column) => <td key={column}>
          <input aria-label={`${section.columns[column]} ${rowIndex + 1}`} maxLength={160} value={row[column] ?? ''}
            onChange={event => updateSection(index, { rows: section.rows.map((cells, r) => r === rowIndex
              ? section.columns.map((_, c) => c === column ? event.target.value : cells[c] ?? '') : cells) })} />
        </td>)}</tr>)}</tbody>
      </table>}
    </div>)}
    <button type="button" className="btn" disabled={exporting || !documentDraft.title.trim()}
      onClick={() => void exportPdf()}><Download size={17} />{t.briefDownload}</button>
  </section>
}
