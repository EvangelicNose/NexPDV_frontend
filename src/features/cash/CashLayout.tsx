import { History, Landmark, MonitorCog, Plus } from 'lucide-react'
import { NavLink, Outlet } from 'react-router-dom'
import { ModuleHeader, ModuleTabs } from '../../components/layout/ModuleHeader'

const tabs = [
  { to: '/caixa', label: 'Caixa atual', icon: Landmark, end: true },
  { to: '/caixa/historico', label: 'Histórico', icon: History },
  { to: '/caixa/terminais', label: 'Terminais', icon: MonitorCog },
]

export function CashLayout() {
  return (
    <div className="cash-module page-enter">
      <ModuleHeader
        className="cash-heading"
        eyebrow="Financeiro operacional"
        title="Caixa"
        description="Aberturas, movimentações e conferências da unidade."
        actions={<NavLink className="new-order-button" to="/caixa/abrir"><Plus size={18} /> Abrir caixa</NavLink>}
      />
      <ModuleTabs tabs={tabs} />
      <Outlet />
    </div>
  )
}
