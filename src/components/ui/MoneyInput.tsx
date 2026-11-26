import { useLayoutEffect, useRef, useState, type ComponentProps } from 'react'
import { formatCentsAmount, parseMoneyText } from '../../lib/money'

// 12 digits = R$ 9.999.999.999,99, the largest amount the API's decimal columns hold.
const MAX_DIGITS = 12

type MoneyInputProps = Omit<ComponentProps<'input'>, 'value' | 'defaultValue' | 'onChange' | 'type'> & {
  /** Wrapper class of the module ("money-input" by default; "checkout-money", "price-editor"...). */
  className?: string
  /** Amount in cents. null shows an empty field. */
  value: number | null | undefined
  /** Receives the amount in cents, or null when the field is emptied. */
  onChange: (cents: number | null) => void
  /** Lets the amount go below zero: typing "-" makes it negative, deleting the "-" makes it positive. */
  allowNegative?: boolean
}

/**
 * Currency input for BRL. Shows the amount as "R$ 1.234,56" and works in cents: digits enter from
 * the right like a card machine (typing 4, 1, 5, 0 gives 41,50). Pasted amounts such as "41,5" are
 * read as written. Other props, including `ref` and react-hook-form's `field.onBlur`, go to the <input>.
 */
export function MoneyInput({ className = 'money-input', value, onChange, allowNegative = false, ref, onPaste, ...input }: MoneyInputProps) {
  const inner = useRef<HTMLInputElement | null>(null)
  // A lone "-" typed before any digit: the amount is still zero, but the next digit is negative.
  const [pendingMinus, setPendingMinus] = useState(false)
  const showMinus = pendingMinus && !value
  const text = value === null || value === undefined ? (showMinus ? '-' : '') : `${showMinus ? '-' : ''}${formatCentsAmount(value)}`

  // Digits always enter at the end, so keep the caret there after each change.
  useLayoutEffect(() => {
    const node = inner.current
    if (node && node.ownerDocument.activeElement === node) node.setSelectionRange(node.value.length, node.value.length)
  }, [text])

  const setRef = (node: HTMLInputElement | null) => {
    inner.current = node
    if (typeof ref === 'function') ref(node)
    else if (ref) ref.current = node
  }

  const change = (raw: string) => {
    const digits = raw.replace(/\D/g, '').replace(/^0+/, '')
    if (digits.length > MAX_DIGITS) return
    const negative = allowNegative && raw.includes('-')
    const cents = Number(digits || 0)
    // Erasing down to nothing clears the field instead of leaving "0,00".
    if (cents === 0 && raw.length < text.length && !(negative && raw === '-')) {
      setPendingMinus(false)
      onChange(null)
      return
    }
    setPendingMinus(negative && cents === 0)
    onChange(negative && cents ? -cents : cents)
  }

  return (
    <div className={className}>
      <span>R$</span>
      <input
        ref={setRef}
        type="text"
        inputMode={allowNegative ? 'text' : 'numeric'}
        autoComplete="off"
        placeholder="0,00"
        {...input}
        value={text}
        onChange={(event) => change(event.target.value)}
        onPaste={(event) => {
          onPaste?.(event)
          if (event.defaultPrevented) return
          const cents = parseMoneyText(event.clipboardData.getData('text'))
          if (cents === null || (cents < 0 && !allowNegative) || String(Math.abs(cents)).length > MAX_DIGITS) return
          event.preventDefault()
          setPendingMinus(false)
          onChange(cents)
        }}
      />
    </div>
  )
}
