import { SearchIcon } from 'lucide-react'
import { Input, type InputProps } from '@/components/ui/input'
import { cn } from '@/lib/utils'

export type SearchInputProps = Omit<InputProps, 'type'> & {
  containerClassName?: string
}

/** Search input with leading search icon and standardized spacing. */
export function SearchInput({ containerClassName, className, ...props }: SearchInputProps) {
  return (
    <div className={cn('relative w-full min-w-0', containerClassName)}>
      <SearchIcon
        aria-hidden="true"
        className="pointer-events-none absolute top-1/2 left-3.5 size-4 -translate-y-1/2 text-muted-foreground"
      />
      <Input type="search" className={cn('pl-10', className)} {...props} />
    </div>
  )
}
