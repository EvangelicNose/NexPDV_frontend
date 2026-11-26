import { RefreshCw } from 'lucide-react'

/** Refetch button whose icon spins while data is loading. Shows `label` next to the icon when given. */
export function RefreshButton({
  onClick,
  fetching,
  label,
  className,
  iconSize = label ? 15 : 17,
  disabled,
}: {
  onClick: () => void
  fetching?: boolean
  label?: string
  className?: string
  iconSize?: number
  disabled?: boolean
}) {
  return (
    <button type="button" className={className} onClick={onClick} disabled={disabled} aria-label={label ? undefined : 'Atualizar'}>
      <RefreshCw size={iconSize} className={fetching ? 'spin' : ''} />
      {label && ` ${label}`}
    </button>
  )
}
