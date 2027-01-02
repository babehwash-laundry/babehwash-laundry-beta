import type {
  PaymentStatusDTO,
  PaymentTimingDTO,
  VoucherTypeDTO,
} from '@babehwash-laundry-beta/shared/contracts'
import { DomainError } from '../customers/types'

export type PricedLine = {
  serviceId: string
  serviceName: string
  pricingUnit: 'kg' | 'piece' | 'flat'
  quantity: number
  unitPrice: number
  lineTotal: number
  workflowSteps: string[]
  termsAndConditions: string | null
}

export type OrderTotals = {
  subtotal: number
  discount: number
  tax: number
  serviceFee: number
  total: number
}

export type VoucherPricingInput = {
  voucherType: VoucherTypeDTO
  value: number
  minOrderAmount: number | null
  maxDiscountAmount: number | null
  validFrom: Date | string | null
  validTo: Date | string | null
  isActive: boolean
}

export function roundMoney(value: number): number {
  return Math.max(0, Math.round(value))
}

export function lineTotalOf(quantity: number, unitPrice: number): number {
  return roundMoney(quantity * unitPrice)
}

export function calculateOrderTotals(input: {
  lines: Array<{ lineTotal: number }>
  perfumeExtraPrice?: number
  voucher?: VoucherPricingInput | null
  taxRateBps: number
  serviceFee: number
  now?: Date
}): OrderTotals {
  const perfumeExtra = roundMoney(input.perfumeExtraPrice ?? 0)
  const subtotal = roundMoney(
    input.lines.reduce((sum, line) => sum + line.lineTotal, 0) + perfumeExtra,
  )

  let discount = 0
  if (input.voucher) {
    discount = calculateVoucherDiscount({
      subtotal,
      voucher: input.voucher,
      now: input.now ?? new Date(),
    })
  }

  const taxableBase = Math.max(0, subtotal - discount)
  const tax = roundMoney((taxableBase * input.taxRateBps) / 10_000)
  const serviceFee = roundMoney(input.serviceFee)
  const total = roundMoney(taxableBase + tax + serviceFee)

  return { subtotal, discount, tax, serviceFee, total }
}

export function calculateVoucherDiscount(input: {
  subtotal: number
  voucher: VoucherPricingInput
  now: Date
}): number {
  const voucher = input.voucher
  if (!voucher.isActive) {
    throw new DomainError('validation_error', 'Voucher tidak aktif')
  }

  const validFrom = voucher.validFrom ? new Date(voucher.validFrom) : null
  const validTo = voucher.validTo ? new Date(voucher.validTo) : null
  if (validFrom && input.now < validFrom) {
    throw new DomainError('validation_error', 'Voucher belum berlaku')
  }
  if (validTo && input.now > validTo) {
    throw new DomainError('validation_error', 'Voucher sudah kadaluarsa')
  }
  if (voucher.minOrderAmount != null && input.subtotal < voucher.minOrderAmount) {
    throw new DomainError('validation_error', 'Minimal belanja voucher belum terpenuhi')
  }

  let discount =
    voucher.voucherType === 'percent'
      ? roundMoney((input.subtotal * voucher.value) / 100)
      : roundMoney(voucher.value)

  if (voucher.maxDiscountAmount != null) {
    discount = Math.min(discount, voucher.maxDiscountAmount)
  }
  return Math.min(discount, input.subtotal)
}

export function resolvePaymentStatus(paidAmount: number, total: number): PaymentStatusDTO {
  if (paidAmount <= 0) return 'unpaid'
  if (paidAmount >= total) return 'paid'
  return 'partial'
}

export function assertInitialPayment(input: {
  paymentTiming: PaymentTimingDTO
  total: number
  initialAmount: number | undefined
}): void {
  const amount = input.initialAmount ?? 0
  if (input.paymentTiming === 'pay_now') {
    if (amount < input.total) {
      throw new DomainError('validation_error', 'Pembayaran lunas wajib mencakup total order')
    }
    return
  }
  if (input.paymentTiming === 'down_payment') {
    if (amount < 1) {
      throw new DomainError('validation_error', 'Uang muka wajib dicatat saat submit order')
    }
  }
}

export function aggregateInventoryUsage(
  usages: Array<{ inventoryItemId: string; qtyPerUnit: number; quantity: number }>,
): Map<string, number> {
  const aggregated = new Map<string, number>()
  for (const usage of usages) {
    const qty = usage.qtyPerUnit * usage.quantity
    if (qty <= 0) continue
    aggregated.set(usage.inventoryItemId, (aggregated.get(usage.inventoryItemId) ?? 0) + qty)
  }
  return aggregated
}
