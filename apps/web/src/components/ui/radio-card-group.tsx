import type { LucideIcon } from 'lucide-react'
import { useId } from 'react'
import { RadioGroup, RadioGroupItem } from '@/components/ui/radio-group'
import { cn } from '@/lib/utils'

export type RadioCardOption<T extends string = string> = {
  value: T
  label: string
  description: string
  icon: LucideIcon
  iconClassName: string
  activeClassName: string
}

export type RadioCardGroupProps<T extends string = string> = {
  options: readonly RadioCardOption<T>[]
  value: T
  onValueChange: (value: T) => void
  id?: string
  name?: string
  disabled?: boolean
  className?: string
  'aria-label'?: string
  'aria-invalid'?: boolean
  'aria-describedby'?: string
  'aria-required'?: boolean
}

/**
 * Responsive radio card selector with icon, title, and description per option.
 */
export function RadioCardGroup<T extends string = string>({
  options,
  value,
  onValueChange,
  id,
  name,
  disabled = false,
  className,
  'aria-label': ariaLabel,
  'aria-invalid': ariaInvalid,
  'aria-describedby': ariaDescribedBy,
  'aria-required': ariaRequired,
}: RadioCardGroupProps<T>) {
  const generatedId = useId()
  const groupId = id ?? generatedId

  return (
    <RadioGroup
      id={groupId}
      name={name}
      value={value}
      disabled={disabled}
      aria-label={ariaLabel}
      aria-invalid={ariaInvalid}
      aria-describedby={ariaDescribedBy}
      aria-required={ariaRequired}
      className={cn('grid grid-cols-1 gap-3 sm:grid-cols-2', className)}
      onValueChange={(nextValue) => onValueChange(nextValue as T)}
    >
      {options.map((option) => {
        const OptionIcon = option.icon
        const itemId = `${groupId}-${option.value}`

        return (
          <label
            key={option.value}
            htmlFor={itemId}
            className={cn(
              'flex cursor-pointer items-center justify-between gap-3 rounded-tactile border border-input bg-card px-3.5 py-3 transition-colors hover:border-foreground/35',
              option.activeClassName,
              disabled && 'cursor-not-allowed opacity-60',
            )}
          >
            <div className="flex min-w-0 items-center gap-3">
              <span
                className={cn(
                  'flex size-9 shrink-0 items-center justify-center rounded-4xl',
                  option.iconClassName,
                )}
              >
                <OptionIcon className="size-4" aria-hidden="true" />
              </span>
              <div className="min-w-0">
                <span className="block text-sm leading-tight font-semibold text-foreground">
                  {option.label}
                </span>
                <span className="mt-0.5 block truncate text-sm text-muted-foreground">
                  {option.description}
                </span>
              </div>
            </div>
            <RadioGroupItem id={itemId} value={option.value} disabled={disabled} />
          </label>
        )
      })}
    </RadioGroup>
  )
}
