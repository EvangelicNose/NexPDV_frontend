import { PackageSearch, Plus } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { ModalHeader } from '../../components/ui/Modal'
import type { Product } from './catalog.types'
import { minimumSelections, optionSelectionError, selectableOptionGroups } from './options'
import { lineCents, unitPriceCents } from './pricing'
import '../orders/order-catalog.css'

/** What the person chose for one cart line. Quantity stays as typed ("1,5") until saved. */
export type ItemSelection = { productVariantId: string; quantity: string; notes: string; optionIds: string[] }

const money = (cents: number) => new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' }).format(cents / 100)
const QUANTITY = /^\d{1,8}([.,]\d{1,3})?$/

function optionRule(minimum: number, maximum: number) {
  const options = (count: number) => `${count} ${count === 1 ? 'opção' : 'opções'}`
  if (minimum === 0) return `Opcional · até ${options(maximum)}`
  if (minimum === maximum) return `Obrigatório · escolha ${options(minimum)}`
  return `Obrigatório · escolha de ${minimum} a ${options(maximum)}`
}

/**
 * Configures one cart line: variant, add-ons (respecting each group's min/max), quantity and an
 * optional note. Validates with the same rules as the server before calling `onSave`.
 */
export function ProductItemModal({
  product,
  establishmentId,
  initial,
  editing = false,
  showNotes = true,
  addLabel = 'Adicionar ao pedido',
  onSave,
  onClose,
}: {
  product: Product
  establishmentId: string | undefined
  initial?: Partial<ItemSelection>
  editing?: boolean
  showNotes?: boolean
  addLabel?: string
  onSave: (selection: ItemSelection) => void
  onClose: () => void
}) {
  const dialog = useRef<HTMLElement>(null)
  const [draft, setDraft] = useState<ItemSelection>({ productVariantId: '', quantity: '1', notes: '', optionIds: [], ...initial })
  const [error, setError] = useState('')
  const variants = product.variants.filter((variant) => variant.active)
  const groups = selectableOptionGroups(product).filter((group) => group.options.length)
  const change = (patch: Partial<ItemSelection>) => {
    setDraft((current) => ({ ...current, ...patch }))
    setError('')
  }

  // Focus the first control, keep Tab inside the dialog, lock page scroll, restore focus on close.
  useEffect(() => {
    const node = dialog.current
    const previousFocus = document.activeElement as HTMLElement | null
    const focusable = () =>
      Array.from(node?.querySelectorAll<HTMLElement>('button:not(:disabled), input:not(:disabled), select:not(:disabled), textarea:not(:disabled), [tabindex="0"]') ?? [])
    ;(node?.querySelector<HTMLElement>('select:not(:disabled), input:not(:disabled)') ?? focusable()[0])?.focus()
    const trapFocus = (event: KeyboardEvent) => {
      if (event.key !== 'Tab') return
      const elements = focusable()
      const first = elements[0]
      const last = elements[elements.length - 1]
      if (event.shiftKey && document.activeElement === first) {
        event.preventDefault()
        last?.focus()
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault()
        first?.focus()
      }
    }
    node?.addEventListener('keydown', trapFocus)
    const previousOverflow = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    return () => {
      node?.removeEventListener('keydown', trapFocus)
      document.body.style.overflow = previousOverflow
      previousFocus?.focus()
    }
  }, [])

  const toggleOption = (groupOptionIds: string[], optionId: string, maxSelections: number) => {
    setDraft((current) => {
      if (current.optionIds.includes(optionId)) return { ...current, optionIds: current.optionIds.filter((id) => id !== optionId) }
      // In single-choice groups, picking another option replaces the previous one.
      const kept = maxSelections === 1 ? current.optionIds.filter((id) => !groupOptionIds.includes(id)) : current.optionIds
      return { ...current, optionIds: [...kept, optionId] }
    })
    setError('')
  }

  const save = () => {
    if (variants.length && !variants.some((variant) => variant.id === draft.productVariantId)) {
      setError('Selecione uma variação disponível.')
      return
    }
    const quantity = draft.quantity.trim()
    if (!QUANTITY.test(quantity) || Number(quantity.replace(',', '.')) <= 0) {
      setError('Informe uma quantidade válida e maior que zero.')
      return
    }
    const optionError = optionSelectionError(product, draft.optionIds)
    if (optionError) {
      setError(optionError)
      return
    }
    onSave({ ...draft, quantity, notes: draft.notes.trim() })
  }

  const validQuantity = QUANTITY.test(draft.quantity.trim())
  const total = validQuantity
    ? lineCents(product, { productVariantId: draft.productVariantId, optionIds: draft.optionIds, quantity: Number(draft.quantity.trim().replace(',', '.')) }, establishmentId).total
    : null

  return (
    <div className="product-picker-backdrop" role="presentation" onMouseDown={onClose}>
      <section
        ref={dialog}
        className="product-picker-modal"
        role="dialog"
        aria-modal="true"
        aria-labelledby="product-picker-title"
        onKeyDown={(event) => {
          if (event.key === 'Escape') onClose()
        }}
        onMouseDown={(event) => event.stopPropagation()}
      >
        <ModalHeader
          icon={PackageSearch}
          iconSize={21}
          titleId="product-picker-title"
          title={editing ? 'Editar item do carrinho' : 'Configurar item'}
          description="Configure os detalhes deste item antes de adicionar ao carrinho."
          onClose={onClose}
        />
        <div className="product-picker-body">
          <div className="order-selected-product">
            <strong>{product.name}</strong>
            <span>{money(unitPriceCents(product, undefined, establishmentId))} · preço base</span>
          </div>
          <div className="product-picker-fields">
            <label className="builder-field">
              Variação
              <select value={draft.productVariantId} disabled={!variants.length} onChange={(event) => change({ productVariantId: event.target.value })}>
                <option value="">{variants.length ? 'Selecione uma variação' : 'Padrão'}</option>
                {variants.map((variant) => (
                  <option value={variant.id} key={variant.id}>
                    {variant.name} · {money(unitPriceCents(product, variant, establishmentId))}
                  </option>
                ))}
              </select>
            </label>
            {showNotes && (
              <label className="builder-field product-picker-notes">
                Observação <small>Opcional</small>
                <input value={draft.notes} maxLength={500} onChange={(event) => change({ notes: event.target.value })} placeholder="Ex.: sem cebola" />
              </label>
            )}
            <label className="builder-field">
              Quantidade
              <input value={draft.quantity} inputMode="decimal" onChange={(event) => change({ quantity: event.target.value })} />
            </label>
          </div>
          {groups.map((group) => {
            const minimum = minimumSelections(group)
            const groupOptionIds = group.options.map((option) => option.id)
            const chosen = group.options.filter((option) => draft.optionIds.includes(option.id)).length
            // A required single choice behaves as radio buttons; anything else can be unchecked.
            const radio = minimum === 1 && group.maxSelections === 1
            return (
              <fieldset className="product-picker-options" key={group.id}>
                <legend>
                  {group.name}
                  <small>{optionRule(minimum, group.maxSelections)}</small>
                </legend>
                {group.options.map((option) => {
                  const checked = draft.optionIds.includes(option.id)
                  return (
                    <label key={option.id} className={checked ? 'selected' : ''}>
                      <input
                        type={radio ? 'radio' : 'checkbox'}
                        name={`option-group-${group.id}`}
                        checked={checked}
                        disabled={!checked && group.maxSelections > 1 && chosen >= group.maxSelections}
                        onChange={() => toggleOption(groupOptionIds, option.id, group.maxSelections)}
                      />
                      <span>{option.name}</span>
                      <strong>{Number(option.price) > 0 ? `+ ${money(Math.round(Number(option.price) * 100))}` : 'Sem acréscimo'}</strong>
                    </label>
                  )
                })}
              </fieldset>
            )
          })}
          <div className="product-picker-line-total">
            <span>Total do item</span>
            <strong>{total === null ? '—' : money(total)}</strong>
          </div>
          {error && (
            <div className="form-error" role="alert">
              {error}
            </div>
          )}
        </div>
        <footer>
          <button type="button" className="secondary-button" onClick={onClose}>
            Cancelar
          </button>
          <button type="button" className="primary-button" onClick={save}>
            <Plus size={17} /> {editing ? 'Salvar alterações' : addLabel}
          </button>
        </footer>
      </section>
    </div>
  )
}
