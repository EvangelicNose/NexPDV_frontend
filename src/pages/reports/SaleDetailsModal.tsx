import { useQuery } from '@tanstack/react-query'
import { ReceiptText } from 'lucide-react'
import { useEffect, useId, useRef } from 'react'
import { ModalHeader } from '../../components/ui/Modal'
import { LoadingState } from '../../components/ui/States'
import { saleStatusLabels, type ReportSale } from '../../features/reports/reports.types'
import { getSale } from '../../features/sales/sales.api'
import { paymentMethodLabels } from '../../features/sales/sales.types'
import { queryRoots } from '../../lib/query-keys'

const money = (value: string) => Number(value).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' })
const quantity = (value: string) => Number(value).toLocaleString('pt-BR', { maximumFractionDigits: 3 })
const received = ['APPROVED', 'PARTIALLY_REFUNDED', 'REFUNDED']
const refundLabels: Record<string, string> = { PARTIALLY_REFUNDED: 'Estornado parcialmente', REFUNDED: 'Estornado' }

/** Items come with the report; the amount of each payment and the totals are read from the sale itself. */
export function SaleDetailsModal({ sale, timezone, onClose }: { sale: ReportSale; timezone?: string; onClose: () => void }) {
  const titleId = useId()
  const dialog = useRef<HTMLDialogElement>(null)
  const query = useQuery({ queryKey: [queryRoots.sale, sale.id], queryFn: () => getSale(sale.id) })
  useEffect(() => { dialog.current?.showModal() }, [])
  const details = query.data
  const payments = details?.payments.filter(payment => received.includes(payment.status)) ?? []
  return <dialog ref={dialog} className="checkout-modal sale-details-modal" aria-labelledby={titleId} onCancel={event => { event.preventDefault(); onClose() }}>
    <ModalHeader icon={ReceiptText} title={`Venda #${sale.sequence}`} titleId={titleId} description={saleStatusLabels[sale.status] ?? sale.status} onClose={onClose}/>
    <div className="sale-details-body">
      <dl className="sale-details-summary">
        <div><dt>Data e hora</dt><dd>{new Date(sale.createdAt).toLocaleString('pt-BR', { timeZone: timezone, dateStyle: 'short', timeStyle: 'short' })}</dd></div>
        <div><dt>Valor total</dt><dd>{money(sale.total)}</dd></div>
      </dl>
      <section><h3>Itens</h3><ul className="sale-details-list">{sale.items.map(item => <li key={item.id}>
        <div>
          <strong>{item.name}{item.variantName ? ` · ${item.variantName}` : ''}</strong>
          <small>{quantity(item.quantity)} × {money(item.unitPrice)}</small>
          {item.options?.map(option => <small key={option.optionId}>+ {option.quantity}× {option.name}{Number(option.unitPrice) !== 0 && ` (${money(option.unitPrice)})`}</small>)}
          {Number(item.discount) !== 0 && <small>Desconto: {money(item.discount)}</small>}
        </div>
        <b>{money(item.total)}</b>
      </li>)}</ul></section>
      <section><h3>Formas de pagamento</h3>
        {query.isPending ? <LoadingState label="Carregando pagamentos..."/> : !details ? <div className="notice error-notice" role="alert"><div><strong>Não foi possível carregar os pagamentos</strong><span>{query.error?.message ?? 'Tente novamente em instantes.'}</span></div><button type="button" onClick={() => void query.refetch()}>Tentar novamente</button></div> : payments.length ? <ul className="sale-details-list">{payments.map(payment => <li key={payment.id}>
          <div><strong>{paymentMethodLabels[payment.method] ?? payment.method}</strong>{refundLabels[payment.status] && <small>{refundLabels[payment.status]}</small>}</div>
          <b>{money(payment.amount)}</b>
        </li>)}</ul> : <small>Nenhum pagamento recebido.</small>}
      </section>
      {details && <dl className="sale-details-totals">
        <div><dt>Subtotal</dt><dd>{money(details.subtotal)}</dd></div>
        {Number(details.additions) !== 0 && <div><dt>Adicionais</dt><dd>{money(details.additions)}</dd></div>}
        {Number(details.discount) !== 0 && <div><dt>Descontos</dt><dd>- {money(details.discount)}</dd></div>}
        {Number(details.fees) !== 0 && <div><dt>Taxas</dt><dd>{money(details.fees)}</dd></div>}
        <div className="total"><dt>Total</dt><dd>{money(details.total)}</dd></div>
        {Number(details.refundedAmount) !== 0 && <div><dt>Estornado</dt><dd>- {money(details.refundedAmount)}</dd></div>}
      </dl>}
    </div>
  </dialog>
}
