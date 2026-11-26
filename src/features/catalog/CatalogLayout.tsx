import { Grid2X2, PackageSearch, Plus, SlidersHorizontal, Upload } from 'lucide-react'
import { NavLink, Outlet } from 'react-router-dom'
import { ModuleHeader, ModuleTabs } from '../../components/layout/ModuleHeader'
import { useAuth } from '../auth/auth-context'

const tabs = [
  { to: '/catalogo', label: 'Produtos', icon: PackageSearch, end: true },
  { to: '/catalogo/categorias', label: 'Categorias', icon: Grid2X2 },
  { to: '/catalogo/adicionais', label: 'Adicionais', icon: SlidersHorizontal },
]

export function CatalogLayout() {
  const { session } = useAuth()
  return (
    <div className="catalog-module page-enter">
      <ModuleHeader
        className="catalog-heading"
        eyebrow="Cardápio e vendas"
        title="Catálogo"
        description="Organize produtos, categorias, preços e adicionais."
        actions={
          <div className="catalog-heading-actions">
            {session?.permissions?.includes('product.create') && (
              <NavLink className="new-order-button" to="/catalogo/importar"><Upload size={18} /> Importar CSV</NavLink>
            )}
            <NavLink className="new-order-button" to="/catalogo/novo"><Plus size={18} /> Novo produto</NavLink>
          </div>
        }
      />
      <ModuleTabs tabs={tabs} />
      <Outlet />
    </div>
  )
}
