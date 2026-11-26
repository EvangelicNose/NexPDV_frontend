import { zodResolver } from '@hookform/resolvers/zod'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { ArrowLeftRight, Building2, LoaderCircle, PackageSearch, RefreshCw } from 'lucide-react'
import { useForm, useWatch } from 'react-hook-form'
import { useNavigate } from 'react-router-dom'
import { useAuth } from '../../features/auth/auth-context'
import { listStock, transferStock } from '../../features/stock/stock.api'
import { stockTransferSchema, type StockTransferForm } from '../../features/stock/stock-form.schema'
import { ApiError } from '../../lib/api'
import { invalidateAfter, queryRoots } from '../../lib/query-keys'
import { useIdempotencyKey } from '../../lib/idempotency'
import { BackLink } from '../../components/ui/BackLink'
import { PageHeading } from '../../components/layout/PageHeading'
import { FieldError } from '../../components/ui/FormField'

export function StockTransferPage() {
  const { session, currentEstablishment: current } = useAuth(); const navigate = useNavigate(); const queryClient = useQueryClient()
  const transferKey = useIdempotencyKey()
  const stock = useQuery({ queryKey: [queryRoots.stock, current?.id], queryFn: () => listStock({ establishmentId: current!.id }), enabled: Boolean(current?.id) })
  const { register, control, handleSubmit, setError, formState: { errors, isSubmitting } } = useForm<StockTransferForm>({ resolver: zodResolver(stockTransferSchema), defaultValues: { stockItemId: '', destinationEstablishmentId: '', quantity: '', reason: '' } })
  const destinationId = useWatch({ control, name: 'destinationEstablishmentId' })
  const submit = handleSubmit(async (values) => {
    const selected = stock.data?.find((item) => item.id === values.stockItemId); if (!current || !selected) return
    const amount = Number(values.quantity.replace(',', '.')); if (amount > Number(selected.quantity)) { setError('quantity', { message: 'A quantidade supera o saldo disponível' }); return }
    try {
      const input = { sourceEstablishmentId: current.id, destinationEstablishmentId: values.destinationEstablishmentId, productId: selected.productId, ...(selected.productVariantId && { productVariantId: selected.productVariantId }), quantity: amount, ...(values.reason.trim() && { reason: values.reason.trim() }) }
      await transferStock(input, transferKey.keyFor(input))
      transferKey.reset()
      await invalidateAfter(queryClient, 'stockChanged')
      navigate('/estoque/movimentacoes', { replace: true })
    } catch (reason) { setError('root.serverError', { message: reason instanceof ApiError ? reason.message : 'Não foi possível transferir o estoque.' }) }
  })
  return <form className="stock-action-page page-enter" onSubmit={submit} noValidate>
    <BackLink to="/estoque">Voltar ao estoque</BackLink><PageHeading eyebrow="Entre unidades" title="Transferir estoque" description="Movimente produtos mantendo a rastreabilidade entre origem e destino."/>
    {errors.root?.serverError && <div className="form-error" role="alert">{errors.root.serverError.message}</div>}
    <div className="transfer-flow"><section className="stock-panel"><span className="transfer-icon"><Building2 size={21} /></span><small>Origem</small><strong>{current?.name ?? 'Unidade atual'}</strong></section><span className="transfer-arrow"><ArrowLeftRight size={21} /></span><section className="stock-panel"><span className="transfer-icon destination"><Building2 size={21} /></span><small>Destino</small><select {...register('destinationEstablishmentId')}><option value="">Selecione a unidade</option>{session?.establishments.filter((item) => item.id !== current?.id).map((item) => <option value={item.id} key={item.id}>{item.name}</option>)}</select><FieldError message={errors.destinationEstablishmentId?.message}/></section></div>
    <section className="stock-panel transfer-product-panel"><header><div><span className="panel-kicker">Item da transferência</span><h2>Produto e quantidade</h2></div></header><div className="transfer-form">
      {stock.isLoading ? <RefreshCw className="spin" /> : <label className="stock-form-field">Produto<select {...register('stockItemId')}><option value="">Selecione um item</option>{(stock.data ?? []).filter((item) => Number(item.quantity) > 0).map((item) => <option value={item.id} key={item.id}>{item.product.name}{item.productVariant ? ` — ${item.productVariant.name}` : ''} · disponível ${item.quantity}</option>)}</select><FieldError message={errors.stockItemId?.message}/></label>}
      <label className="stock-form-field">Quantidade<input {...register('quantity')} inputMode="decimal" placeholder="0,000" /><FieldError message={errors.quantity?.message}/></label><label className="stock-form-field field-wide">Motivo <small>Opcional</small><textarea {...register('reason')} placeholder="Informe uma observação para a transferência" /><FieldError message={errors.reason?.message}/></label>
    </div><div className="transfer-footer"><span><PackageSearch size={17} /> O saldo será retirado da origem e acrescentado em {session?.establishments.find((item) => item.id === destinationId)?.name ?? 'outra unidade'} na mesma operação.</span><button className="primary-button" disabled={isSubmitting || !current}>{isSubmitting ? <><LoaderCircle className="spin" size={18} /> Transferindo...</> : <><ArrowLeftRight size={18} /> Confirmar transferência</>}</button></div></section>
  </form>
}
