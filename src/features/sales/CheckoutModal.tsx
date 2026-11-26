import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { type FormEvent, useMemo, useState, useRef } from 'react'
import { Banknote, CheckCircle2, CircleAlert, CreditCard, Plus, RefreshCw, Trash2 } from 'lucide-react'
import { useAuth } from '../auth/auth-context'
import { listCashSessions } from '../cash/cash.api'
import { ApiError } from '../../lib/api'
import { invalidateAfter, queryRoots } from '../../lib/query-keys'
import { useIdempotencyKey } from '../../lib/idempotency'
import { checkoutOrder, prepareOrderPix } from './sales.api'
import { PixPaymentModal } from '../pix/PixPaymentModal'
import { paymentMethodLabels, type PaymentMethod, type Sale } from './sales.types'
import { MoneyInput } from '../../components/ui/MoneyInput'
import { centsToDecimal, decimalToCents, formatCents } from '../../lib/money'
import { Modal } from '../../components/ui/Modal'

type PaymentDraft = {
  key: string
  method: PaymentMethod
  /** Cents. */
  amount: number | null
  /** Cents handed over in cash, to compute the change. */
  receivedAmount: number | null
  cashRegisterSessionId: string
  providerReference: string
}

/** The amount to charge, when it is above zero. */
const positive = (cents: number | null) => (cents !== null && cents > 0 ? cents : null)
const newPayment = (cents: number): PaymentDraft => ({
  key: crypto.randomUUID(),
  method: 'PIX',
  amount: Math.max(cents, 0),
  receivedAmount: null,
  cashRegisterSessionId: '',
  providerReference: '',
})

