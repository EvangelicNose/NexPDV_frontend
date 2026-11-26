import { catalogScope } from "../../features/catalog/catalog-local";
import { zodResolver } from '@hookform/resolvers/zod'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { Barcode, Layers, LoaderCircle, Tags } from 'lucide-react'
import { Controller, useForm, useWatch } from 'react-hook-form'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { z } from 'zod'
import { createProductVariant, getProduct } from '../../features/catalog/catalog.api'
import { ApiError } from '../../lib/api'
import '../../features/catalog/variant-editor.css'
import { queryRoots } from "../../lib/query-keys";
import { BackLink } from "../../components/ui/BackLink";
import { PageHeading } from "../../components/layout/PageHeading";
import { LoadingState } from "../../components/ui/States";
import { MoneyInput } from "../../components/ui/MoneyInput";
import { centsToDecimal } from "../../lib/money";
import { FormField } from "../../components/ui/FormField";
import { ToggleField } from "../../components/ui/ToggleField";

const schema = z.object({
  name: z.string().trim().min(1, 'Informe o nome da variação').max(100, 'Use no máximo 100 caracteres'),
  sku: z.string().trim().max(80, 'Use no máximo 80 caracteres'),
  barcode: z.string().trim().max(80, 'Use no máximo 80 caracteres'),
  // Cents; negative makes the variant cheaper than the base price.
  priceAdjustment: z.number().int().min(-999_999_999_999, 'Valor muito alto').max(999_999_999_999, 'Valor muito alto').nullable().refine((value): boolean => value !== null, 'Informe o ajuste (0,00 para usar o preço base)'),
  active: z.boolean(),
})
type VariantForm = z.infer<typeof schema>
const money = (value: number) => new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' }).format(value)

export function NewVariantPage() {
  const { id = '' } = useParams()
  const navigate = useNavigate()
  const queryClient = useQueryClient()
  const product = useQuery({ queryKey: ['product', id], queryFn: () => getProduct(id), enabled: Boolean(id) })
  const { register, control, handleSubmit, setError, formState: { errors, isSubmitting } } = useForm<VariantForm>({
    resolver: zodResolver(schema),
    defaultValues: { name: '', sku: '', barcode: '', priceAdjustment: 0, active: true },
  })
  const adjustment = useWatch({ control, name: 'priceAdjustment' })
  const name = useWatch({ control, name: 'name' })
  const validAdjustment = schema.shape.priceAdjustment.safeParse(adjustment).success
  const adjustmentValue = validAdjustment ? adjustment! / 100 : 0
  const backTo = `/catalogo/produtos/${id}`
  const submit = handleSubmit(async (values) => {
    if (!product.data) return
    try {
      await createProductVariant(id, {
        name: values.name,
        ...(values.sku && { sku: values.sku }),
        ...(values.barcode && { barcode: values.barcode }),
        priceAdjustment: centsToDecimal(values.priceAdjustment!),
        active: values.active,
      })
    } catch (reason) {
      setError('root.serverError', { message: reason instanceof ApiError ? reason.message : 'Não foi possível salvar a variação. Tente novamente.' })
      return
    }
    await Promise.all([
      queryClient.invalidateQueries({ queryKey: ['product', id] }),
      queryClient.invalidateQueries({ queryKey: ['products', catalogScope()] }),
      queryClient.invalidateQueries({ queryKey: [queryRoots.stock] }),
    ])
    navigate(backTo, { replace: true })
  })

  if (product.isLoading) return <LoadingState label="Carregando produto..."/>
  if (product.isError) return <div className="order-not-found" role="alert"><strong>{product.error instanceof ApiError && product.error.status === 404 ? 'Produto não encontrado' : 'Não foi possível carregar o produto'}</strong><button type="button" onClick={() => void product.refetch()}>Tentar novamente</button><Link to="/catalogo">Voltar ao catálogo</Link></div>
  if (!product.data) return <div className="order-not-found"><strong>Produto não encontrado</strong><Link to="/catalogo">Voltar ao catálogo</Link></div>

  return <form className="product-editor variant-editor page-enter" onSubmit={submit} noValidate>
    <BackLink to={backTo}>Voltar ao produto</BackLink>
    <PageHeading eyebrow="Catálogo" title="Nova variação" description={<>Cadastre uma opção de tamanho, sabor ou apresentação para {product.data.name}.</>}/>
    {errors.root?.serverError && <div className="form-error product-form-error" role="alert">{errors.root.serverError.message}</div>}
    <fieldset disabled={isSubmitting} className="variant-fieldset">
      <div className="product-editor-grid">
        <div className="product-editor-main">
          <section className="catalog-panel"><header><div><span className="panel-kicker">Personalização</span><h2>Dados da variação</h2></div><Layers size={21} /></header>
            <div className="product-form-grid">
              <FormField className="product-field" label="Nome da variação" wide error={errors.name?.message}><input {...register('name')} maxLength={100} placeholder="Ex.: Grande, chocolate ou 500 ml" autoFocus aria-invalid={Boolean(errors.name)} /></FormField>
              <FormField className="product-field" label="SKU" optional error={errors.sku?.message}><div className="input-with-icon"><Tags size={16} /><input {...register('sku')} maxLength={80} placeholder="Ex.: PROD-G" aria-invalid={Boolean(errors.sku)} /></div></FormField>
              <FormField className="product-field" label="Código de barras" optional error={errors.barcode?.message}><div className="input-with-icon"><Barcode size={16} /><input {...register('barcode')} maxLength={80} placeholder="7890000000000" aria-invalid={Boolean(errors.barcode)} /></div></FormField>
              <ToggleField className="toggle-row field-wide" title="Variação ativa" description="Disponibilizar esta opção para venda e novos pedidos." {...register('active')} />
            </div>
          </section>
          <div className="editor-hint"><Layers size={18} /><span>A variação utiliza as configurações do produto. O ajuste é somado ao preço base; use um valor negativo para aplicar um desconto.</span></div>
        </div>
        <aside className="product-editor-side">
          <section className="catalog-panel"><header><div><span className="panel-kicker">Configuração comercial</span><h2>Preço da variação</h2></div></header>
            <FormField className="product-field" label="Ajuste de preço" error={errors.priceAdjustment?.message} hint={<><small>Mantenha 0,00 para usar o preço base.</small></>}><Controller control={control} name="priceAdjustment" render={({ field }) => <MoneyInput className="price-editor cost-price-editor" allowNegative ref={field.ref} name={field.name} onBlur={field.onBlur} value={field.value} onChange={field.onChange} aria-invalid={Boolean(errors.priceAdjustment)}/>}/></FormField>
            <div className="variant-price-preview" aria-live="polite"><span>{name.trim() || 'Nova variação'}</span><div><span>Preço base</span><strong>{money(Number(product.data.basePrice))}</strong></div><div><span>Ajuste</span><strong>{validAdjustment ? money(adjustmentValue) : '—'}</strong></div><div className="variant-total"><span>Preço resultante</span><strong>{validAdjustment ? money(Number(product.data.basePrice) + adjustmentValue) : '—'}</strong></div><small>Prévia com o preço base, sem preços específicos por unidade.</small></div>
            <button className="primary-button" type="submit" disabled={isSubmitting}>{isSubmitting ? <><LoaderCircle size={18} className="spin" /> Salvando variação...</> : <><Layers size={18} /> Salvar variação</>}</button>
            <Link className="back-link variant-cancel" to={backTo}>Cancelar</Link>
          </section>
        </aside>
      </div>
    </fieldset>
  </form>
}
