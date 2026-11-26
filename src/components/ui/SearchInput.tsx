import { Search } from 'lucide-react'
import type { ComponentProps } from 'react'

/** Search box used in list filters. Props go to the <input>. */
export function SearchInput({ className = 'order-search', ...input }: ComponentProps<'input'>) {
  return (
    <label className={className}>
      <Search size={17} />
      <input {...input} />
    </label>
  )
}
