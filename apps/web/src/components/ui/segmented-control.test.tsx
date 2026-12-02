import { Children, isValidElement, type ReactElement, type ReactNode } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it, vi } from 'vitest'
import { SegmentedControl, type SegmentedOption } from './segmented-control'

type FilterValue = 'all' | 'income' | 'expense'

const OPTIONS: ReadonlyArray<SegmentedOption<FilterValue>> = [
  { value: 'all', label: 'Semua', count: 12 },
  { value: 'income', label: 'Pemasukan', count: 5 },
  { value: 'expense', label: 'Pengeluaran' },
]

describe('SegmentedControl', () => {
  it('renders group variant with aria-pressed and min-h-11 touch targets', () => {
    const html = renderToStaticMarkup(
      <SegmentedControl
        options={OPTIONS}
        value="income"
        onValueChange={() => {}}
        ariaLabel="Filter jenis transaksi"
      />,
    )

    expect(html).toContain('role="group"')
    expect(html).toContain('aria-label="Filter jenis transaksi"')
    expect(html).toContain('min-h-11')
    expect(html).toContain('aria-pressed="true"')
    expect(html).toContain('aria-pressed="false"')
    expect(html).toContain('bg-primary')
  })

  it('renders tabs variant with role="tablist", role="tab", and aria-selected', () => {
    const html = renderToStaticMarkup(
      <SegmentedControl
        options={OPTIONS}
        value="all"
        onValueChange={() => {}}
        ariaLabel="Tab piutang dan utang"
        variant="tabs"
      />,
    )

    expect(html).toContain('role="tablist"')
    expect(html).toContain('role="tab"')
    expect(html).toContain('aria-selected="true"')
    expect(html).toContain('aria-selected="false"')
    expect(html).not.toContain('aria-pressed=')
  })

  it('renders optional count badges when count is provided', () => {
    const html = renderToStaticMarkup(
      <SegmentedControl
        options={OPTIONS}
        value="all"
        onValueChange={() => {}}
        ariaLabel="Filter dengan jumlah"
      />,
    )

    expect(html).toContain('>12<')
    expect(html).toContain('>5<')
    expect(html).toContain('Pengeluaran')
  })

  it('calls onValueChange with option value when a segment button is clicked', () => {
    const onValueChange = vi.fn()
    const tree = SegmentedControl({
      options: OPTIONS,
      value: 'all',
      onValueChange,
      ariaLabel: 'Filter',
    }) as ReactElement<{ children?: ReactNode }>

    const buttons = Children.toArray(tree.props.children).filter((child) =>
      isValidElement<{ onClick?: () => void }>(child),
    )

    expect(buttons).toHaveLength(3)
    const expenseButton = buttons[2] as ReactElement<{ onClick?: () => void }>
    expenseButton.props.onClick?.()

    expect(onValueChange).toHaveBeenCalledWith('expense')
  })
})
