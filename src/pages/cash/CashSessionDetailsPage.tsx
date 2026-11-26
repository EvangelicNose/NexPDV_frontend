import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { type FormEvent, useState } from 'react'
import { ArrowDownLeft, ArrowUpRight, CheckCircle2, Clock3, RefreshCw, WalletCards } from 'lucide-react'
import { Link, useParams } from 'react-router-dom'
import { closeCashSession, createCashMovement, getCashSession } from '../../features/cash/cash.api'
import { movementLabels, type CashMovementType, type CashSession } from '../../features/cash/cash.types'
import { ApiError } from '../../lib/api'
import { invalidateAfter, queryRoots } from '../../lib/query-keys'
import { useIdempotencyKey } from '../../lib/idempotency'
import { BackLink } from '../../components/ui/BackLink'
import { LoadingState, EmptyState } from '../../components/ui/States'
import { MoneyInput } from '../../components/ui/MoneyInput'
import { centsToDecimal, decimalToCents } from '../../lib/money'
import { MetricTile } from '../../components/ui/MetricTile'
import { Modal } from '../../components/ui/Modal'

const money = (value?: string | number | null) => new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' }).format(Number(value ?? 0))
const date = (value: string) => new Intl.DateTimeFormat('pt-BR', { dateStyle: 'medium', timeStyle: 'short' }).format(new Date(value))

