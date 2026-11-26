import type { CatalogOption, OptionGroup, Product } from './catalog.types'

/** Option choice as accepted by the orders and quick-sale endpoints. */
export type OrderItemOptionInput = { optionId: string; quantity: number }

/** Active option groups of a product, each with only its active options, in display order. */
export function selectableOptionGroups(product: Product): OptionGroup[] {
  // Tolerate payloads without the field (older cached catalogs) instead of crashing the order screen.
  return (product.optionGroups ?? [])
    .filter((group) => group.active)
    .map((group) => ({
      ...group,
      options: group.options
        .filter((option) => option.active)
        .sort((a, b) => a.sortOrder - b.sortOrder || a.name.localeCompare(b.name, 'pt-BR')),
    }))
}

/** Minimum number of choices the server enforces for a group. */
export const minimumSelections = (group: Pick<OptionGroup, 'minSelections' | 'required'>) =>
  Math.max(group.minSelections, group.required ? 1 : 0)

/** True when the product cannot be sold without choosing add-ons. */
export const requiresOptionChoice = (product: Product) =>
  selectableOptionGroups(product).some((group) => minimumSelections(group) > 0)

/** Mirrors the server rules: each active group needs between its minimum and maximum distinct choices. */
export function optionSelectionError(product: Product, optionIds: string[]): string | null {
  const groups = selectableOptionGroups(product)
  const available = new Set(groups.flatMap((group) => group.options.map((option) => option.id)))
  if (optionIds.some((id) => !available.has(id)))
    return 'Uma das opções escolhidas não está mais disponível. Revise os adicionais.'
  for (const group of groups) {
    const count = group.options.filter((option) => optionIds.includes(option.id)).length
    const minimum = minimumSelections(group)
    if (count < minimum)
      return minimum === 1
        ? `Escolha uma opção em ${group.name}.`
        : `Escolha pelo menos ${minimum} opções em ${group.name}.`
    if (count > group.maxSelections)
      return group.maxSelections === 1
        ? `Escolha apenas uma opção em ${group.name}.`
        : `Escolha no máximo ${group.maxSelections} opções em ${group.name}.`
  }
  return null
}

/** The chosen options, in display order. */
export function selectedOptions(product: Product, optionIds: string[]): CatalogOption[] {
  return selectableOptionGroups(product).flatMap((group) =>
    group.options.filter((option) => optionIds.includes(option.id)),
  )
}

/** Add-on cost in cents for one unit of the item (each option chosen once). */
export const optionsUnitCents = (product: Product, optionIds: string[]) =>
  selectedOptions(product, optionIds).reduce(
    (sum, option) => sum + Math.round(Number(option.price) * 100),
    0,
  )

export const toOptionInputs = (optionIds: string[]): OrderItemOptionInput[] =>
  optionIds.map((optionId) => ({ optionId, quantity: 1 }))

/** True when the product must be configured (variant or add-ons) before it goes to the cart. */
export const needsConfiguration = (product: Product) =>
  product.variants.some((variant) => variant.active) ||
  selectableOptionGroups(product).some((group) => group.options.length > 0)
