import type { ReactNode } from 'react'

/** Eyebrow + title + description at the top of form and detail pages. */
export function PageHeading({ eyebrow, title, description, className = 'order-editor-heading' }: { eyebrow: ReactNode; title: ReactNode; description?: ReactNode; className?: string }) {
  return (
    <div className={className}>
      <span className="eyebrow">{eyebrow}</span>
      <h1>{title}</h1>
      {description && <p>{description}</p>}
    </div>
  )
}