export function CashSessionDetailsPage() {
  const { id = '' } = useParams()
  const queryClient = useQueryClient()
  const [closeOpen, setCloseOpen] = useState(false)
  const [countedAmount, setCountedAmount] = useState<number | null>(null)
  const [validationError, setValidationError] = useState('')
  const [movementType, setMovementType] = useState<Extract<CashMovementType, 'DEPOSIT' | 'WITHDRAWAL'> | null>(null)
  const [movementAmount, setMovementAmount] = useState<number | null>(null)
  const [movementReason, setMovementReason] = useState('')
  const [movementValidationError, setMovementValidationError] = useState('')
  const closingKey = useIdempotencyKey()
  const movementKey = useIdempotencyKey()
  const query = useQuery({ queryKey: [queryRoots.cashSession, id], queryFn: () => getCashSession(id), enabled: Boolean(id) })
  const closing = useMutation({
    mutationFn: (amount: string) => closeCashSession(id, amount, closingKey.keyFor({ id, amount })),
    onSuccess: async session => {
      closingKey.reset()
      queryClient.setQueryData<CashSession>([queryRoots.cashSession, id], session)
      await invalidateAfter(queryClient, 'cashChanged')
      setCloseOpen(false)
      setCountedAmount(null)
    },
  })
  const moving = useMutation({
    // A repeated identical movement after success gets a new key; a retry of a failed or unanswered one does not.
    mutationFn: (input: { type: Extract<CashMovementType, 'DEPOSIT' | 'WITHDRAWAL'>; amount: string; reason: string }) =>
      createCashMovement(id, input, movementKey.keyFor({ id, ...input })),
    onSuccess: async () => {
      movementKey.reset()
      await invalidateAfter(queryClient, 'cashChanged')
      setMovementType(null)
      setMovementAmount(null)
      setMovementReason('')
    },
  })

  if (query.isLoading) return <LoadingState/>
  if (!query.data) return <div className="order-not-found"><strong>Sessão não encontrada</strong><Link to="/caixa">Voltar ao caixa</Link></div>
  const item = query.data
  const expectedCents = decimalToCents(item.expectedAmount ?? item.closingExpectedAmount) ?? 0
  const expected = expectedCents / 100
  const parsedCounted = countedAmount === null ? null : centsToDecimal(countedAmount)
  const difference = countedAmount === null ? null : (countedAmount - expectedCents) / 100
  const parsedMovementAmount = movementAmount === null ? null : centsToDecimal(movementAmount)
  const projectedBalance = (expectedCents + (movementType === 'WITHDRAWAL' ? -(movementAmount ?? 0) : movementAmount ?? 0)) / 100
  const closeError = closing.error instanceof ApiError
    ? closing.error.message
    : closing.isError ? 'Não foi possível fechar o caixa. Tente novamente.' : ''
  const movementError = moving.error instanceof ApiError
    ? moving.error.message
    : moving.isError ? 'Não foi possível registrar a movimentação. Tente novamente.' : ''

  const openCloseModal = () => {
    setCountedAmount(expectedCents)
    setValidationError('')
    closing.reset()
    setCloseOpen(true)
  }
  const dismissCloseModal = () => {
    if (closing.isPending) return
    setCloseOpen(false)
    setValidationError('')
    closing.reset()
  }
  const submitClose = (event: FormEvent) => {
    event.preventDefault()
    setValidationError('')
    closing.reset()
    if (parsedCounted === null) {
      setValidationError('Informe o valor contado no caixa.')
      return
    }
    closing.mutate(parsedCounted)
  }
  const openMovementModal = (type: Extract<CashMovementType, 'DEPOSIT' | 'WITHDRAWAL'>) => {
    setMovementType(type)
    setMovementAmount(null)
    setMovementReason('')
    setMovementValidationError('')
    moving.reset()
  }
  const dismissMovementModal = () => {
    if (moving.isPending) return
    setMovementType(null)
    setMovementValidationError('')
    moving.reset()
  }
  const submitMovement = (event: FormEvent) => {
    event.preventDefault()
    setMovementValidationError('')
    moving.reset()
    if (!movementType || parsedMovementAmount === null || movementAmount! <= 0) {
      setMovementValidationError('Informe um valor maior que zero.')
      return
    }
    if (movementReason.trim().length < 3) {
      setMovementValidationError('Informe uma justificativa com pelo menos 3 caracteres.')
      return
    }
    if (movementType === 'WITHDRAWAL' && movementAmount! > expectedCents) {
      setMovementValidationError('O valor da sangria supera o saldo disponível no caixa.')
      return
    }
    moving.mutate({ type: movementType, amount: parsedMovementAmount, reason: movementReason.trim() })
  }

  return <>
    <section className="cash-details page-enter">
      <BackLink to="/caixa">Voltar ao caixa</BackLink>
      <div className="detail-heading"><div><span className="eyebrow">Sessão de caixa</span><h1>{item.cashRegister.name}</h1><p>Aberto em {date(item.openedAt)}{item.closedAt ? ` · Fechado em ${date(item.closedAt)}` : ''}</p></div><span className={`cash-session-status ${item.status.toLowerCase()}`}>{item.status === 'OPEN' ? 'Caixa aberto' : 'Caixa fechado'}</span></div>
      <div className="cash-metrics detail-cash-metrics">
        <MetricTile icon={WalletCards} iconClassName="cash-metric-icon green" label="Valor inicial" value={money(item.openingAmount)}/>
        <MetricTile icon={Clock3} iconClassName="cash-metric-icon blue" label="Saldo esperado" value={money(item.expectedAmount ?? item.closingExpectedAmount)}/>
        <MetricTile icon={ArrowUpRight} iconClassName="cash-metric-icon amber" label="Valor contado" value={item.closingCountedAmount != null ? money(item.closingCountedAmount) : 'Em aberto'}/>
        <MetricTile icon={ArrowDownLeft} iconClassName="cash-metric-icon coral" label="Diferença" value={item.closingDifference != null ? money(item.closingDifference) : '—'}/>
      </div>
      <section className="cash-panel">
        <header><div><span className="panel-kicker">Livro caixa</span><h2>Movimentações</h2></div>{item.status === 'OPEN' && <div className="cash-actions"><button onClick={() => openMovementModal('DEPOSIT')}>+ Suprimento</button><button onClick={() => openMovementModal('WITHDRAWAL')}>− Sangria</button><button className="close-action" onClick={openCloseModal}>Fechar caixa</button></div>}</header>
        <div className="movement-list">{(item.movements ?? []).map(movement => <article key={movement.id}><span className={Number(movement.amount) >= 0 ? 'in' : 'out'}>{Number(movement.amount) >= 0 ? <ArrowUpRight size={17}/> : <ArrowDownLeft size={17}/>}</span><div><strong>{movementLabels[movement.type]}</strong><small>{movement.reason || date(movement.createdAt)}</small></div><b className={Number(movement.amount) >= 0 ? 'positive' : 'negative'}>{Number(movement.amount) >= 0 ? '+ ' : ''}{money(movement.amount)}</b></article>)}</div>
        {!item.movements?.length && <EmptyState icon={WalletCards} iconSize={30} description="Nenhuma movimentação registrada."/>}
      </section>
    </section>

    {movementType && <Modal backdropClassName="cash-modal-backdrop" className={`cash-modal cash-movement-modal ${movementType === 'DEPOSIT' ? 'deposit' : 'withdrawal'}`} icon={movementType === 'DEPOSIT' ? ArrowUpRight : ArrowDownLeft} title={movementType === 'DEPOSIT' ? 'Registrar suprimento' : 'Registrar sangria'} description={movementType === 'DEPOSIT' ? 'Adicione dinheiro físico ao terminal.' : 'Registre uma retirada de dinheiro do terminal.'} onClose={dismissMovementModal}>
        <form onSubmit={submitMovement} noValidate>
          <div className="cash-movement-summary"><div><span>Saldo atual</span><strong>{money(expected)}</strong></div><div><span>{movementType === 'DEPOSIT' ? 'Após o suprimento' : 'Após a sangria'}</span><strong className={projectedBalance < 0 ? 'negative' : 'positive'}>{parsedMovementAmount == null ? '—' : money(projectedBalance)}</strong></div></div>
          <label className="cash-modal-field"><span>Valor</span><MoneyInput autoFocus value={movementAmount} onChange={cents => { setMovementAmount(cents); setMovementValidationError(''); moving.reset() }}/></label>
          <label className="cash-modal-field"><span>Justificativa</span><textarea required minLength={3} maxLength={500} value={movementReason} onChange={event => { setMovementReason(event.target.value); setMovementValidationError(''); moving.reset() }} placeholder={movementType === 'DEPOSIT' ? 'Ex.: reforço para troco' : 'Ex.: retirada para depósito bancário'}/><small>Essa informação ficará registrada no livro caixa.</small></label>
          {(movementValidationError || movementError) && <div className="form-error" role="alert">{movementValidationError || movementError}</div>}
          <footer><button type="button" className="secondary-button" onClick={dismissMovementModal} disabled={moving.isPending}>Cancelar</button><button className={`primary-button cash-movement-confirm ${movementType.toLowerCase()}`} disabled={moving.isPending || parsedMovementAmount == null || !movementReason.trim()}>{moving.isPending ? <RefreshCw size={16} className="spin"/> : movementType === 'DEPOSIT' ? <ArrowUpRight size={16}/> : <ArrowDownLeft size={16}/>} {moving.isPending ? 'Registrando...' : movementType === 'DEPOSIT' ? 'Confirmar suprimento' : 'Confirmar sangria'}</button></footer>
        </form>
      </Modal>}

    {closeOpen && <Modal backdropClassName="cash-modal-backdrop" className="cash-modal cash-close-modal" icon={WalletCards} title="Fechar caixa" description="Confira os valores antes de encerrar a sessão." onClose={dismissCloseModal}>
        <form onSubmit={submitClose} noValidate>
          <div className="cash-close-summary"><div><span>Saldo esperado</span><strong>{money(expected)}</strong></div><div><span>Valor contado</span><strong>{parsedCounted == null ? '—' : money(parsedCounted)}</strong></div><div className={difference == null ? '' : difference === 0 ? 'balanced' : difference > 0 ? 'positive' : 'negative'}><span>Diferença</span><strong>{difference == null ? '—' : money(difference)}</strong></div></div>
          <label className="cash-modal-field"><span>Valor contado no caixa</span><MoneyInput autoFocus value={countedAmount} onChange={cents => { setCountedAmount(cents); setValidationError(''); closing.reset() }}/><small>Informe o total físico conferido no terminal.</small></label>
          {(validationError || closeError) && <div className="form-error" role="alert">{validationError || closeError}</div>}
          {difference != null && difference !== 0 && <div className="cash-close-warning"><ArrowDownLeft size={17}/><span>Será registrada uma diferença de <strong>{money(Math.abs(difference))}</strong> no fechamento.</span></div>}
          <footer><button type="button" className="secondary-button" onClick={dismissCloseModal} disabled={closing.isPending}>Cancelar</button><button className="primary-button cash-close-confirm" disabled={closing.isPending || parsedCounted == null}>{closing.isPending ? <RefreshCw size={16} className="spin"/> : <CheckCircle2 size={16}/>} {closing.isPending ? 'Fechando...' : 'Confirmar fechamento'}</button></footer>
        </form>
      </Modal>}
  </>
}
