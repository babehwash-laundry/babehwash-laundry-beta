import type { PerfumeDTO, VoucherDTO } from '@babehwash-laundry-beta/shared/contracts'
import { describe, expect, it } from 'vitest'
import {
  computePosTotals,
  computeVoucherDiscount,
  evaluateVoucherDiscount,
  formatVoucherOptionLabel,
} from './calc'
import { createEmptyPosDraft } from './types'

const baseVoucher: VoucherDTO = {
  id: '92707da8-130a-497f-9af2-eecea86c7cec',
  organizationId: 'ceb29054-8ecc-4063-b395-36d0297a72aa',
  code: 'EIDFITR',
  name: 'Idul Fitri',
  voucherType: 'percent',
  value: 25,
  minOrderAmount: 15000,
  maxDiscountAmount: 7500,
  validFrom: null,
  validTo: null,
  isActive: true,
  createdAt: '2026-12-01T00:00:00.000Z',
  updatedAt: '2026-12-01T00:00:00.000Z',
}

const basePerfume: PerfumeDTO = {
  id: 'perf-1',
  organizationId: 'ceb29054-8ecc-4063-b395-36d0297a72aa',
  name: 'Jeux Etre',
  code: 'JEUX',
  extraPrice: 500,
  isActive: true,
  createdAt: '2026-12-01T00:00:00.000Z',
  updatedAt: '2026-12-01T00:00:00.000Z',
}

describe('evaluateVoucherDiscount', () => {
  it('returns none when no voucher is selected', () => {
    expect(evaluateVoucherDiscount(20000, null)).toEqual({
      status: 'none',
      discount: 0,
      reason: null,
    })
  })

  it('explains why EIDFITR is not applied when subtotal is below minOrderAmount', () => {
    const result = evaluateVoucherDiscount(5500, baseVoucher)
    expect(result.status).toBe('min_order_not_met')
    expect(result.discount).toBe(0)
    expect(result.reason).toContain('15.000')
    expect(result.reason).toContain('9.500')
  })

  it('applies percent discount when subtotal meets minOrderAmount', () => {
    const result = evaluateVoucherDiscount(20000, baseVoucher)
    expect(result).toEqual({
      status: 'applied',
      discount: 5000,
      reason: null,
    })
  })

  it('caps percent discount at maxDiscountAmount', () => {
    expect(computeVoucherDiscount(40000, baseVoucher)).toBe(7500)
  })

  it('supports fixed vouchers and caps discount at subtotal', () => {
    const fixed: VoucherDTO = {
      ...baseVoucher,
      voucherType: 'fixed',
      value: 10000,
      minOrderAmount: null,
      maxDiscountAmount: null,
    }
    expect(evaluateVoucherDiscount(6000, fixed)).toEqual({
      status: 'applied',
      discount: 6000,
      reason: null,
    })
  })

  it('rejects inactive, not-yet-valid, and expired vouchers', () => {
    const now = new Date('2026-12-29T12:00:00.000Z')
    expect(evaluateVoucherDiscount(20000, { ...baseVoucher, isActive: false }, now).status).toBe(
      'inactive',
    )
    expect(
      evaluateVoucherDiscount(20000, { ...baseVoucher, validFrom: '2027-01-01T00:00:00.000Z' }, now)
        .status,
    ).toBe('not_started')
    expect(
      evaluateVoucherDiscount(20000, { ...baseVoucher, validTo: '2026-12-20T00:00:00.000Z' }, now)
        .status,
    ).toBe('expired')
  })
})

describe('computePosTotals', () => {
  it('recalculates discount, tax, and total automatically when cart crosses minimum order', () => {
    const draft = createEmptyPosDraft('outlet-1')
    draft.voucherId = baseVoucher.id
    draft.perfumeId = basePerfume.id
    draft.lines = [
      {
        localId: 'line-1',
        serviceId: 'svc-1',
        serviceName: 'Regular',
        pricingUnit: 'kg',
        unitPrice: 5000,
        quantity: 1,
        estimatedHours: 72,
      },
    ]

    const belowMin = computePosTotals({
      draft,
      perfume: basePerfume,
      voucher: baseVoucher,
      taxRateBps: 1000,
      serviceFee: 1000,
    })
    expect(belowMin.subtotal).toBe(5500)
    expect(belowMin.discount).toBe(0)
    expect(belowMin.tax).toBe(550)
    expect(belowMin.total).toBe(7050)
    expect(belowMin.voucherMessage).toContain('15.000')

    draft.lines[0]!.quantity = 4
    const eligible = computePosTotals({
      draft,
      perfume: basePerfume,
      voucher: baseVoucher,
      taxRateBps: 1000,
      serviceFee: 1000,
    })
    expect(eligible.subtotal).toBe(20500)
    expect(eligible.discount).toBe(5125)
    expect(eligible.tax).toBe(1538)
    expect(eligible.total).toBe(17913)
    expect(eligible.payableNow).toBe(17913)
    expect(eligible.voucherMessage).toBeNull()
  })
})

describe('formatVoucherOptionLabel', () => {
  it('shows code, name, discount value, and minimum order', () => {
    const label = formatVoucherOptionLabel(baseVoucher)
    expect(label).toContain('EIDFITR · Idul Fitri')
    expect(label).toContain('25%')
    expect(label).toContain('15.000')
  })
})
