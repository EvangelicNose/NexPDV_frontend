import { useQueryClient } from '@tanstack/react-query'
import { invalidateAfter, queryRoots } from '../../lib/query-keys'
import { CancelModal } from '../sales/CancelModal'
import { cancelSale } from '../sales/sales.api'
import { cancelOrder } from './orders.api'
import type { Order } from './orders.types'

export function CancelOrderModal({ order, onClose }: { order: Order; onClose: () => void }) {
  const queryClient = useQueryClient()
  return <CancelModal
    title={`Cancelar pedido #${String(order.sequence).padStart(4, '0')}`}
    description={order.sale ? 'O saldo dos pagamentos será estornado e o estoque será devolvido.' : 'Confirme o cancelamento deste pedido.'}
    establishmentId={order.establishmentId}
    payments={order.sale?.payments ?? []}
    failureMessage="Não foi possível cancelar o pedido. Tente novamente."
    onConfirm={async (input, idempotencyKey) => {
      const updated: Order = order.sale
        ? { ...order, status: 'CANCELLED', cancellationReason: input.reason, sale: await cancelSale(order.sale.id, input, idempotencyKey) }
        : await cancelOrder(order.id, input.reason, idempotencyKey)
      queryClient.setQueryData([queryRoots.order, order.id], updated)
      void invalidateAfter(queryClient, 'saleChanged')
    }}
    onClose={onClose}
  />
}
