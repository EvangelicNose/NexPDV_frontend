import { Eye, MoreVertical, XCircle } from 'lucide-react'
import { useEffect, useId, useRef, useState } from 'react'
import type { ReportSale } from '../../features/reports/reports.types'

export type SaleAction = { type: 'details' | 'cancel'; sale: ReportSale }

const GAP = 6

/**
 * Three-dots button with the actions of one sale. Uses the native popover so the panel is drawn above
 * the table's scroll area instead of being clipped by it; Escape and outside clicks close it.
 */
export function SaleActions({ sale, canCancel, onAction }: { sale: ReportSale; canCancel: boolean; onAction: (action: SaleAction) => void }) {
  const id = useId()
  const button = useRef<HTMLButtonElement>(null)
  const panel = useRef<HTMLDivElement>(null)
  const [open, setOpen] = useState(false)
  useEffect(() => {
    if (!open || !button.current || !panel.current) return
    const element = panel.current
    const anchor = button.current.getBoundingClientRect()
    const below = anchor.bottom + GAP
    const fits = below + element.offsetHeight <= window.innerHeight
    element.style.top = `${fits ? below : Math.max(anchor.top - GAP - element.offsetHeight, GAP)}px`
    element.style.left = `${Math.max(anchor.right - element.offsetWidth, GAP)}px`
    // The panel is fixed to the viewport, so it would detach from the row when anything scrolls.
    const hide = () => element.hidePopover()
    window.addEventListener('scroll', hide, true)
    window.addEventListener('resize', hide)
    return () => {
      window.removeEventListener('scroll', hide, true)
      window.removeEventListener('resize', hide)
    }
  }, [open])
  const choose = (type: SaleAction['type']) => {
    panel.current?.hidePopover()
    onAction({ type, sale })
  }
  return <>
    <button ref={button} type="button" className="sale-actions-button" popoverTarget={id} aria-expanded={open} aria-label={`Ações da venda #${sale.sequence}`}><MoreVertical size={17}/></button>
    <div ref={panel} id={id} popover="auto" className="sale-actions-popover" onToggle={event => setOpen(event.newState === 'open')}>
      <button type="button" onClick={() => choose('details')}><Eye size={15}/> Ver detalhes</button>
      {canCancel && <button type="button" className="danger" disabled={sale.status === 'REFUNDED'} onClick={() => choose('cancel')}><XCircle size={15}/> {sale.status === 'REFUNDED' ? 'Venda já estornada' : 'Cancelar venda'}</button>}
    </div>
  </>
}
