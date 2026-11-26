import { Eye, EyeOff } from 'lucide-react'
import { useState, type ComponentProps } from 'react'

/**
 * Password input with a show/hide button. Visibility is internal unless `visible` and
 * `onVisibleChange` are given (e.g. to reveal a confirmation field together).
 */
export function PasswordInput({
  visible,
  onVisibleChange,
  iconSize = 19,
  ...input
}: Omit<ComponentProps<'input'>, 'type'> & { visible?: boolean; onVisibleChange?: (visible: boolean) => void; iconSize?: number }) {
  const [ownVisible, setOwnVisible] = useState(false)
  const shown = visible ?? ownVisible
  const toggle = () => (onVisibleChange ? onVisibleChange(!shown) : setOwnVisible(!shown))
  return (
    <div className="password-field">
      <input type={shown ? 'text' : 'password'} {...input} />
      <button type="button" onClick={toggle} aria-label={shown ? 'Ocultar senha' : 'Mostrar senha'}>
        {shown ? <EyeOff size={iconSize} /> : <Eye size={iconSize} />}
      </button>
    </div>
  )
}
