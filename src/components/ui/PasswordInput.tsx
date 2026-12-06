import { Eye, EyeOff } from 'lucide-react'
import { useState, type ComponentProps } from 'react'

/**
 * Password input with a show/hide button. Visibility is internal unless `visible` and
 * `onVisibleChange` are given (e.g. to reveal a confirmation field together).
 * `className` goes to the input; `wrapperClassName` and `buttonClassName` style the
 * surrounding `.password-field` and the toggle button.
 */
export function PasswordInput({
  visible,
  onVisibleChange,
  iconSize = 19,
  wrapperClassName,
  buttonClassName,
  ...input
}: Omit<ComponentProps<'input'>, 'type'> & {
  visible?: boolean
  onVisibleChange?: (visible: boolean) => void
  iconSize?: number
  wrapperClassName?: string
  buttonClassName?: string
}) {
  const [ownVisible, setOwnVisible] = useState(false)
  const shown = visible ?? ownVisible
  const toggle = () => (onVisibleChange ? onVisibleChange(!shown) : setOwnVisible(!shown))
  return (
    <div className={wrapperClassName ? `password-field ${wrapperClassName}` : 'password-field'}>
      <input type={shown ? 'text' : 'password'} {...input} />
      <button type="button" className={buttonClassName} onClick={toggle} aria-label={shown ? 'Ocultar senha' : 'Mostrar senha'}>
        {shown ? <EyeOff size={iconSize} /> : <Eye size={iconSize} />}
      </button>
    </div>
  )
}
