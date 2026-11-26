import { Database, QrCode } from 'lucide-react'
import { ModuleHeader, ModuleTabs } from '../../components/layout/ModuleHeader'

const tabs = [
  { to: '/configuracoes/dados-locais', label: 'Dados locais', icon: Database },
  { to: '/configuracoes/pix', label: 'Pix', icon: QrCode },
]

/** Header and tabs shared by the settings pages. */
export function SettingsHeader() {
  return (
    <>
      <ModuleHeader className="catalog-heading" eyebrow="Preferências e operação" title="Configurações" description="Gerencie as configurações do seu estabelecimento." />
      <ModuleTabs tabs={tabs} label="Áreas de configurações" />
    </>
  )
}
