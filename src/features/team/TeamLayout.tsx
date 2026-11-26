import { Building2, ShieldCheck, Users } from 'lucide-react'
import { Outlet } from 'react-router-dom'
import { ModuleHeader, ModuleTabs } from '../../components/layout/ModuleHeader'

const tabs = [
  { to: '/equipe', label: 'Membros', icon: Users, end: true },
  { to: '/equipe/papeis', label: 'Papéis e permissões', icon: ShieldCheck },
  { to: '/equipe/unidades', label: 'Unidades', icon: Building2 },
]

export function TeamLayout() {
  return (
    <div className="team-module page-enter">
      <ModuleHeader className="team-heading" eyebrow="Pessoas e acessos" title="Equipe" description="Gerencie membros, funções e unidades de trabalho." />
      <ModuleTabs tabs={tabs} label="Seções da equipe" />
      <Outlet />
    </div>
  )
}
