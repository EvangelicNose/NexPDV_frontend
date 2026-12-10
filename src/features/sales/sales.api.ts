import { apiRequest } from '../../lib/api'
import type { CheckoutPayment, Sale } from './sales.types'
import type { OrderItemOptionInput } from '../catalog/options'
export const prepareOrderPix = (orderId: string, payments: CheckoutPayment[], key: string) =>
  apiRequest<Sale>(`/v1/orders/${orderId}/pix-sale`, { method: 'POST', headers: { 'Idempotency-Key': key }, body: JSON.stringify({ payments }) })
export const prepareQuickPix = (input: QuickSaleInput, key: string) =>
  apiRequest<Sale>('/v1/sales/quick/pix', { method: 'POST', headers: { 'Idempotency-Key': key }, body: JSON.stringify(input) })
export const getSale = (id: string) => apiRequest<Sale>(`/v1/sales/${id}`)
export const finalizeSale = (id: string, key: string) => apiRequest<Sale>(`/v1/sales/${id}/finalize`, {
  method: 'POST', headers: { 'Idempotency-Key': key }, body: '{}',
})

export type CancelSaleInput = { reason: string; cashRegisterSessionId?: string; pixRefundConfirmed?: true }

export const cancelSale = (id: string, input: CancelSaleInput, idempotencyKey: string) =>
  apiRequest<Sale>(`/v1/sales/${id}/cancel`, {
    method: 'POST',
    headers: { 'Idempotency-Key': idempotencyKey },
    body: JSON.stringify(input),
  })

export type QuickSaleInput = {
  establishmentId: string
  items: Array<{ productId: string; productVariantId?: string; quantity: number; options: OrderItemOptionInput[]; discount: number }>
  payments: CheckoutPayment[]
  discount: number
  fees: number
}

export const checkoutOrder = (orderId: string, payments: CheckoutPayment[], idempotencyKey: string) =>
  apiRequest<Sale>(`/v1/orders/${orderId}/checkout`, {
    method: 'POST',
    headers: { 'Idempotency-Key': idempotencyKey },
    body: JSON.stringify({ payments }),
  })

export const createQuickSale = (input: QuickSaleInput, idempotencyKey: string) =>
  apiRequest<Sale>('/v1/sales/quick', {
    method: 'POST',
    headers: { 'Idempotency-Key': idempotencyKey },
    body: JSON.stringify(input),
  })