export function CheckoutModal({ orderId, total, establishmentId, saleId, onClose, onSuccess }: { orderId: string; total: string; establishmentId?: string; saleId?: string; onClose: () => void; onSuccess: (sale: Sale) => void }) {
  const { currentEstablishment } = useAuth()
  const client = useQueryClient()
  const preparationKey = useRef(crypto.randomUUID())
  const checkoutKey = useIdempotencyKey()
  const unitId = establishmentId ?? currentEstablishment?.id ?? ''
  const [pixSale, setPixSale] = useState<Sale | null>(null)
  const target = decimalToCents(total) ?? 0
  const [payments, setPayments] = useState<PaymentDraft[]>(() => [newPayment(target)])
  const [validationError, setValidationError] = useState('')
  const cashSessions = useQuery({
    queryKey: [queryRoots.cashSessions, 'open', unitId],
    queryFn: () => listCashSessions(unitId, 'OPEN'),
    enabled: Boolean(unitId),
  })
  const paid = useMemo(() => payments.reduce((sum, payment) => sum + (positive(payment.amount) ?? 0), 0), [payments])
  const difference = target - paid
  // Retrying the same payments reuses the key, so an unanswered checkout cannot charge the order twice.
  const mutation = useMutation({
    mutationFn: (input: Parameters<typeof checkoutOrder>[1]) => checkoutOrder(orderId, input, checkoutKey.keyFor({ orderId, input })),
    onSuccess: (sale: Sale) => { checkoutKey.reset(); onSuccess(sale) },
  })
  const preparation = useMutation({ mutationFn: (input: Parameters<typeof checkoutOrder>[1]) => prepareOrderPix(orderId, input, preparationKey.current),
    onSuccess: sale => { setPixSale(sale); void invalidateAfter(client, 'saleChanged') },
  })
  const busy = mutation.isPending || preparation.isPending
  const hasPix = payments.some(payment => payment.method === 'PIX')

  const update = (key: string, changes: Partial<PaymentDraft>) => {
    setPayments(current => current.map(payment => payment.key === key ? { ...payment, ...changes } : payment))
    setValidationError('')
    mutation.reset()
    preparation.reset()
    preparationKey.current = crypto.randomUUID()
  }
  const addPayment = () => setPayments(current => [...current, newPayment(Math.max(difference, 0))])
  const removePayment = (key: string) => setPayments(current => current.filter(payment => payment.key !== key))
  const submit = (event: FormEvent) => {
    event.preventDefault()
    if (busy) return
    setValidationError('')
    mutation.reset()
    if (payments.some(payment => positive(payment.amount) === null)) {
      setValidationError('Informe um valor válido e maior que zero em todos os pagamentos.')
      return
    }
    if (difference !== 0) {
      setValidationError('A soma dos pagamentos precisa ser exatamente igual ao total do pedido.')
      return
    }
    if (payments.some(payment => !payment.cashRegisterSessionId)) {
      setValidationError('Selecione um caixa aberto para todos os pagamentos.')
      return
    }
    if (payments.some(payment => {
      const session = cashSessions.data?.find(item => item.id === payment.cashRegisterSessionId)
      return !(session?.cashRegister.paymentMethods ?? []).some(item => item.method === payment.method)
    })) {
      setValidationError('Selecione um meio de pagamento configurado no caixa informado.')
      return
    }
    if (payments.some(payment => payment.method === 'CASH' && (
      payment.receivedAmount === null ||
      payment.receivedAmount < payment.amount!
    ))) {
      setValidationError('O valor recebido em dinheiro deve ser igual ou maior que o valor a cobrar.')
      return
    }
    if (payments.filter(payment => payment.method === 'PIX').length > 1) {
      setValidationError('Use um único pagamento Pix para o saldo. Os demais meios podem ser combinados com ele.')
      return
    }
    const input = payments.map(payment => ({
      method: payment.method,
      amount: centsToDecimal(payment.amount!),
      cashRegisterSessionId: payment.cashRegisterSessionId,
      ...(payment.providerReference.trim() && { providerReference: payment.providerReference.trim() }),
    }))
    if (hasPix) preparation.mutate(input)
    else mutation.mutate(input)
  }
  const error = preparation.error ?? mutation.error
  const serverError = error instanceof ApiError ? error.message : error ? 'Não foi possível concluir a operação. Tente novamente.' : ''

  if (saleId || pixSale) return <PixPaymentModal saleId={saleId ?? pixSale!.id} establishmentId={unitId}
    initialCashSessionId={payments.find(payment => payment.method === 'PIX')?.cashRegisterSessionId}
    onFinalized={onSuccess}
    onClose={() => { void invalidateAfter(client, 'saleChanged'); onClose() }}/>

  return <Modal backdropClassName="checkout-backdrop" className="checkout-modal" icon={CreditCard} iconSize={21} title="Receber e finalizar" description="Informe como o cliente realizou o pagamento." onClose={() => !busy && onClose()} closeDisabled={busy}>
      <form onSubmit={submit} noValidate>
        <fieldset className="checkout-payment-inputs" disabled={busy}>
        <div className="checkout-total"><span>Total do pedido</span><strong>{formatCents(target)}</strong></div>
        <section className="checkout-payments">
          <div className="checkout-section-title"><div><strong>Formas de pagamento</strong><small>Você pode dividir o valor entre vários meios.</small></div><button type="button" onClick={addPayment}><Plus size={15}/> Adicionar</button></div>
          {payments.map((payment, index) => {
            const cashAmount = positive(payment.amount) ?? 0
            const change = payment.receivedAmount === null ? null : payment.receivedAmount - cashAmount
            const session = cashSessions.data?.find(item => item.id === payment.cashRegisterSessionId)
            const methods = session?.cashRegister.paymentMethods ?? []
            return <article key={payment.key}>
            <div className="checkout-payment-number"><span>{payment.method === 'CASH' ? <Banknote size={17}/> : <CreditCard size={17}/>}</span><strong>Pagamento {index + 1}</strong>{payments.length > 1 && <button type="button" onClick={() => removePayment(payment.key)} aria-label="Remover pagamento"><Trash2 size={15}/></button>}</div>
            <div className="checkout-fields">
              <label><span>Caixa aberto</span><select value={payment.cashRegisterSessionId} onChange={event => { const selected = cashSessions.data?.find(item => item.id === event.target.value); const method = (selected?.cashRegister.paymentMethods ?? [])[0]?.method ?? 'PIX'; update(payment.key, { cashRegisterSessionId: event.target.value, method, receivedAmount: method === 'CASH' ? payment.amount : null }) }}><option value="">Selecione o caixa</option>{(cashSessions.data ?? []).map(session => <option value={session.id} key={session.id}>{session.cashRegister.name} · {session.cashRegister.code}</option>)}</select></label>
              <label><span>Forma</span><select value={payment.method} disabled={!payment.cashRegisterSessionId || !methods.length} onChange={event => { const method = event.target.value as PaymentMethod; update(payment.key, { method, receivedAmount: method === 'CASH' ? payment.amount : null }) }}>{methods.map(item => <option value={item.method} key={item.method}>{paymentMethodLabels[item.method]}{item.operationFeePercent != null ? ` · taxa ${Number(item.operationFeePercent).toLocaleString('pt-BR')}%` : ''}</option>)}</select></label>
              <label><span>Valor a cobrar</span><MoneyInput className="checkout-money" value={payment.amount} onChange={amount => update(payment.key, { amount })}/></label>
              {payment.method === 'CASH' && <div className="checkout-cash-received checkout-wide"><label><span>Valor recebido</span><MoneyInput className="checkout-money" value={payment.receivedAmount} onChange={receivedAmount => update(payment.key, { receivedAmount })}/></label><div className={`checkout-change ${change != null && change >= 0 ? 'valid' : 'invalid'}`}><span>Troco</span><strong>{change == null || change < 0 ? '—' : formatCents(change)}</strong>{change != null && change < 0 && <small>Valor recebido insuficiente</small>}</div></div>}
              {!cashSessions.isLoading && !cashSessions.data?.length && <small className="checkout-wide">Nenhum caixa aberto nesta unidade.</small>}
              {payment.cashRegisterSessionId && !methods.length && <small className="checkout-wide">Este terminal não possui meios de pagamento configurados.</small>}
              {payment.method !== 'CASH' && <label className="checkout-wide"><span>Referência <small>Opcional</small></span><input value={payment.providerReference} onChange={event => update(payment.key, { providerReference: event.target.value })} placeholder="Ex.: NSU, código Pix ou autorização"/></label>}
            </div>
          </article>})}
        </section>
        <div className={`checkout-balance ${difference === 0 ? 'matched' : 'pending'}`}><span>{difference === 0 ? <CheckCircle2 size={17}/> : <CircleAlert size={17}/>} {difference > 0 ? 'Falta receber' : difference < 0 ? 'Valor excedente' : 'Pagamento conferido'}</span><strong>{formatCents(Math.abs(difference))}</strong></div>
        {(validationError || serverError) && <div className="form-error" role="alert">{validationError || serverError}</div>}
        {hasPix && <p className="pix-local-status">{payments.some(payment => payment.method !== 'PIX') ? 'Ao continuar, os outros pagamentos serão registrados como recebidos. O Pix permanecerá pendente.' : 'O Pix ficará pendente até você conferir o recebimento e confirmar manualmente.'}</p>}
        </fieldset>
        <footer><button type="button" className="secondary-button" onClick={onClose} disabled={busy}>Cancelar</button><button className="primary-button" disabled={busy || Math.abs(difference) >= 0.01}>{busy ? <RefreshCw size={17} className="spin"/> : <CheckCircle2 size={17}/>} {preparation.isPending ? 'Preparando Pix...' : mutation.isPending ? 'Finalizando venda...' : hasPix ? payments.some(payment => payment.method !== 'PIX') ? 'Confirmar demais pagamentos e gerar Pix' : 'Gerar QR Code Pix' : 'Confirmar pagamento'}</button></footer>
      </form>
    </Modal>
}
