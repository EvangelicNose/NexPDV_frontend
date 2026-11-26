import type { LucideIcon } from 'lucide-react'
import type { ReactNode } from 'react'

/**
 * Icon + label + value tile used in the cash and stock summaries.
 * `iconClassName` carries the module and tone, e.g. "cash-metric-icon green".
 */
export function MetricTile({ icon: Icon, iconClassName, label, value }: { icon: LucideIcon; iconClassName: string; label: ReactNode; value: ReactNode }) {
  return (
    <article>
      <span className={iconClassName}>
        <Icon size={19} />
      </span>
      <div>
        <small>{label}</small>
        <strong>{value}</strong>
      </div>
    </article>
  )
}
