import { RefreshCw, type LucideIcon } from 'lucide-react'
import type { ReactNode } from 'react'

/** Centered spinner for a list or page that is loading. */
export function LoadingState({ label, iconSize, className = 'orders-empty' }: { label?: string; iconSize?: number; className?: string }) {
  return (
    <div className={className} role="status">
      <RefreshCw className="spin" size={iconSize} aria-label={label ? undefined : 'Carregando'} />
      {label && <span>{label}</span>}
    </div>
  )
}

/** Centered icon + message for empty lists and load failures. `children` holds actions (links, retry). */
export function EmptyState({
  icon: Icon,
  iconSize = 31,
  title,
  description,
  children,
  className = 'orders-empty',
  role,
}: {
  icon?: LucideIcon
  iconSize?: number
  title?: ReactNode
  description?: ReactNode
  children?: ReactNode
  className?: string
  role?: 'alert' | 'status'
}) {
  return (
    <div className={className} role={role}>
      {Icon && <Icon size={iconSize} />}
      {title && <strong>{title}</strong>}
      {description && <span>{description}</span>}
      {children}
    </div>
  )
}
