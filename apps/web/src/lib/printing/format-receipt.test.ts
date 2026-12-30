import { describe, expect, it } from 'vitest'
import {
  charsPerLine,
  formatColumns,
  formatProductionLabelText,
  formatReceiptText,
} from './format-receipt'
import type { ProductionLabelData, ReceiptPrintData } from './types'

const sampleReceipt: ReceiptPrintData = {
  outletName: 'Babehwash Ciputat',
  orderNumber: 'BW-CIP-0001',
  customerName: 'Siti Aminah',
  createdAt: '2026-12-03T10:15:00+07:00',
  lines: [
    {
      serviceName: 'Cuci Kering',
      quantity: 2.5,
      pricingUnit: 'kg',
      lineTotal: 25000,
    },
  ],
  subtotal: 25000,
  discount: 0,
  total: 25000,
  paidAmount: 10000,
  qrCodePayload: 'BW-CIP-0001',
}

const sampleLabel: ProductionLabelData = {
  outletName: 'Babehwash Ciputat',
  orderNumber: 'BW-CIP-0001',
  customerName: 'Siti Aminah',
  serviceName: 'Cuci Kering',
  estimatedReadyAt: '4 Des 18:00',
  qrCodePayload: 'BW-CIP-0001',
}

describe('formatReceiptText', () => {
  it('formats totals, DP, remaining, and QR for 58mm width', () => {
    const text = formatReceiptText(sampleReceipt, 58)
    expect(charsPerLine(58)).toBe(32)
    expect(text).toContain('Babehwash Ciputat')
    expect(text).toContain('BW-CIP-0001')
    expect(text).toContain('Cuci Kering')
    expect(text).toContain('TOTAL')
    expect(text).toContain('DP / Dibayar')
    expect(text).toContain('Sisa')
    expect(text).toContain('Rp 25.000')
    expect(text).toContain('Rp 15.000')
    expect(text).toContain('BW-CIP-0001')
    for (const line of text.split('\n')) {
      expect(line.length).toBeLessThanOrEqual(32)
    }
  })

  it('formats UTC timestamps in Asia/Jakarta time', () => {
    const text = formatReceiptText(
      {
        ...sampleReceipt,
        createdAt: '2026-12-29T13:50:00.000Z',
        paymentStatusLabel: 'Belum lunas',
      },
      58,
    )
    expect(text).toContain('29 Des 2026 20:50')
    expect(text).toContain('Belum lunas')
  })

  it('uses wider columns for 80mm', () => {
    const text58 = formatReceiptText(sampleReceipt, 58)
    const text80 = formatReceiptText(sampleReceipt, 80)
    expect(charsPerLine(80)).toBe(48)
    expect(text80.split('\n')[0]?.length ?? 0).toBeLessThanOrEqual(48)
    expect(text80).toContain('Babehwash Ciputat')
    expect(text58).toContain('Subtotal')
  })
})

describe('formatProductionLabelText', () => {
  it('includes outlet, order, customer, service, ETA, and QR', () => {
    const text = formatProductionLabelText(sampleLabel, 58)
    expect(text).toContain('Babehwash Ciputat')
    expect(text).toContain('Order: BW-CIP-0001')
    expect(text).toContain('Pelanggan: Siti Aminah')
    expect(text).toContain('Layanan: Cuci Kering')
    expect(text).toContain('ETA: 4 Des 18:00')
    expect(text).toContain('BW-CIP-0001')
  })
})

describe('formatColumns', () => {
  it('left/right justifies within width', () => {
    const line = formatColumns('Subtotal', 'Rp 10.000', 32)
    expect(line).toHaveLength(32)
    expect(line.startsWith('Subtotal')).toBe(true)
    expect(line.endsWith('Rp 10.000')).toBe(true)
  })
})
