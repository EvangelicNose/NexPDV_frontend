// Money helpers. Amounts are handled in integer cents in the UI and sent to the API as decimal strings ("41.50").

const brl = new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' })
const amount = new Intl.NumberFormat('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })

/** 4150 → "R$ 41,50" */
export const formatCents = (cents: number) => brl.format(cents / 100)

/** 4150 → "41,50" (no currency symbol, for inputs that show "R$" beside the field). */
export const formatCentsAmount = (cents: number) => amount.format(cents / 100)

/** 4150 → "41.50", built from the integer so no floating point rounding reaches the API. */
export function centsToDecimal(cents: number) {
  const sign = cents < 0 ? '-' : ''
  const absolute = Math.abs(Math.trunc(cents))
  return `${sign}${Math.floor(absolute / 100)}.${String(absolute % 100).padStart(2, '0')}`
}

/** API decimal ("41.50", 41.5) → 4150. Empty values become null. */
export function decimalToCents(value: string | number | null | undefined) {
  if (value === null || value === undefined || value === '') return null
  const parsed = Math.round(Number(value) * 100)
  return Number.isFinite(parsed) ? parsed : null
}

/**
 * Reads an amount typed or pasted by a person: "R$ 1.234,56", "1234,5", "41.50", "-3,00".
 * Returns cents, or null when the text is not an amount with up to two decimal places.
 */
export function parseMoneyText(text: string) {
  const compact = text.replace(/R\$|\s/g, '')
  const negative = compact.startsWith('-')
  const unsigned = compact.replace(/^[-+]/, '')
  const normalized = unsigned.includes(',')
    ? unsigned.replace(/\./g, '').replace(',', '.')
    : /^\d{1,3}(\.\d{3})+$/.test(unsigned) ? unsigned.replace(/\./g, '') : unsigned
  const match = /^(\d+)(?:\.(\d{1,2}))?$/.exec(normalized)
  if (!match) return null
  const cents = Number(match[1]) * 100 + Number((match[2] ?? '').padEnd(2, '0'))
  if (!Number.isSafeInteger(cents)) return null
  return negative ? -cents : cents
}
