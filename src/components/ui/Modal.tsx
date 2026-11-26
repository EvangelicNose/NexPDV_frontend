import { X, type LucideIcon } from 'lucide-react'
import { useId, type ReactNode } from 'react'

/** Modal title bar: icon, title, subtitle and a close button. */
export function ModalHeader({
  icon: Icon,
  iconSize = 20,
  title,
  titleId,
  description,
  onClose,
  closeDisabled,
}: {
  icon: LucideIcon
  iconSize?: number
  title: ReactNode
  titleId: string
  description?: ReactNode
  onClose: () => void
  closeDisabled?: boolean
}) {
  return (
    <header>
      <span>
        <Icon size={iconSize} />
      </span>
      <div>
        <h2 id={titleId}>{title}</h2>
        {description && <p>{description}</p>}
      </div>
      <button type="button" onClick={onClose} disabled={closeDisabled} aria-label="Fechar">
        <X size={19} />
      </button>
    </header>
  )
}

/**
 * Overlay dialog. Clicking the backdrop or pressing Escape calls `onClose`; the caller decides
 * whether closing is allowed (e.g. ignore it while saving). `backdropClassName` and `className`
 * are the module's classes ("cash-modal-backdrop" / "cash-modal ...").
 */
export function Modal({
  backdropClassName,
  className,
  icon,
  iconSize,
  title,
  description,
  onClose,
  closeDisabled,
  children,
}: {
  backdropClassName: string
  className: string
  icon: LucideIcon
  iconSize?: number
  title: ReactNode
  description?: ReactNode
  onClose: () => void
  closeDisabled?: boolean
  children: ReactNode
}) {
  const titleId = useId()
  return (
    <div className={backdropClassName} role="presentation" onMouseDown={onClose}>
      <div
        className={className}
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        onMouseDown={(event) => event.stopPropagation()}
        onKeyDown={(event) => {
          if (event.key === 'Escape') onClose()
        }}
      >
        <ModalHeader icon={icon} iconSize={iconSize} title={title} titleId={titleId} description={description} onClose={onClose} closeDisabled={closeDisabled} />
        {children}
      </div>
    </div>
  )
}
