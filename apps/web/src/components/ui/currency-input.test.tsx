import {
  Children,
  isValidElement,
  type ChangeEvent,
  type ReactElement,
  type ReactNode,
} from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it, vi } from 'vitest'
import { CurrencyInput } from './currency-input'
import { FormField } from './field'
import { InputGroupButton } from './input-group'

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

describe('CurrencyInput', () => {
  it('renders InputGroup with Rp prefix, numeric inputMode, and tabular-nums', () => {
    const html = renderToStaticMarkup(
      <CurrencyInput
        id="tx-amount"
        value="1.250.000"
        placeholder="Contoh: 150.000"
        onValueChange={() => {}}
      />,
    )

    expect(html).toContain('data-slot="input-group"')
    expect(html).toContain('>Rp<')
    expect(html).toContain('inputMode="numeric"')
    expect(html).toContain('tabular-nums')
    expect(html).toContain('value="1.250.000"')
    expect(html).toContain('id="tx-amount"')
  })

  it('forwards FormField accessibility attributes to the underlying input', () => {
    const html = renderToStaticMarkup(
      <FormField label="Nominal" htmlFor="nominal-input" required error="Nominal wajib diisi">
        <CurrencyInput value="" onValueChange={() => {}} />
      </FormField>,
    )

    expect(html).toContain('for="nominal-input"')
    expect(html).toContain('id="nominal-input"')
    expect(html).toContain('aria-required="true"')
    expect(html).toContain('aria-invalid="true"')
    expect(html).toContain('aria-describedby="nominal-input-error"')
  })

  it('renders optional endAddon inside inline-end InputGroupAddon', () => {
    const html = renderToStaticMarkup(
      <CurrencyInput
        value="500.000"
        onValueChange={() => {}}
        endAddon={
          <InputGroupButton variant="secondary" size="sm">
            Lunas penuh
          </InputGroupButton>
        }
      />,
    )

    expect(html).toContain('data-align="inline-end"')
    expect(html).toContain('Lunas penuh')
  })

  it('formats typed input via formatCurrencyInput and calls onValueChange', () => {
    const onValueChange = vi.fn()
    const element = CurrencyInput({ value: '', onValueChange }) as ReactElement
    const handleChange = findInputOnChange(element)

    expect(handleChange).toBeDefined()
    handleChange?.({ target: { value: '1250000abc' } } as ChangeEvent<HTMLInputElement>)

    expect(onValueChange).toHaveBeenCalledWith('1.250.000')
  })

  it('uses emptyFallback when input becomes empty', () => {
    const onValueChange = vi.fn()
    const element = CurrencyInput({
      value: '100',
      emptyFallback: '0',
      onValueChange,
    }) as ReactElement
    const handleChange = findInputOnChange(element)

    handleChange?.({ target: { value: '' } } as ChangeEvent<HTMLInputElement>)

    expect(onValueChange).toHaveBeenCalledWith('0')
  })
})
