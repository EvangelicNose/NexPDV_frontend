import { LayoutGrid, List, Plus } from 'lucide-react'
import { NavLink, Outlet } from 'react-router-dom'
import { ModuleHeader, ModuleTabs } from '../../components/layout/ModuleHeader'

const tabs = [
  { to: '/pedidos', label: 'Todos os pedidos', icon: List, end: true },
  { to: '/pedidos/quadro', label: 'Quadro operacional', icon: LayoutGrid },
]

export function OrdersLayout() {
  return (
    <div className="orders-module page-enter">
      <ModuleHeader
        className="orders-heading"
        eyebrow="Operação"
        title="Pedidos"
        description="Acompanhe todos os canais em um único fluxo."
        actions={<NavLink className="new-order-button" to="/pedidos/novo"><Plus size={18} /> Novo pedido</NavLink>}
      />
      <ModuleTabs tabs={tabs} />
      <Outlet />
    </div>
  )
}
