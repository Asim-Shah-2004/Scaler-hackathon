import { Stethoscope } from 'lucide-react'
import { PageHead, TopBar } from '../components/TopBar'
import { MiniVoice } from '../components/MiniVoice'
import { ProviderSearch } from '../components/ProviderSearch'
import { useApp } from '../state'

export function Clinics({ onFindDoctor, request }: { onFindDoctor: () => void; request: { city?: string; providerIndex?: number; whatsappDraft?: string } | null }) {
  const { t } = useApp()
  return <div className="page clinic-page">
    <TopBar />
    <PageHead title={t.clinicsTitle} />
    <MiniVoice inline />
    <ProviderSearch directory="clinic" request={request} />
    <button type="button" className="btn soft" onClick={onFindDoctor}><Stethoscope size={18} />{t.firstTaskDoctor}</button>
  </div>
}
