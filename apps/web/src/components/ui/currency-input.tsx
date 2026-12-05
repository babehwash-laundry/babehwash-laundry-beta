import type { ChangeEvent, InputHTMLAttributes, ReactNode } from 'react'
import {
  InputGroup,
  InputGroupAddon,
  InputGroupInput,
  InputGroupText,
} from '@/components/ui/input-group'
import { formatCurrencyInput } from '@/lib/format'
import { cn } from '@/lib/utils'

export type CurrencyInputProps = Omit<InputHTMLAttributes<HTMLInputElement>, 'value' | 'type'> & {
  value: string
  onValueChange: (formattedValue: string) => void
  prefix?: string
  endAddon?: ReactNode
  emptyFallback?: string
}

/** Numeric currency input with automatic Indonesian thousands formatting and Rp prefix. */
export function CurrencyInput({
  value,
  onValueChange,
  prefix = 'Rp',
  endAddon,
  emptyFallback,
  inputMode = 'numeric',
  className,
  onChange,
  ...props
}: CurrencyInputProps) {
  const formatCurrencyChange = (event: ChangeEvent<HTMLInputElement>) => {
    const formatted = formatCurrencyInput(event.target.value)
    const nextValue = formatted === '' && emptyFallback !== undefined ? emptyFallback : formatted
    onValueChange(nextValue)
    onChange?.(event)
  }

  const endAddonNode = endAddon ? (
    <InputGroupAddon align="inline-end">{endAddon}</InputGroupAddon>
  ) : null

  return (
    <InputGroup>
      <InputGroupInput
        inputMode={inputMode}
        value={value}
        className={cn('tabular-nums', className)}
        onChange={formatCurrencyChange}
        {...props}
      />
      <InputGroupAddon align="inline-start">
        <InputGroupText>{prefix}</InputGroupText>
      </InputGroupAddon>
      {endAddonNode}
    </InputGroup>
  )
}
