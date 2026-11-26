import type { ReactNode } from 'react'

/** Inline validation message shown under a field. Renders nothing without a message. */
export function FieldError({ message }: { message?: string }) {
  return message ? <small className="field-error">{message}</small> : null
}

/**
 * Label + control + validation message. `className` is the module's field class
 * (e.g. "product-field", "registration-field"), which carries the module styles.
 * `optional` shows an "Opcional" hint; `requiredMark` shows "*" on required fields instead.
 */
export function FormField({
  className,
  label,
  optional,
  requiredMark,
  error,
  wide,
  hint,
  children,
}: {
  className: string
  label: ReactNode
  optional?: boolean
  requiredMark?: boolean
  error?: string
  wide?: boolean
  hint?: ReactNode
  children: ReactNode
}) {
  return (
    <label className={`${className} ${wide ? 'field-wide' : ''} ${error ? 'has-error' : ''}`}>
      <span>
        {label}
        {optional ? <small>Opcional</small> : requiredMark ? <> <b>*</b></> : null}
      </span>
      {children}
      <FieldError message={error} />
      {hint}
    </label>
  )
}
