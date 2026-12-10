import { useQuery, useQueryClient } from '@tanstack/react-query'
import { XCircle } from 'lucide-react'
import { useEffect, useId, useRef, type ReactNode } from 'react'
import { ModalHeader } from '../../components/ui/Modal'
import { LoadingState } from '../../components/ui/States'
import { invalidateAfter, queryRoots } from '../../lib/query-keys'
import { CancelModal } from './CancelModal'
import { cancelSale, getSale } from './sales.api'

/** Confirms the cancellation of a sale known only by id; its payments decide what the form asks for. */
export function CancelSaleModal({ saleId, sequence, establishmentId, onClose }: { saleId: string; sequence: number; establishmentId: string; onClose: () => void }) {
  const queryClient = useQueryClient()
  const query = useQuery({ queryKey: [queryRoots.sale, saleId], queryFn: () => getSale(saleId) })
  const title = `Cancelar venda #${sequence}`
  if (!query.data) return <PendingDialog title={title} onClose={onClose}>
    {query.isPending ? <LoadingState label="Carregando venda..."/> : <div className="notice error-notice" role="alert"><div><strong>Não foi possível carregar a venda</strong><span>{query.error?.message ?? 'Tente novamente em instantes.'}</span></div><button type="button" onClick={() => void query.refetch()}>Tentar novamente</button></div>}
  </PendingDialog>
  return <CancelModal
    title={title}
    description="O saldo dos pagamentos será estornado e o estoque será devolvido."
    establishmentId={establishmentId}
    payments={query.data.payments}
    failureMessage="Não foi possível cancelar a venda. Tente novamente."
    onConfirm={async (input, idempotencyKey) => {
      await cancelSale(saleId, input, idempotencyKey)
      void invalidateAfter(queryClient, 'saleChanged')
    }}
    onClose={onClose}
  />
}

function PendingDialog({ title, onClose, children }: { title: string; onClose: () => void; children: ReactNode }) {
  const titleId = useId()
  const dialog = useRef<HTMLDialogElement>(null)
  useEffect(() => { dialog.current?.showModal() }, [])
  return <dialog ref={dialog} className="checkout-modal cancel-order-modal" aria-labelledby={titleId} onCancel={event => { event.preventDefault(); onClose() }}>
    <ModalHeader icon={XCircle} title={title} titleId={titleId} onClose={onClose}/>
    <div className="sale-details-body">{children}</div>
  </dialog>
}
