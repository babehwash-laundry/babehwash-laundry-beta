import { cn } from '@/lib/utils'

export type SegmentedOption<T extends string> = {
  value: T
  label: string
  count?: number
  ref?: (el: HTMLButtonElement | null) => void
}

export type SegmentedControlProps<T extends string> = {
  options: ReadonlyArray<SegmentedOption<T>>
  value: T
  onValueChange: (value: T) => void
  ariaLabel: string
  variant?: 'group' | 'tabs'
  fullWidthOnMobile?: boolean
  className?: string
}

/** Pill-style segmented control supporting toggle groups and accessible tablists. */
export function SegmentedControl<T extends string>({
  options,
  value,
  onValueChange,
  ariaLabel,
  variant = 'group',
  fullWidthOnMobile = false,
  className,
}: SegmentedControlProps<T>) {
  const isTabs = variant === 'tabs'

  return (
    <div
      role={isTabs ? 'tablist' : 'group'}
      aria-label={ariaLabel}
      className={cn(
        'inline-flex flex-wrap items-center gap-1 rounded-full bg-muted/80 p-1 ring-1 ring-border',
        fullWidthOnMobile ? 'w-full sm:w-auto' : undefined,
        className,
      )}
    >
      {options.map((option) => {
        const isActive = option.value === value
        const countBadge =
          option.count !== undefined ? (
            <span
              className={cn(
                'rounded-full px-1.5 py-0.5 text-sm tabular-nums',
                isActive ? 'bg-black/15 dark:bg-black/20' : 'bg-background/80 text-foreground',
              )}
            >
              {option.count}
            </span>
          ) : null

        return (
          <button
            key={option.value}
            ref={option.ref}
            type="button"
            role={isTabs ? 'tab' : undefined}
            aria-selected={isTabs ? isActive : undefined}
            aria-pressed={!isTabs ? isActive : undefined}
            onClick={() => onValueChange(option.value)}
            className={cn(
              'inline-flex min-h-11 cursor-pointer items-center justify-center gap-1.5 rounded-full px-3.5 py-2 text-sm font-semibold whitespace-nowrap transition-colors focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none',
              fullWidthOnMobile ? 'flex-1 sm:flex-initial' : undefined,
              isActive
                ? 'bg-primary text-primary-foreground shadow-xs'
                : 'text-muted-foreground hover:text-foreground',
            )}
          >
            <span>{option.label}</span>
            {countBadge}
          </button>
        )
      })}
    </div>
  )
}
