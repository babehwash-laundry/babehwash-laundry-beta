import type { PerfumeDTO, VoucherDTO } from '@babehwash-laundry-beta/shared/contracts'
import { formatCurrency } from '@/lib/format'
import type { PosCartLine, PosDraft, PosTotals } from './types'

export type VoucherEvaluationStatus =
  'none' | 'applied' | 'inactive' | 'not_started' | 'expired' | 'min_order_not_met'

export type VoucherEvaluation = {
  status: VoucherEvaluationStatus
  discount: number
  reason: string | null
}

/** Round IDR amount to nearest integer rupiah. */
export function roundIdr(value: number): number {
  if (!Number.isFinite(value)) return 0
  return Math.max(0, Math.round(value))
}

export function computeLineSubtotal(lines: readonly PosCartLine[]): number {
  return roundIdr(lines.reduce((sum, line) => sum + line.quantity * line.unitPrice, 0))
}

/** Human-readable summary of a voucher's value and minimum order for POS dropdown options. */
export function formatVoucherOptionLabel(voucher: VoucherDTO): string {
  const valueLabel =
    voucher.voucherType === 'percent' ? `${voucher.value}%` : formatCurrency(voucher.value)
  const minLabel =
    voucher.minOrderAmount != null && voucher.minOrderAmount > 0
      ? `, min. ${formatCurrency(voucher.minOrderAmount)}`
      : ''
  return `${voucher.code} · ${voucher.name} (${valueLabel}${minLabel})`
}

/** Evaluates voucher eligibility and discount amount matching API pricing rules. */
export function evaluateVoucherDiscount(
  subtotal: number,
  voucher: VoucherDTO | null | undefined,
  now = new Date(),
): VoucherEvaluation {
  if (!voucher) {
    return { status: 'none', discount: 0, reason: null }
  }
  if (!voucher.isActive) {
    return { status: 'inactive', discount: 0, reason: 'Voucher tidak aktif.' }
  }

  const validFrom = voucher.validFrom ? new Date(voucher.validFrom) : null
  const validTo = voucher.validTo ? new Date(voucher.validTo) : null
  if (validFrom && !Number.isNaN(validFrom.getTime()) && now < validFrom) {
    return { status: 'not_started', discount: 0, reason: 'Voucher belum berlaku.' }
  }
  if (validTo && !Number.isNaN(validTo.getTime()) && now > validTo) {
    return { status: 'expired', discount: 0, reason: 'Voucher sudah kadaluarsa.' }
  }
  if (voucher.minOrderAmount != null && subtotal < voucher.minOrderAmount) {
    const remaining = roundIdr(voucher.minOrderAmount - subtotal)
    return {
      status: 'min_order_not_met',
      discount: 0,
      reason: `Minimal belanja ${formatCurrency(voucher.minOrderAmount)} (kurang ${formatCurrency(remaining)}).`,
    }
  }

  let discount = 0
  if (voucher.voucherType === 'percent') {
    discount = roundIdr((subtotal * voucher.value) / 100)
  } else {
    discount = roundIdr(voucher.value)
  }

  if (voucher.maxDiscountAmount != null) {
    discount = Math.min(discount, voucher.maxDiscountAmount)
  }
  return {
    status: 'applied',
    discount: Math.min(discount, subtotal),
    reason: null,
  }
}

export function computeVoucherDiscount(
  subtotal: number,
  voucher: VoucherDTO | null | undefined,
  now = new Date(),
): number {
  return evaluateVoucherDiscount(subtotal, voucher, now).discount
}

export function computePosTotals({
  draft,
  perfume,
  voucher,
  taxRateBps,
  serviceFee,
  now = new Date(),
}: {
  draft: PosDraft
  perfume: PerfumeDTO | null | undefined
  voucher: VoucherDTO | null | undefined
  taxRateBps: number
  serviceFee: number
  now?: Date
}): PosTotals {
  const perfumeExtra = perfume?.isActive ? roundIdr(perfume.extraPrice) : 0
  const subtotal = computeLineSubtotal(draft.lines) + perfumeExtra
  const evaluation = evaluateVoucherDiscount(subtotal, voucher, now)
  const discount = evaluation.discount
  const taxable = Math.max(0, subtotal - discount)
  const tax = roundIdr((taxable * Math.max(0, taxRateBps)) / 10_000)
  const fee = roundIdr(serviceFee)
  const total = taxable + tax + fee

  let payableNow = 0
  if (draft.paymentTiming === 'pay_now') {
    payableNow = total
  } else if (draft.paymentTiming === 'down_payment') {
    payableNow = Math.min(total, Math.max(0, roundIdr(draft.downPaymentAmount)))
  }

  return {
    subtotal,
    discount,
    voucherMessage: evaluation.reason,
    tax,
    serviceFee: fee,
    total,
    payableNow,
  }
}

/** Suggest estimated ready datetime from max service hours (Asia/Jakarta local ISO-ish). */
export function suggestEstimatedReadyAt(lines: readonly PosCartLine[], from = new Date()): string {
  const hours = lines.reduce((max, line) => {
    const value = line.estimatedHours ?? 24
    return Math.max(max, value)
  }, 0)
  const ready = new Date(from.getTime() + Math.max(1, hours) * 60 * 60 * 1000)
  const pad = (n: number) => String(n).padStart(2, '0')
  return `${ready.getFullYear()}-${pad(ready.getMonth() + 1)}-${pad(ready.getDate())}T${pad(ready.getHours())}:${pad(ready.getMinutes())}`
}

export function formatPricingUnit(unit: PosCartLine['pricingUnit']): string {
  switch (unit) {
    case 'kg':
      return 'KG'
    case 'piece':
      return 'pcs'
    case 'flat':
      return 'paket'
    default:
      return unit
  }
}

export function paymentTimingLabel(timing: PosDraft['paymentTiming']): string {
  switch (timing) {
    case 'pay_now':
      return 'Lunas'
    case 'pay_later':
      return 'Bayar saat ambil'
    case 'down_payment':
      return 'DP'
    default:
      return timing
  }
}

export function fulfillmentLabel(type: PosDraft['fulfillmentType']): string {
  switch (type) {
    case 'in_store':
      return 'Ambil di toko'
    case 'pickup':
      return 'Jemput'
    case 'delivery':
      return 'Antar'
    default:
      return type
  }
}
