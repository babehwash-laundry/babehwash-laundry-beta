import { describe, expect, it } from 'vitest'
import { encodeProductionLabelEscPos, encodeReceiptEscPos, isValidEscPosPayload } from './escpos'
import type { ProductionLabelData, ReceiptPrintData } from './types'

function readableAscii(buffer: Uint8Array): string {
  let out = ''
  for (const value of buffer) {
    if (value >= 0x20 && value <= 0x7e) out += String.fromCharCode(value)
    if (value === 0x0a) out += '\n'
  }
  return out
}

const sampleReceipt: ReceiptPrintData = {
  outletName: 'Babehwash Ciputat',
  outletAddress: 'Jl. Ciputat Raya No. 12',
  outletPhone: '081234567890',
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
    {
      serviceName: 'Setrika',
      quantity: 1,
      pricingUnit: 'pcs',
      lineTotal: 10000,
    },
  ],
  subtotal: 35000,
  discount: 5000,
  tax: 0,
  serviceFee: 0,
  total: 30000,
  paidAmount: 10000,
  qrCodePayload: 'BW-CIP-0001',
  notes: 'Parfum lavender',
}

const sampleLabel: ProductionLabelData = {
  outletName: 'Babehwash Ciputat',
  orderNumber: 'BW-CIP-0001',
  customerName: 'Siti Aminah',
  serviceName: 'Cuci Kering',
  estimatedReadyAt: '4 Des 2026 18:00',
  qrCodePayload: 'BW-CIP-0001',
}

describe('encodeReceiptEscPos', () => {
  it('produces valid ESC/POS bytes for 58mm and 80mm', () => {
    const for58 = encodeReceiptEscPos(sampleReceipt, 58)
    const for80 = encodeReceiptEscPos(sampleReceipt, 80)

    expect(isValidEscPosPayload(for58)).toBe(true)
    expect(isValidEscPosPayload(for80)).toBe(true)
    expect(for58[0]).toBe(0x1b)
    expect(for58[1]).toBe(0x40)
    expect(for80.length).toBeGreaterThan(for58.length - 40)

    const as58 = readableAscii(for58)
    const as80 = readableAscii(for80)
    expect(as58).toContain('Babehwash Ciputat')
    expect(as58).toContain('BW-CIP-0001')
    expect(as58).toContain('TOTAL')
    expect(as58).toContain('Sisa')
    expect(as80).toContain('Cuci Kering')
  })

  it('embeds Epson-compatible QR command when payload exists', () => {
    const encoded = encodeReceiptEscPos(sampleReceipt, 58)
    let hasQrMarker = false
    for (let index = 0; index < encoded.length - 2; index += 1) {
      if (encoded[index] === 0x1d && encoded[index + 1] === 0x28 && encoded[index + 2] === 0x6b) {
        hasQrMarker = true
        break
      }
    }
    expect(hasQrMarker).toBe(true)
  })
})

describe('encodeProductionLabelEscPos', () => {
  it('encodes compact label with order and QR payload', () => {
    const encoded = encodeProductionLabelEscPos(sampleLabel, 58)
    expect(isValidEscPosPayload(encoded)).toBe(true)
    const text = readableAscii(encoded)
    expect(text).toContain('BW-CIP-0001')
    expect(text).toContain('Siti Aminah')
    expect(text).toContain('ETA')
  })
})
