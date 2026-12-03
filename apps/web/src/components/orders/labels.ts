import type {
  FulfillmentTypeDTO,
  OrderStatusDTO,
  PaymentStatusDTO,
  PricingUnitDTO,
} from '@babehwash-laundry-beta/shared/contracts'
import type { BadgeVariant } from '@/components/ui/badge'

export const ORDER_STATUS_LABEL: Record<OrderStatusDTO, string> = {
  draft: 'Draft',
  received: 'Diterima',
  in_production: 'Produksi',
  ready: 'Siap',
  out_for_delivery: 'Pengantaran',
  completed: 'Selesai',
  void_pending: 'Menunggu hapus',
  voided: 'Dibatalkan',
}

export const PAYMENT_STATUS_LABEL: Record<PaymentStatusDTO, string> = {
  unpaid: 'Belum bayar',
  partial: 'Sebagian',
  paid: 'Lunas',
  refunded: 'Refund',
}

export const FULFILLMENT_LABEL: Record<FulfillmentTypeDTO, string> = {
  in_store: 'Ambil di toko',
  pickup: 'Dijemput',
  delivery: 'Diantar',
}

export const PRICING_UNIT_LABEL: Record<PricingUnitDTO, string> = {
  kg: 'kg',
  piece: 'pcs',
  flat: 'paket',
}

export function orderStatusBadgeVariant(status: OrderStatusDTO): BadgeVariant {
  switch (status) {
    case 'completed':
      return 'income'
    case 'ready':
      return 'capital'
    case 'in_production':
    case 'out_for_delivery':
      return 'due'
    case 'void_pending':
    case 'voided':
      return 'expense'
    default:
      return 'muted'
  }
}

export function paymentStatusBadgeVariant(status: PaymentStatusDTO): BadgeVariant {
  switch (status) {
    case 'paid':
      return 'income'
    case 'partial':
      return 'due'
    case 'refunded':
      return 'expense'
    default:
      return 'muted'
  }
}

export function canRequestVoid(status: OrderStatusDTO): boolean {
  return status !== 'void_pending' && status !== 'voided' && status !== 'draft'
}

export function canAddPayment(status: OrderStatusDTO, paymentStatus: PaymentStatusDTO): boolean {
  if (status === 'voided' || status === 'void_pending') return false
  return paymentStatus === 'unpaid' || paymentStatus === 'partial'
}

export function canEditOrderItems(status: OrderStatusDTO): boolean {
  return (
    status === 'draft' || status === 'received' || status === 'in_production' || status === 'ready'
  )
}
