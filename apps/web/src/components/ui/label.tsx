import type { LabelHTMLAttributes } from 'react'
import { cn } from '@/lib/utils'

export type LabelProps = LabelHTMLAttributes<HTMLLabelElement> & {
  required?: boolean
}

export function Label({ className, required, children, ...props }: LabelProps) {
  const requiredIndicator = required ? (
    <span className="ml-0.5 text-destructive" aria-hidden="true">
      *
    </span>
  ) : null

  return (
    <label
      className={cn(
        'text-sm leading-5 font-semibold text-foreground peer-disabled:cursor-not-allowed peer-disabled:opacity-60',
        className,
      )}
      {...props}
    >
      {children}
      {requiredIndicator}
    </label>
  )
}
