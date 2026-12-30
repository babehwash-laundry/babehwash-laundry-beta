import {
  Children,
  isValidElement,
  type ChangeEvent,
  type ReactElement,
  type ReactNode,
} from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it, vi } from 'vitest'
import { FormField } from './field'
import { normalizePhoneValue, PhoneInput, stripPhonePrefix } from './phone-input'

type InputChangeHandler = (event: ChangeEvent<HTMLInputElement>) => void

function findInputOnChange(node: ReactNode): InputChangeHandler | undefined {
  if (!isValidElement<{ children?: ReactNode; onChange?: InputChangeHandler }>(node)) {
    return undefined
  }
  if (typeof node.props.onChange === 'function') {
    return node.props.onChange
  }
  const children = Children.toArray(node.props.children)
  for (const child of children) {
    const found = findInputOnChange(child)
    if (found) return found
  }
  return undefined
}

describe('stripPhonePrefix', () => {
  it('strips non-digits, a single leading country code, and leading zeros', () => {
    expect(stripPhonePrefix('6281234567890')).toBe('81234567890')
    expect(stripPhonePrefix('+62 812-3456-7890')).toBe('81234567890')
    expect(stripPhonePrefix('081234567890')).toBe('81234567890')
    expect(stripPhonePrefix('0217901234')).toBe('217901234')
    expect(stripPhonePrefix('62081234567890')).toBe('81234567890')
    expect(stripPhonePrefix('')).toBe('')
    expect(stripPhonePrefix('62')).toBe('')
    expect(stripPhonePrefix('+62')).toBe('')
    expect(stripPhonePrefix('0')).toBe('')
  })

  it('removes the leading country code only once', () => {
    expect(stripPhonePrefix('626281234567890')).toBe('6281234567890')
  })

  it('supports custom countryCode values', () => {
    expect(stripPhonePrefix('+60 12-345 6789', '+60')).toBe('123456789')
    expect(stripPhonePrefix('0123456789', '+60')).toBe('123456789')
    expect(stripPhonePrefix('+1 (415) 555-0100', '+1')).toBe('4155550100')
  })
})

describe('normalizePhoneValue', () => {
  it('prepends country code digits to local digits and avoids emitting bare prefix', () => {
    expect(normalizePhoneValue('+62 812-3456-7890')).toBe('6281234567890')
    expect(normalizePhoneValue('081234567890')).toBe('6281234567890')
    expect(normalizePhoneValue('81234567890')).toBe('6281234567890')
    expect(normalizePhoneValue('6281234567890')).toBe('6281234567890')
    expect(normalizePhoneValue('62081234567890')).toBe('6281234567890')
    expect(normalizePhoneValue('')).toBe('')
    expect(normalizePhoneValue('62')).toBe('')
    expect(normalizePhoneValue('0')).toBe('')
    expect(normalizePhoneValue('+62')).toBe('')
  })

  it('supports custom countryCode values', () => {
    expect(normalizePhoneValue('012-345 6789', '+60')).toBe('60123456789')
    expect(normalizePhoneValue('+60 12-345 6789', '+60')).toBe('60123456789')
    expect(normalizePhoneValue('+60', '+60')).toBe('')
  })
})

describe('PhoneInput', () => {
  it('renders InputGroup with +62 prefix, tel semantics, tabular-nums, and input before addon', () => {
    const html = renderToStaticMarkup(
      <PhoneInput
        id="customer-phone"
        value="6281234567890"
        placeholder="812 3456 7890"
        groupClassName="max-w-sm"
        onValueChange={() => {}}
      />,
    )

    expect(html).toContain('data-slot="input-group"')
    expect(html).toContain('max-w-sm')
    expect(html).toContain('>+62<')
    expect(html).toContain('type="tel"')
    expect(html).toContain('inputMode="tel"')
    expect(html).toContain('autoComplete="tel-national"')
    expect(html).toContain('tabular-nums')
    expect(html).toContain('value="81234567890"')
    expect(html).toContain('placeholder="812 3456 7890"')
    expect(html).toContain('id="customer-phone"')
    expect(html).toContain('data-align="inline-start"')
    expect(html.indexOf('<input')).toBeLessThan(html.indexOf('data-slot="input-group-addon"'))
  })

  it('forwards FormField accessibility attributes to the underlying input', () => {
    const html = renderToStaticMarkup(
      <FormField
        label="Nomor WhatsApp"
        htmlFor="wa-input"
        required
        error="Nomor WhatsApp wajib diisi"
      >
        <PhoneInput value="" onValueChange={() => {}} />
      </FormField>,
    )

    expect(html).toContain('for="wa-input"')
    expect(html).toContain('id="wa-input"')
    expect(html).toContain('aria-required="true"')
    expect(html).toContain('aria-invalid="true"')
    expect(html).toContain('aria-describedby="wa-input-error"')
  })

  it.each([
    ['6281234567890', '81234567890'],
    ['+62 812-3456-7890', '81234567890'],
    ['081234567890', '81234567890'],
    ['0217901234', '217901234'],
    ['62081234567890', '81234567890'],
    ['', ''],
  ])('displays local digits for value %j as %j', (rawValue, expectedDisplay) => {
    const html = renderToStaticMarkup(<PhoneInput value={rawValue} onValueChange={() => {}} />)

    expect(html).toContain(`value="${expectedDisplay}"`)
  })

  it.each(['+62 812-3456-7890', '081234567890', '81234567890', '6281234567890', '62081234567890'])(
    'emits normalized value 6281234567890 for pasted input %j',
    (pasted) => {
      const onValueChange = vi.fn()
      const onChange = vi.fn()
      const element = PhoneInput({ value: '', onValueChange, onChange }) as ReactElement
      const handleChange = findInputOnChange(element)

      expect(handleChange).toBeDefined()
      const event = { target: { value: pasted } } as ChangeEvent<HTMLInputElement>
      handleChange?.(event)

      expect(onValueChange).toHaveBeenCalledWith('6281234567890')
      expect(onChange).toHaveBeenCalledWith(event)
    },
  )

  it.each(['', '62', '0', '+62'])(
    'emits empty string for cleared or prefix-only input %j',
    (raw) => {
      const onValueChange = vi.fn()
      const element = PhoneInput({ value: '6281234567890', onValueChange }) as ReactElement
      const handleChange = findInputOnChange(element)

      handleChange?.({ target: { value: raw } } as ChangeEvent<HTMLInputElement>)

      expect(onValueChange).toHaveBeenCalledWith('')
    },
  )

  it('supports custom countryCode in display and emitted value', () => {
    const html = renderToStaticMarkup(
      <PhoneInput value="60123456789" countryCode="+60" onValueChange={() => {}} />,
    )

    expect(html).toContain('>+60<')
    expect(html).toContain('value="123456789"')

    const onValueChange = vi.fn()
    const element = PhoneInput({ value: '', countryCode: '+60', onValueChange }) as ReactElement
    const handleChange = findInputOnChange(element)

    handleChange?.({ target: { value: '012-345 6789' } } as ChangeEvent<HTMLInputElement>)

    expect(onValueChange).toHaveBeenCalledWith('60123456789')
  })

  it('forwards disabled and placeholder attributes to the input', () => {
    const html = renderToStaticMarkup(
      <PhoneInput value="" disabled placeholder="812 3456 7890" onValueChange={() => {}} />,
    )

    expect(html).toContain('disabled=""')
    expect(html).toContain('placeholder="812 3456 7890"')
  })
})
