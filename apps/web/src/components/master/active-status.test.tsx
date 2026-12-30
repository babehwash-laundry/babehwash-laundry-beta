import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it } from 'vitest'
import { ActiveStatus, ActiveStatusField, ActiveStatusToggle } from './active-status'

describe('ActiveStatus', () => {
  it('renders read-only active and inactive badges', () => {
    const activeHtml = renderToStaticMarkup(<ActiveStatus active />)
    const inactiveHtml = renderToStaticMarkup(<ActiveStatus active={false} />)

    expect(activeHtml).toContain('Aktif')
    expect(activeHtml).toContain('bg-income-soft')
    expect(inactiveHtml).toContain('Nonaktif')
    expect(inactiveHtml).toContain('bg-muted')
  })
})

describe('ActiveStatusToggle', () => {
  it('renders active toggle with label and aria-label', () => {
    const html = renderToStaticMarkup(
      <ActiveStatusToggle active ariaLabel="Ubah status Cuci Kering" onCheckedChange={() => {}} />,
    )

    expect(html).toContain('data-slot="active-status-toggle"')
    expect(html).toContain('data-slot="switch"')
    expect(html).toContain('data-size="sm"')
    expect(html).toContain('aria-label="Ubah status Cuci Kering"')
    expect(html).toContain('aria-checked="true"')
    expect(html).toContain('Aktif')
    expect(html).toContain('text-income')
    expect(html).toContain('min-h-11')
  })

  it('renders inactive toggle and supports hiding the label', () => {
    const withLabel = renderToStaticMarkup(
      <ActiveStatusToggle
        active={false}
        ariaLabel="Ubah status Setrika"
        onCheckedChange={() => {}}
      />,
    )
    const withoutLabel = renderToStaticMarkup(
      <ActiveStatusToggle
        active={false}
        ariaLabel="Ubah status Setrika"
        showLabel={false}
        onCheckedChange={() => {}}
      />,
    )

    expect(withLabel).toContain('aria-checked="false"')
    expect(withLabel).toContain('Nonaktif')
    expect(withLabel).toContain('text-muted-foreground')
    expect(withoutLabel).not.toContain('Nonaktif')
  })

  it('disables switch and sets aria-busy when pending or disabled', () => {
    const pendingHtml = renderToStaticMarkup(
      <ActiveStatusToggle
        active
        pending
        ariaLabel="Ubah status Layanan"
        onCheckedChange={() => {}}
      />,
    )
    const disabledHtml = renderToStaticMarkup(
      <ActiveStatusToggle
        active
        disabled
        ariaLabel="Ubah status Layanan"
        onCheckedChange={() => {}}
      />,
    )

    expect(pendingHtml).toContain('aria-busy="true"')
    expect(pendingHtml).toContain('aria-disabled="true"')
    expect(disabledHtml).toContain('aria-disabled="true"')
    expect(disabledHtml).not.toContain('aria-busy=')
  })
})

describe('ActiveStatusField', () => {
  it('wires label htmlFor to switch id and renders description', () => {
    const html = renderToStaticMarkup(
      <ActiveStatusField
        id="service-active"
        label="Layanan aktif"
        description="Tampilkan layanan ini pada kasir POS."
        checked
        onCheckedChange={() => {}}
      />,
    )

    expect(html).toContain('data-slot="active-status-field"')
    expect(html).toContain('for="service-active"')
    expect(html).toContain('id="service-active"')
    expect(html).toContain('Layanan aktif')
    expect(html).toContain('Tampilkan layanan ini pada kasir POS.')
    expect(html).toContain('aria-checked="true"')
    expect(html).toContain('rounded-xl')
  })

  it('generates an id when omitted and propagates disabled state', () => {
    const html = renderToStaticMarkup(
      <ActiveStatusField
        label="Pelanggan aktif"
        checked={false}
        disabled
        onCheckedChange={() => {}}
      />,
    )

    const forMatch = html.match(/for="([^"]+)"/)
    expect(forMatch).not.toBeNull()
    expect(html).toContain(`id="${forMatch?.[1]}"`)
    expect(html).toContain('aria-checked="false"')
    expect(html).toContain('aria-disabled="true"')
  })
})
