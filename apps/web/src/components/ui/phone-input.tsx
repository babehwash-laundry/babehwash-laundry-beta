import type { ChangeEvent, InputHTMLAttributes } from 'react'
import {
  InputGroup,
  InputGroupAddon,
  InputGroupInput,
  InputGroupText,
} from '@/components/ui/input-group'
import { cn } from '@/lib/utils'

const DEFAULT_COUNTRY_CODE = '+62'

/** Strips non-digits, a single leading country code, and leading zeros for display. */
export function stripPhonePrefix(raw: string, countryCode = DEFAULT_COUNTRY_CODE): string {
  let digits = raw.replace(/\D/g, '')
  const codeDigits = countryCode.replace(/\D/g, '')
  if (codeDigits && digits.startsWith(codeDigits)) {
    digits = digits.slice(codeDigits.length)
  }
  return digits.replace(/^0+/, '')
}

/** Normalizes user input into country-code-prefixed digits, returning '' when empty. */
export function normalizePhoneValue(raw: string, countryCode = DEFAULT_COUNTRY_CODE): string {
  const local = stripPhonePrefix(raw, countryCode)
  if (!local) return ''
  const codeDigits = countryCode.replace(/\D/g, '')
  return `${codeDigits}${local}`
}

export type PhoneInputProps = Omit<
  InputHTMLAttributes<HTMLInputElement>,
  'value' | 'type' | 'prefix'
> & {
  value: string
  onValueChange: (normalizedValue: string) => void
  countryCode?: string
  groupClassName?: string
}

/** Indonesian phone input displaying local digits with a fixed country-code prefix. */
export function PhoneInput({
  value,
  onValueChange,
  countryCode = DEFAULT_COUNTRY_CODE,
  groupClassName,
  inputMode = 'tel',
  autoComplete = 'tel-national',
  className,
  onChange,
  ...props
}: PhoneInputProps) {
  const handleChange = (event: ChangeEvent<HTMLInputElement>) => {
    onValueChange(normalizePhoneValue(event.target.value, countryCode))
    onChange?.(event)
  }

  return (
    <InputGroup className={groupClassName}>
      <InputGroupInput
        type="tel"
        inputMode={inputMode}
        autoComplete={autoComplete}
        value={stripPhonePrefix(value, countryCode)}
        className={cn('tabular-nums', className)}
        onChange={handleChange}
        {...props}
      />
      <InputGroupAddon align="inline-start">
        <InputGroupText>{countryCode}</InputGroupText>
      </InputGroupAddon>
    </InputGroup>
  )
}
