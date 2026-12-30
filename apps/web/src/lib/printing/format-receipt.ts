import { formatCurrency, formatShortDate } from '@/lib/format'
import type { ProductionLabelData, ReceiptPrintData, ThermalPaperWidth } from './types'

/** Character columns for common ESC/POS Font A widths. */
export function charsPerLine(width: ThermalPaperWidth): number {
  return width === 58 ? 32 : 48
}

function padRight(value: string, width: number): string {
  if (value.length >= width) return value.slice(0, width)
  return value + ' '.repeat(width - value.length)
}

/** Left/right justified pair that fits a thermal column width. */
export function formatColumns(left: string, right: string, width: number): string {
  const gap = 1
  const maxLeft = Math.max(1, width - right.length - gap)
  const trimmedLeft = left.length > maxLeft ? left.slice(0, maxLeft) : left
  const spaces = Math.max(gap, width - trimmedLeft.length - right.length)
  return `${trimmedLeft}${' '.repeat(spaces)}${right}`
}

function dashLine(width: number): string {
  return '-'.repeat(width)
}

function formatQuantity(quantity: number, pricingUnit?: string | null): string {
  const rounded =
    Number.isInteger(quantity) || Math.abs(quantity - Math.round(quantity)) < 1e-9
      ? String(Math.round(quantity))
      : quantity.toFixed(2).replace(/\.?0+$/, '')
  const unit = pricingUnit?.trim()
  return unit ? `${rounded} ${unit}` : rounded
}

function formatCreatedAt(value?: string | null): string | null {
  if (!value?.trim()) return null
  const trimmed = value.trim()
  if (/^\d{4}-\d{2}-\d{2}T/.test(trimmed)) {
    const parsed = new Date(trimmed)
    if (!Number.isNaN(parsed.getTime())) {
      const parts = new Intl.DateTimeFormat('en-CA', {
        timeZone: 'Asia/Jakarta',
        year: 'numeric',
        month: '2-digit',
        day: '2-digit',
        hour: '2-digit',
        minute: '2-digit',
        hour12: false,
      }).formatToParts(parsed)
      const pick = (type: Intl.DateTimeFormatPartTypes) =>
        parts.find((part) => part.type === type)?.value ?? ''
      const dateLabel = formatShortDate(`${pick('year')}-${pick('month')}-${pick('day')}`)
      const hour = pick('hour') === '24' ? '00' : pick('hour')
      return `${dateLabel} ${hour}:${pick('minute')}`
    }
  }
  if (/^\d{4}-\d{2}-\d{2}/.test(trimmed)) {
    return formatShortDate(trimmed.slice(0, 10))
  }
  return trimmed
}

function receiptHeaderLines(data: ReceiptPrintData, cols: number): string[] {
  const lines: string[] = []
  lines.push(centerText(data.outletName.trim() || 'Babehwash Laundry', cols))
  if (data.outletAddress?.trim()) {
    lines.push(centerText(data.outletAddress.trim(), cols))
  }
  if (data.outletPhone?.trim()) {
    lines.push(centerText(data.outletPhone.trim(), cols))
  }
  return lines
}

function receiptMetaLines(data: ReceiptPrintData, cols: number): string[] {
  const lines: string[] = []
  lines.push(formatColumns('No. Order', data.orderNumber, cols))
  lines.push(formatColumns('Pelanggan', data.customerName, cols))
  const createdLabel = formatCreatedAt(data.createdAt)
  if (createdLabel) {
    lines.push(formatColumns('Tanggal', createdLabel, cols))
  }
  if (data.fulfillmentLabel?.trim()) {
    lines.push(formatColumns('Layanan', data.fulfillmentLabel.trim(), cols))
  }
  if (data.paymentStatusLabel?.trim()) {
    lines.push(formatColumns('Pembayaran', data.paymentStatusLabel.trim(), cols))
  }
  return lines
}

