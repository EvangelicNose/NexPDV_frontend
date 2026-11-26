import { Building2, Gauge, Menu, PanelLeftClose, PanelLeftOpen, ShieldCheck } from 'lucide-react'
import { useState } from 'react'
import { Outlet } from 'react-router-dom'
import { useAuth } from '../../features/auth/auth-context'
import { Sidebar } from './Sidebar'
import { initials } from '../../lib/initials'

const navigation = [
  { to: '/admin', label: 'Visão geral', icon: Gauge, end: true },
  { to: '/admin/empresas', label: 'Empresas', icon: Building2 },
]

export function AdminLayout() {
  const { session, logout } = useAuth()
  const [collapsed, setCollapsed] = useState(false)
  const [mobileOpen, setMobileOpen] = useState(false)
  return <div className={`admin-shell ${collapsed ? 'is-collapsed' : ''}`}>
    <Sidebar className="admin-sidebar" items={navigation} collapsed={collapsed} mobileOpen={mobileOpen} onClose={() => setMobileOpen(false)} onLogout={() => void logout()} helpLabel="Documentação da API"><div className="admin-badge"><ShieldCheck size={15}/><span>Console da plataforma</span></div></Sidebar>
    <div className="admin-column"><header className="admin-topbar"><div><button className="icon-button desktop-menu" onClick={() => setCollapsed(value => !value)}>{collapsed ? <PanelLeftOpen size={20}/> : <PanelLeftClose size={20}/>}</button><button className="icon-button mobile-menu" onClick={() => setMobileOpen(true)}><Menu size={21}/></button><span className="admin-context"><ShieldCheck size={16}/><span><small>Ambiente</small>Administração global</span></span></div><div className="admin-user"><span><strong>{session?.user.name}</strong><small>Administrador da plataforma</small></span><i>{initials(session?.user.name)}</i></div></header><main className="admin-content"><Outlet/></main></div>
  </div>
}
