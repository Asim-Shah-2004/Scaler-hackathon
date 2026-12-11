import { Baby, HeartPulse, IndianRupee, MessageCircle, Salad, ShieldCheck, Mic, Stethoscope } from 'lucide-react'
import { useEffect, useState, type ComponentType } from 'react'
import { PageHead, TopBar } from '../components/TopBar'
import { api } from '../lib/api'
import { fmt } from '../lib/i18n'
import type { Benefits as Found, Scheme } from '../lib/types'
import { useApp } from '../state'
import '../styles/benefits.css'

const STAGES: { key: string; icon: ComponentType<{ size?: number }>; categories: string[] }[] = [
  { key: 'benefitsStagePregnancy', icon: HeartPulse, categories: ['pregnancy'] },
  { key: 'benefitsStageBirth', icon: Stethoscope, categories: ['childbirth', 'newborn'] },
  { key: 'benefitsStageFood', icon: Salad, categories: ['nutrition'] },
  { key: 'benefitsStageDaughter', icon: Baby, categories: ['girl_child'] },
  { key: 'benefitsStageEveryday', icon: ShieldCheck, categories: ['health_cover', 'menstrual', 'general_women'] },
]

export function Benefits() {
  const { t, language, open } = useApp()
  const [found, setFound] = useState<Found>()
  const [fail, setFail] = useState(false)
  const [picked, setPicked] = useState<Scheme>()
  const [sent, setSent] = useState<string>()
  useEffect(() => { api.benefits().then(setFound).catch(() => setFail(true)) }, [])
  const money = new Intl.NumberFormat(language, { style: 'currency', currency: 'INR', maximumFractionDigits: 0 })
  const text = t as unknown as Record<string, string>
  async function send() {
    setSent(t.statusThinking)
    try { await api.sendToWhatsapp('benefits'); setSent(t.sentToWhatsapp) }
    catch { setSent(t.whatsappSendFailed) }
  }
  const all = found ? [...found.eligible, ...found.possible] : []
  return <div className="page benefits">
    <TopBar />
    <PageHead eyebrow={found?.state ?? undefined} title={t.benefitsTitle} />
    {fail && <p role="alert">{t.networkProblem}</p>}
    {found && <>
      <section className="benefits-hero">
        <span className="benefits-coin"><IndianRupee size={26} /></span>
        <div>
          <small>{t.benefitsYouMayGet}</small>
          <strong>{found.total_inr ? money.format(found.total_inr) : found.eligible.length === 1 ? t.benefitsOne : fmt(t.benefitsCount, { count: String(found.eligible.length) })}</strong>
          <p>{fmt(t.benefitsSummary, { sure: String(found.eligible.length), maybe: String(found.possible.length) })}</p>
        </div>
      </section>
      {found.ask.length > 0 && <button type="button" className="benefits-ask" onClick={() => open({ kind: 'voice', seed: t.benefitsCheckSeed })}>
        <Mic size={18} /><span>{fmt(t.benefitsAskMore, { count: String(found.possible.length) })}</span>
      </button>}
      <ol className="benefits-path">
        {STAGES.map(stage => {
          const items = all.filter(item => stage.categories.includes(item.category))
          if (!items.length) return null
          const Icon = stage.icon
          return <li key={stage.key}>
            <span className="benefits-node"><Icon size={18} /></span>
            <h2>{text[stage.key]}</h2>
            <div className="benefits-stones">
              {items.map(item => <button type="button" key={item.id} className={`benefits-stone ${item.needs.length ? 'maybe' : ''}`} aria-expanded={picked?.id === item.id} onClick={() => setPicked(picked?.id === item.id ? undefined : item)}>
                <b translate="no">{item.short || item.name}</b>
                {(item.amount_inr || item.needs.length > 0) && <span>{item.amount_inr ? money.format(item.amount_inr) : t.benefitsMaybe}</span>}
              </button>)}
            </div>
            {picked && items.some(item => item.id === picked.id) && <article className="benefits-detail">
              <h3>{picked.name}</h3>
              <p>{picked.benefit}</p>
              {picked.conditions && <p className="muted">{picked.conditions}</p>}
              <p><strong>{t.benefitsHow}</strong> {picked.how_to_apply}</p>
              {picked.documents.length > 0 && <p><strong>{t.benefitsDocuments}</strong> {picked.documents.join(', ')}</p>}
              <div className="benefits-links">
                {picked.helpline && <a className="link" href={`tel:${picked.helpline.replace(/[^\d+]/g, '')}`}>{picked.helpline}</a>}
                <a className="link" href={picked.source_url} target="_blank" rel="noreferrer">{t.benefitsSource}</a>
              </div>
            </article>}
          </li>
        })}
      </ol>
      {all.length > 0 && <button type="button" className="btn" onClick={() => void send()}><MessageCircle size={18} />{t.sendToWhatsapp}</button>}
      {sent && <p role="status" className="muted">{sent}</p>}
      <p className="benefits-note">{t.benefitsDisclaimer}</p>
    </>}
  </div>
}
