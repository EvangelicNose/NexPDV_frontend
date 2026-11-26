import type { Product, ProductVariant } from './catalog.types'
import { optionsUnitCents } from './options'

/**
 * Resolves the unit price in cents for a product (and optional variant) at an establishment.
 * Active price-list entries win over the base price; a variant-specific entry beats a general one,
 * and an establishment-specific entry beats a company-wide one. Without a matching entry the price
 * is basePrice + variant priceAdjustment.
 */
export function unitPriceCents(
  product: Product,
  variant: ProductVariant | undefined,
  establishmentId: string | undefined,
  now = Date.now(),
) {
  const prices = product.prices
    .filter(
      (price) =>
        price.active &&
        (!price.establishmentId || price.establishmentId === establishmentId) &&
        (!price.productVariantId || price.productVariantId === variant?.id) &&
        (!price.startsAt || Date.parse(price.startsAt) <= now) &&
        (!price.endsAt || Date.parse(price.endsAt) > now),
    )
    .sort(
      (a, b) =>
        Number(b.productVariantId === variant?.id) - Number(a.productVariantId === variant?.id) ||
        Number(b.establishmentId === establishmentId) - Number(a.establishmentId === establishmentId),
    )
  return Math.round(
    (prices[0]
      ? Number(prices[0].amount)
      : Number(product.basePrice) + Number(variant?.priceAdjustment ?? 0)) * 100,
  )
}

/**
 * Cents for one cart line, split as the server reports it: `base` is unit price × quantity
 * (the order subtotal) and `additions` is the add-ons × quantity. Each part is rounded per line.
 */
export function lineCents(
  product: Product,
  selection: { productVariantId?: string; optionIds: string[]; quantity: number },
  establishmentId: string | undefined,
) {
  const variant = product.variants.find((entry) => entry.id === selection.productVariantId)
  const base = Math.round(unitPriceCents(product, variant, establishmentId) * selection.quantity)
  const additions = Math.round(optionsUnitCents(product, selection.optionIds) * selection.quantity)
  return { base, additions, total: base + additions }
}
