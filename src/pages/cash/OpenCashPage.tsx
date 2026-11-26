import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { type FormEvent, useEffect, useMemo, useState } from 'react'
import { Banknote, CircleAlert, Landmark, RefreshCw, ShieldCheck } from 'lucide-react'
import { Link, useNavigate } from 'react-router-dom'
import { useAuth } from '../../features/auth/auth-context'
import { listCashRegisters, listCashSessions, openCashRegister } from '../../features/cash/cash.api'
import { ApiError } from '../../lib/api'
import { invalidateAfter, queryRoots } from '../../lib/query-keys'
import { useIdempotencyKey } from '../../lib/idempotency'
import { BackLink } from '../../components/ui/BackLink'
import { PageHeading } from '../../components/layout/PageHeading'
import { LoadingState, EmptyState } from '../../components/ui/States'
import { MoneyInput } from '../../components/ui/MoneyInput'
import { centsToDecimal } from '../../lib/money'


export function OpenCashPage() {
  const { currentEstablishment } = useAuth()
  const establishmentId = currentEstablishment?.id
  const navigate = useNavigate()
  const queryClient = useQueryClient()
  const [cashRegisterId, setCashRegisterId] = useState('')
  const [openingAmount, setOpeningAmount] = useState<number | null>(null)
  const [validationError, setValidationError] = useState('')
  const openingKey = useIdempotencyKey()

  const registers = useQuery({
    queryKey: [queryRoots.cashRegisters, establishmentId],
    queryFn: () => listCashRegisters(establishmentId!),
    enabled: Boolean(establishmentId),
  })
  const openSessions = useQuery({
    queryKey: [queryRoots.cashSessions, 'open', establishmentId],
    queryFn: () => listCashSessions(establishmentId!, 'OPEN'),
    enabled: Boolean(establishmentId),
  })
  const availableRegisters = useMemo(() => {
    const busyIds = new Set((openSessions.data ?? []).map(item => item.cashRegisterId))
    return (registers.data ?? []).filter(item => item.active && !busyIds.has(item.id))
  }, [openSessions.data, registers.data])

  useEffect(() => {
    if (!availableRegisters.some(item => item.id === cashRegisterId)) {
      setCashRegisterId(availableRegisters[0]?.id ?? '')
    }
  }, [availableRegisters, cashRegisterId])

  const opening = useMutation({
    // Retrying the same terminal and amount reuses the key, so a lost response cannot open a second session.
    mutationFn: ({ registerId, amount }: { registerId: string; amount: string }) =>
      openCashRegister(registerId, amount, openingKey.keyFor({ registerId, amount })),
    onSuccess: async session => {
      openingKey.reset()
      await invalidateAfter(queryClient, 'cashChanged')
      navigate(`/caixa/sessoes/${session.id}`, { replace: true })
    },
  })

  const submit = (event: FormEvent) => {
    event.preventDefault()
    setValidationError('')
    opening.reset()
    if (!cashRegisterId) {
      setValidationError('Selecione um terminal disponível.')
      return
    }
    const amount = centsToDecimal(openingAmount ?? 0)
    opening.mutate({ registerId: cashRegisterId, amount })
  }

  const loading = registers.isLoading || openSessions.isLoading
  const loadError = registers.error ?? openSessions.error
  const submitError = opening.error instanceof ApiError
    ? opening.error.message
    : opening.isError ? 'Não foi possível abrir o terminal. Tente novamente.' : ''

  return <form className="open-cash page-enter" onSubmit={submit} noValidate>
    <BackLink to="/caixa">Voltar ao caixa</BackLink>
    <PageHeading eyebrow="Início de turno" title="Abrir caixa" description="Selecione o terminal e informe o fundo de troco."/>
    {(validationError || submitError) && <div className="form-error" role="alert"><CircleAlert size={17}/><span>{validationError || submitError}</span></div>}
    <div className="open-cash-grid">
      <section className="cash-panel">
        <header><div><span className="panel-kicker">Etapa 1</span><h2>Escolha o terminal</h2></div></header>
        {loading && <LoadingState label="Buscando terminais..."/>}
        {!loading && loadError && <EmptyState icon={CircleAlert} iconSize={30} title="Não foi possível carregar os terminais" description={loadError instanceof ApiError ? loadError.message : 'Tente novamente em instantes.'}><button type="button" className="inline-action" onClick={() => { void registers.refetch(); void openSessions.refetch() }}>Tentar novamente</button></EmptyState>}
        {!loading && !loadError && availableRegisters.length === 0 && <EmptyState icon={Landmark} title="Nenhum terminal disponível" description="Todos os terminais ativos já estão abertos ou ainda não há um terminal cadastrado."><Link className="inline-action" to="/caixa/terminais">Ver terminais</Link></EmptyState>}
        {!loading && !loadError && availableRegisters.length > 0 && <div className="open-register-list">{availableRegisters.map(item => <label key={item.id}><input type="radio" name="register" value={item.id} checked={cashRegisterId === item.id} onChange={() => { setCashRegisterId(item.id); setValidationError(''); opening.reset() }}/><span><Landmark size={19}/><div><strong>{item.name}</strong><small>Código {item.code}</small></div></span></label>)}</div>}
      </section>
      <aside className="cash-panel opening-values">
        <header><div><span className="panel-kicker">Etapa 2</span><h2>Valor de abertura</h2></div></header>
        <label>Fundo de troco<MoneyInput aria-label="Fundo de troco" value={openingAmount} onChange={cents => { setOpeningAmount(cents); setValidationError(''); opening.reset() }}/></label>
        <div className="opening-info"><ShieldCheck size={17}/><span>O valor será registrado como movimento de abertura e ficará disponível para conferência.</span></div>
        <button className="primary-button" disabled={opening.isPending || !cashRegisterId || loading}>{opening.isPending ? <RefreshCw size={18} className="spin"/> : <Banknote size={18}/>} {opening.isPending ? 'Abrindo terminal...' : 'Confirmar abertura'}</button>
        <small className="structure-note">Você pode abrir o terminal com saldo inicial de R$ 0,00.</small>
      </aside>
    </div>
  </form>
}
