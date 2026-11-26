import { CircleHelp, LogOut, X, type LucideIcon } from 'lucide-react'
import type { ReactNode } from 'react'
import { NavLink } from 'react-router-dom'
import { API_URL } from '../../lib/api'
import { Logo } from '../brand/Logo'

export type NavItem = { to: string; label: string; icon: LucideIcon; end?: boolean }

/**
 * Collapsible side navigation shared by the store app and the platform console, plus the
 * backdrop that closes it on mobile. `className` is "sidebar" or "admin-sidebar"; `children`
 * render between the logo and the links (e.g. the console badge).
 */
export function Sidebar({
  className,
  items,
  collapsed,
  mobileOpen,
  onClose,
  onLogout,
  helpLabel,
  closeButtonClassName = 'icon-button mobile-close',
  children,
}: {
  className: string
  items: NavItem[]
  collapsed: boolean
  mobileOpen: boolean
  onClose: () => void
  onLogout: () => void
  helpLabel: string
  closeButtonClassName?: string
  children?: ReactNode
}) {
  return (
    <>
      <aside className={`${className} ${mobileOpen ? 'is-open' : ''}`}>
        <div className="sidebar-head">
          <Logo compact={collapsed} />
          <button className={closeButtonClassName} onClick={onClose} aria-label="Fechar menu">
            <X size={20} />
          </button>
        </div>
        {children}
        <nav className="navigation" aria-label="Navegação principal">
          {items.map(({ to, label, icon: Icon, end }) => (
            <NavLink key={to} to={to} end={end} onClick={onClose} title={collapsed ? label : undefined}>
              <Icon size={19} />
              <span>{label}</span>
            </NavLink>
          ))}
        </nav>
        <div className="sidebar-bottom">
          <a href={`${API_URL}/docs`} target="_blank" rel="noreferrer">
            <CircleHelp size={19} />
            <span>{helpLabel}</span>
          </a>
          <button onClick={onLogout}>
            <LogOut size={19} />
            <span>Sair da conta</span>
          </button>
        </div>
      </aside>
      {mobileOpen && <button className="sidebar-backdrop" onClick={onClose} aria-label="Fechar menu" />}
    </>
  )
}
