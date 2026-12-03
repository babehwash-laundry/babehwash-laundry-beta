import { z } from 'zod/v4-mini'

export const ORDER_STATUS_LIST = [
  'draft',
  'received',
  'in_production',
  'ready',
  'out_for_delivery',
  'completed',
  'void_pending',
  'voided',
] as const

export type OrderStatusDTO = (typeof ORDER_STATUS_LIST)[number]

export const OrderStatusDTOSchema = Object.assign(
  z.union([
    z.literal('draft'),
    z.literal('received'),
    z.literal('in_production'),
    z.literal('ready'),
    z.literal('out_for_delivery'),
    z.literal('completed'),
    z.literal('void_pending'),
    z.literal('voided'),
  ]),
  { options: ORDER_STATUS_LIST },
)

export const PAYMENT_TIMING_LIST = ['pay_now', 'down_payment', 'pay_later'] as const
export type PaymentTimingDTO = (typeof PAYMENT_TIMING_LIST)[number]

export const PaymentTimingDTOSchema = Object.assign(
  z.union([z.literal('pay_now'), z.literal('down_payment'), z.literal('pay_later')]),
  { options: PAYMENT_TIMING_LIST },
)

export const PAYMENT_STATUS_LIST = ['unpaid', 'partial', 'paid', 'refunded'] as const
export type PaymentStatusDTO = (typeof PAYMENT_STATUS_LIST)[number]

export const PaymentStatusDTOSchema = Object.assign(
  z.union([z.literal('unpaid'), z.literal('partial'), z.literal('paid'), z.literal('refunded')]),
  { options: PAYMENT_STATUS_LIST },
)

export const PRICING_UNIT_LIST = ['kg', 'piece', 'flat'] as const
export type PricingUnitDTO = (typeof PRICING_UNIT_LIST)[number]

export const PricingUnitDTOSchema = Object.assign(
  z.union([z.literal('kg'), z.literal('piece'), z.literal('flat')]),
  { options: PRICING_UNIT_LIST },
)

export const FULFILLMENT_TYPE_LIST = ['in_store', 'pickup', 'delivery'] as const
export type FulfillmentTypeDTO = (typeof FULFILLMENT_TYPE_LIST)[number]

export const FulfillmentTypeDTOSchema = Object.assign(
  z.union([z.literal('in_store'), z.literal('pickup'), z.literal('delivery')]),
  { options: FULFILLMENT_TYPE_LIST },
)

/** Tahapan produksi standar (12 langkah). Layanan memilih subset via workflowSteps. */
export const PRODUCTION_STAGE_LIST = [
  'input',
  'label',
  'sortir',
  'cleaning',
  'spotting',
  'detailing',
  'cuci',
  'kering',
  'setrika',
  'lipat',
  'pengemasan',
  'rak_penyimpanan',
] as const

export type ProductionStageDTO = (typeof PRODUCTION_STAGE_LIST)[number]

export const ProductionStageDTOSchema = Object.assign(
  z.union([
    z.literal('input'),
    z.literal('label'),
    z.literal('sortir'),
    z.literal('cleaning'),
    z.literal('spotting'),
    z.literal('detailing'),
    z.literal('cuci'),
    z.literal('kering'),
    z.literal('setrika'),
    z.literal('lipat'),
    z.literal('pengemasan'),
    z.literal('rak_penyimpanan'),
  ]),
  { options: PRODUCTION_STAGE_LIST },
)

export const DELIVERY_TASK_TYPE_LIST = ['pickup', 'delivery'] as const
export type DeliveryTaskTypeDTO = (typeof DELIVERY_TASK_TYPE_LIST)[number]

export const DeliveryTaskTypeDTOSchema = Object.assign(
  z.union([z.literal('pickup'), z.literal('delivery')]),
  { options: DELIVERY_TASK_TYPE_LIST },
)

export const DELIVERY_TASK_STATUS_LIST = [
  'assigned',
  'in_progress',
  'completed',
  'cancelled',
] as const
export type DeliveryTaskStatusDTO = (typeof DELIVERY_TASK_STATUS_LIST)[number]

export const DeliveryTaskStatusDTOSchema = Object.assign(
  z.union([
    z.literal('assigned'),
    z.literal('in_progress'),
    z.literal('completed'),
    z.literal('cancelled'),
  ]),
  { options: DELIVERY_TASK_STATUS_LIST },
)

export const INVENTORY_MOVEMENT_TYPE_LIST = [
  'order_usage',
  'void_reversal',
  'restock',
  'manual_adjust',
] as const

export type InventoryMovementTypeDTO = (typeof INVENTORY_MOVEMENT_TYPE_LIST)[number]

export const InventoryMovementTypeDTOSchema = Object.assign(
  z.union([
    z.literal('order_usage'),
    z.literal('void_reversal'),
    z.literal('restock'),
    z.literal('manual_adjust'),
  ]),
  { options: INVENTORY_MOVEMENT_TYPE_LIST },
)

export const VOUCHER_TYPE_LIST = ['percent', 'fixed'] as const
export type VoucherTypeDTO = (typeof VOUCHER_TYPE_LIST)[number]

export const VoucherTypeDTOSchema = Object.assign(
  z.union([z.literal('percent'), z.literal('fixed')]),
  { options: VOUCHER_TYPE_LIST },
)

export const NOTIFICATION_STATUS_LIST = ['pending', 'sent', 'failed'] as const
export type NotificationStatusDTO = (typeof NOTIFICATION_STATUS_LIST)[number]

export const NotificationStatusDTOSchema = Object.assign(
  z.union([z.literal('pending'), z.literal('sent'), z.literal('failed')]),
  { options: NOTIFICATION_STATUS_LIST },
)
