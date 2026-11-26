import type { ComponentProps, ReactNode } from 'react'

/**
 * Checkbox styled as a switch, with a title and description. `className` is the module's
 * switch class ("toggle-row" by default). Other props, including `register()`, go to the checkbox.
 */
export function ToggleField({
  className = 'toggle-row',
  title,
  description,
  ...input
}: Omit<ComponentProps<'input'>, 'type' | 'title'> & { className?: string; title: ReactNode; description?: ReactNode }) {
  return (
    <label className={className}>
      <input type="checkbox" {...input} />
      <span aria-hidden="true" />
      <div>
        <strong>{title}</strong>
        {description && <small>{description}</small>}
      </div>
    </label>
  )
}
