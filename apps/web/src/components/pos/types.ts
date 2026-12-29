import type {
  CustomerDTO,
  FulfillmentTypeDTO,
  OrderDetailDTO,
  PaymentTimingDTO,
  PricingUnitDTO,
} from '@babehwash-laundry-beta/shared/contracts'

export type PosStep = 'customer' | 'cart' | 'payment' | 'receipt'

export type PosCartLine = {
  localId: string
  serviceId: string
  serviceName: string
  pricingUnit: PricingUnitDTO
  unitPrice: number
  quantity: number
  estimatedHours: number | null
}

export type PosGarmentItem = {
  localId: string
  itemCatalogId: string | null
  name: string
  sku: string | null
  notes: string
  photoFile: File | null
  photoPreviewUrl: string | null
}

export type PosDraft = {
  outletId: string | null
  customer: CustomerDTO | null
  lines: PosCartLine[]
  perfumeId: string | null
  voucherId: string | null
  notes: string
  estimatedReadyAt: string
  paymentTiming: PaymentTimingDTO
  paymentMethodId: string | null
  downPaymentAmount: number
  fulfillmentType: FulfillmentTypeDTO
  items: PosGarmentItem[]
}

export type PosTotals = {
  subtotal: number
  discount: number
  voucherMessage: string | null
  tax: number
  serviceFee: number
  total: number
  payableNow: number
}

export type PosSubmittedOrder = {
  order: OrderDetailDTO
  outletName: string
  outletAddress: string | null
  outletPhone: string | null
}

export const POS_STEP_ORDER: readonly PosStep[] = [
  'customer',
  'cart',
  'payment',
  'receipt',
] as const

export const POS_STEP_LABEL: Record<PosStep, string> = {
  customer: 'Pelanggan',
  cart: 'Layanan',
  payment: 'Bayar',
  receipt: 'Nota',
}

export function createEmptyPosDraft(outletId: string | null = null): PosDraft {
  return {
    outletId,
    customer: null,
    lines: [],
    perfumeId: null,
    voucherId: null,
    notes: '',
    estimatedReadyAt: '',
    paymentTiming: 'pay_now',
    paymentMethodId: null,
    downPaymentAmount: 0,
    fulfillmentType: 'in_store',
    items: [],
  }
}

export function createLocalId(prefix: string): string {
  return `${prefix}-${Math.random().toString(36).slice(2, 10)}`
}
