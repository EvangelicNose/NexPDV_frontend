import { ArrowLeftRight, ClipboardPen, History, PackageOpen, PackagePlus } from 'lucide-react'
import { NavLink, Outlet } from 'react-router-dom'
import { ModuleHeader, ModuleTabs } from '../../components/layout/ModuleHeader'

const tabs = [
  { to: '/estoque', label: 'Posição atual', icon: PackageOpen, end: true },
  { to: '/estoque/movimentacoes', label: 'Movimentações', icon: History },
  { to: '/estoque/transferencia', label: 'Transferir', icon: ArrowLeftRight },
]

export function StockLayout() {
  return (
    <div className="stock-module page-enter">
      <ModuleHeader
        className="stock-heading"
        eyebrow="Controle operacional"
        title="Estoque"
        description="Acompanhe saldos, entradas, saídas e necessidades de reposição."
        actions={
          <div className="stock-heading-actions">
            <NavLink className="stock-secondary-action" to="/estoque/ajuste"><ClipboardPen size={17} /> Ajustar</NavLink>
            <NavLink className="new-order-button" to="/estoque/entrada"><PackagePlus size={18} /> Nova entrada</NavLink>
          </div>
        }
      />
      <ModuleTabs tabs={tabs} />
      <Outlet />
    </div>
  )
}