function receiptServiceLines(data: ReceiptPrintData, cols: number): string[] {
  if (data.lines.length === 0) return ['(tanpa rincian layanan)']
  const lines: string[] = []
  for (const line of data.lines) {
    const qty = formatQuantity(line.quantity, line.pricingUnit)
    lines.push(line.serviceName.trim() || 'Layanan')
    lines.push(formatColumns(`  ${qty}`, formatCurrency(line.lineTotal), cols))
  }
  return lines
}

function receiptTotalsLines(data: ReceiptPrintData, cols: number): string[] {
  const remaining = Math.max(0, data.total - data.paidAmount)
  const lines: string[] = []
  lines.push(formatColumns('Subtotal', formatCurrency(data.subtotal), cols))
  if (data.discount > 0) {
    lines.push(formatColumns('Diskon', `-${formatCurrency(data.discount)}`, cols))
  }
  if ((data.tax ?? 0) > 0) {
    lines.push(formatColumns('Pajak', formatCurrency(data.tax ?? 0), cols))
  }
  if ((data.serviceFee ?? 0) > 0) {
    lines.push(formatColumns('Biaya layanan', formatCurrency(data.serviceFee ?? 0), cols))
  }
  lines.push(formatColumns('TOTAL', formatCurrency(data.total), cols))
  lines.push(formatColumns('DP / Dibayar', formatCurrency(data.paidAmount), cols))
  lines.push(formatColumns('Sisa', formatCurrency(remaining), cols))
  return lines
}

function receiptFooterLines(data: ReceiptPrintData, cols: number): string[] {
  const lines: string[] = []
  if (data.notes?.trim()) {
    lines.push(dashLine(cols))
    lines.push('Catatan:')
    lines.push(wrapText(data.notes.trim(), cols).join('\n'))
  }
  if (data.qrCodePayload?.trim()) {
    lines.push(dashLine(cols))
    lines.push(centerText('Scan QR order', cols))
    lines.push(centerText(data.qrCodePayload.trim(), cols))
  }
  lines.push(dashLine(cols))
  lines.push(centerText('Terima kasih', cols))
  lines.push(centerText('Babehwash Laundry', cols))
  return lines
}

/** Plain-text thermal receipt body (no ESC/POS control bytes). */
export function formatReceiptText(data: ReceiptPrintData, width: ThermalPaperWidth = 58): string {
  const cols = charsPerLine(width)
  const dash = dashLine(cols)
  return [
    ...receiptHeaderLines(data, cols),
    dash,
    ...receiptMetaLines(data, cols),
    dash,
    ...receiptServiceLines(data, cols),
    dash,
    ...receiptTotalsLines(data, cols),
    ...receiptFooterLines(data, cols),
  ].join('\n')
}

/** Compact production label plain text. */
export function formatProductionLabelText(
  data: ProductionLabelData,
  width: ThermalPaperWidth = 58,
): string {
  const cols = charsPerLine(width)
  const lines = [
    centerText(data.outletName.trim() || 'Babehwash', cols),
    dashLine(cols),
    padRight(`Order: ${data.orderNumber}`, cols),
    padRight(`Pelanggan: ${data.customerName}`, cols),
    padRight(`Layanan: ${data.serviceName}`, cols),
  ]
  if (data.estimatedReadyAt?.trim()) {
    lines.push(padRight(`ETA: ${data.estimatedReadyAt.trim()}`, cols))
  }
  lines.push(dashLine(cols))
  lines.push(centerText(data.qrCodePayload.trim(), cols))
  return lines.join('\n')
}

export function centerText(value: string, width: number): string {
  const trimmed = value.length > width ? value.slice(0, width) : value
  const pad = Math.floor((width - trimmed.length) / 2)
  return `${' '.repeat(pad)}${trimmed}`
}

export function wrapText(value: string, width: number): string[] {
  const words = value.split(/\s+/).filter(Boolean)
  if (words.length === 0) return ['']
  const rows: string[] = []
  let current = ''
  for (const word of words) {
    if (!current) {
      current = word.slice(0, width)
      continue
    }
    if (`${current} ${word}`.length <= width) {
      current = `${current} ${word}`
      continue
    }
    rows.push(current)
    current = word.slice(0, width)
  }
  if (current) rows.push(current)
  return rows
}
