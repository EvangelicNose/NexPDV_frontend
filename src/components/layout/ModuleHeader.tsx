import type { LucideIcon } from 'lucide-react'
import type { ReactNode } from 'react'
import { NavLink } from 'react-router-dom'

/**
 * Module title row (eyebrow, h1, description) with optional actions on the right.
 * `className` is the module's heading class ("cash-heading", "catalog-heading"...).
 */
export function ModuleHeader({ className, eyebrow, title, description, actions }: { className: string; eyebrow: ReactNode; title: ReactNode; description?: ReactNode; actions?: ReactNode }) {
  return (
    <div className={className}>
      <div>
        <span className="eyebrow">{eyebrow}</span>
        <h1>{title}</h1>
        {description && <p>{description}</p>}
      </div>
      {actions}
    </div>
  )
}

export type ModuleTab = { to: string; label: string; icon: LucideIcon; end?: boolean }

/** Section tabs under a module header. */
export function ModuleTabs({ tabs, label }: { tabs: ModuleTab[]; label?: string }) {
  return (
    <nav className="orders-tabs" aria-label={label}>
      {tabs.map(({ to, label: text, icon: Icon, end }) => (
        <NavLink key={to} to={to} end={end}>
          <Icon size={16} /> {text}
        </NavLink>
      ))}
    </nav>
  )
}
