import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it } from 'vitest'
import { Switch } from './switch'

describe('Switch', () => {
  it('renders unchecked default switch with base-ui data slots and aria attributes', () => {
    const html = renderToStaticMarkup(<Switch aria-label="Status aktif" />)

    expect(html).toContain('data-slot="switch"')
    expect(html).toContain('data-slot="switch-thumb"')
    expect(html).toContain('data-size="default"')
    expect(html).toContain('role="switch"')
    expect(html).toContain('aria-checked="false"')
    expect(html).toContain('data-unchecked')
    expect(html).toContain('aria-label="Status aktif"')
    expect(html).toContain('cursor-pointer')
    expect(html).toContain('focus-visible:ring-ring')
  })

  it('renders checked switch with aria-checked="true" and data-checked', () => {
    const html = renderToStaticMarkup(<Switch checked onCheckedChange={() => {}} />)

    expect(html).toContain('aria-checked="true"')
    expect(html).toContain('data-checked')
    expect(html).toContain('data-checked:bg-primary')
  })

  it('renders small size variant with data-size="sm"', () => {
    const html = renderToStaticMarkup(<Switch size="sm" />)

    expect(html).toContain('data-size="sm"')
    expect(html).toContain('data-[size=sm]:h-4')
    expect(html).toContain('data-[size=sm]:w-7')
  })

  it('renders disabled switch with disabled state attributes and styling', () => {
    const html = renderToStaticMarkup(<Switch disabled />)

    expect(html).toContain('aria-disabled="true"')
    expect(html).toContain('data-disabled')
    expect(html).toContain('data-disabled:cursor-not-allowed')
    expect(html).toContain('data-disabled:opacity-50')
  })

  it('renders aria-invalid styling when marked invalid', () => {
    const html = renderToStaticMarkup(<Switch aria-invalid />)

    expect(html).toContain('aria-invalid="true"')
    expect(html).toContain('aria-invalid:border-destructive')
  })
})
