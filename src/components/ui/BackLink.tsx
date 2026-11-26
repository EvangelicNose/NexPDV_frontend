import { ArrowLeft } from 'lucide-react'
import type { ReactNode } from 'react'
import { Link } from 'react-router-dom'

/** "← Voltar ..." link at the top of detail and form pages. */
export function BackLink({ to, children, className = 'back-link' }: { to: string; children: ReactNode; className?: string }) {
  return (
    <Link className={className} to={to}>
      <ArrowLeft size={16} /> {children}
    </Link>
  )
}
