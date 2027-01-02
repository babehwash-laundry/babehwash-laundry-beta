import { z } from 'zod/v4-mini'
import {
  FulfillmentTypeDTOSchema,
  OrderStatusDTOSchema,
  PaymentStatusDTOSchema,
  PaymentTimingDTOSchema,
  PricingUnitDTOSchema,
  ProductionStageDTOSchema,
} from './enums'
import { PaginationParamsDTOSchema } from './master'

const whatsappNumberSchema = z
  .string()
  .check(
    z.trim(),
    z.minLength(8, 'Nomor WhatsApp wajib diisi'),
    z.maxLength(20, 'Nomor WhatsApp maksimal 20 karakter'),
    z.regex(/^[0-9+]+$/, { error: 'Nomor WhatsApp hanya boleh angka dan +' }),
  )

const fullNameSchema = z
  .string()
  .check(
    z.trim(),
    z.minLength(1, 'Nama lengkap wajib diisi'),
    z.maxLength(120, 'Nama lengkap maksimal 120 karakter'),
  )

export const CustomerDTOSchema = z.object({
  id: z.uuid(),
  organizationId: z.uuid(),
  outletId: z.nullable(z.uuid()),
  fullName: z.string(),
  whatsappNumber: z.string(),
  address: z.nullable(z.string()),
  notes: z.nullable(z.string()),
  createdAt: z.string(),
  updatedAt: z.string(),
})

export type CustomerDTO = z.infer<typeof CustomerDTOSchema>

export const CreateCustomerInputDTOSchema = z.object({
  outletId: z.optional(z.nullable(z.uuid())),
  fullName: fullNameSchema,
  whatsappNumber: whatsappNumberSchema,
  address: z.optional(z.string().check(z.trim(), z.maxLength(500))),
  notes: z.optional(z.string().check(z.trim(), z.maxLength(1000))),
})

export type CreateCustomerInputDTO = z.infer<typeof CreateCustomerInputDTOSchema>

export const OrderItemInputDTOSchema = z.object({
  itemCatalogId: z.optional(z.nullable(z.uuid())),
  name: z.string().check(z.trim(), z.minLength(1), z.maxLength(120)),
  sku: z.optional(z.string().check(z.trim(), z.maxLength(64))),
  notes: z.optional(z.string().check(z.trim(), z.maxLength(500))),
})

export type OrderItemInputDTO = z.infer<typeof OrderItemInputDTOSchema>

export const OrderLineInputDTOSchema = z.object({
  serviceId: z.uuid(),
  quantity: z.number().check(z.minimum(0.01)),
  unitPrice: z.optional(z.number().check(z.int(), z.minimum(0))),
  items: z.optional(z.array(OrderItemInputDTOSchema)),
})

export type OrderLineInputDTO = z.infer<typeof OrderLineInputDTOSchema>

export const OrderPaymentInputDTOSchema = z.object({
  paymentMethodId: z.uuid(),
  amount: z.number().check(z.int(), z.minimum(1)),
  note: z.optional(z.string().check(z.trim(), z.maxLength(500))),
})

export type OrderPaymentInputDTO = z.infer<typeof OrderPaymentInputDTOSchema>

export const CreateOrderInputDTOSchema = z.object({
  outletId: z.uuid(),
  customerId: z.uuid(),
  perfumeId: z.optional(z.nullable(z.uuid())),
  voucherId: z.optional(z.nullable(z.uuid())),
  fulfillmentType: FulfillmentTypeDTOSchema,
  paymentTiming: PaymentTimingDTOSchema,
  lines: z.array(OrderLineInputDTOSchema).check(z.minLength(1)),
  initialPayment: z.optional(OrderPaymentInputDTOSchema),
  notes: z.optional(z.string().check(z.trim(), z.maxLength(1000))),
})

export type CreateOrderInputDTO = z.infer<typeof CreateOrderInputDTOSchema>

export const RequestVoidInputDTOSchema = z.object({
  reason: z.string().check(z.trim(), z.minLength(3), z.maxLength(500)),
})

export type RequestVoidInputDTO = z.infer<typeof RequestVoidInputDTOSchema>

export const OrderItemDTOSchema = z.object({
  id: z.uuid(),
  orderLineId: z.uuid(),
  itemCatalogId: z.nullable(z.uuid()),
  name: z.string(),
  sku: z.nullable(z.string()),
  photoObjectKey: z.nullable(z.string()),
  notes: z.nullable(z.string()),
})

export type OrderItemDTO = z.infer<typeof OrderItemDTOSchema>

export const OrderLineDTOSchema = z.object({
  id: z.uuid(),
  orderId: z.uuid(),
  serviceId: z.uuid(),
  serviceName: z.string(),
  pricingUnit: PricingUnitDTOSchema,
  quantity: z.number(),
  unitPrice: z.number().check(z.int()),
  lineTotal: z.number().check(z.int()),
  workflowSteps: z.array(ProductionStageDTOSchema),
  termsAndConditions: z.nullable(z.string()),
  items: z.array(OrderItemDTOSchema),
})

export type OrderLineDTO = z.infer<typeof OrderLineDTOSchema>

export const OrderPaymentDTOSchema = z.object({
  id: z.uuid(),
  orderId: z.uuid(),
  paymentMethodId: z.uuid(),
  paymentMethodName: z.string(),
  amount: z.number().check(z.int()),
  paidAt: z.string(),
  note: z.nullable(z.string()),
  createdBy: z.nullable(z.uuid()),
})

export type OrderPaymentDTO = z.infer<typeof OrderPaymentDTOSchema>

export const OrderDetailDTOSchema = z.object({
  id: z.uuid(),
  organizationId: z.uuid(),
  outletId: z.uuid(),
  customerId: z.uuid(),
  customerName: z.string(),
  customerWhatsapp: z.string(),
  orderNumber: z.string(),
  status: OrderStatusDTOSchema,
  paymentStatus: PaymentStatusDTOSchema,
  paymentTiming: PaymentTimingDTOSchema,
  fulfillmentType: FulfillmentTypeDTOSchema,
  qrCodePayload: z.string(),
  publicToken: z.string(),
  perfumeId: z.nullable(z.uuid()),
  perfumeName: z.nullable(z.string()),
  voucherId: z.nullable(z.uuid()),
  voucherCode: z.nullable(z.string()),
  subtotal: z.number().check(z.int()),
  discount: z.number().check(z.int()),
  tax: z.number().check(z.int()),
  serviceFee: z.number().check(z.int()),
  total: z.number().check(z.int()),
  paidAmount: z.number().check(z.int()),
  notes: z.nullable(z.string()),
  voidReason: z.nullable(z.string()),
  lines: z.array(OrderLineDTOSchema),
  payments: z.array(OrderPaymentDTOSchema),
  createdAt: z.string(),
  updatedAt: z.string(),
})

export type OrderDetailDTO = z.infer<typeof OrderDetailDTOSchema>

export const OrderSummaryDTOSchema = z.object({
  id: z.uuid(),
  outletId: z.uuid(),
  orderNumber: z.string(),
  status: OrderStatusDTOSchema,
  paymentStatus: PaymentStatusDTOSchema,
  customerName: z.string(),
  customerWhatsapp: z.string(),
  total: z.number().check(z.int()),
  paidAmount: z.number().check(z.int()),
  createdAt: z.string(),
})

export type OrderSummaryDTO = z.infer<typeof OrderSummaryDTOSchema>

export const OrderListParamsDTOSchema = z.extend(PaginationParamsDTOSchema, {
  outletId: z.optional(z.uuid()),
  status: z.optional(OrderStatusDTOSchema),
  paymentStatus: z.optional(PaymentStatusDTOSchema),
  customerId: z.optional(z.uuid()),
})

export type OrderListParamsDTO = z.infer<typeof OrderListParamsDTOSchema>

export const OrderKpiSummaryDTOSchema = z.object({
  todayOrderCount: z.number().check(z.int(), z.minimum(0)),
  todayRevenue: z.number().check(z.int(), z.minimum(0)),
  inProductionCount: z.number().check(z.int(), z.minimum(0)),
  readyCount: z.number().check(z.int(), z.minimum(0)),
  voidPendingCount: z.number().check(z.int(), z.minimum(0)),
})

export type OrderKpiSummaryDTO = z.infer<typeof OrderKpiSummaryDTOSchema>

export const PublicReceiptDTOSchema = z.object({
  orderNumber: z.string(),
  outletName: z.string(),
  customerName: z.string(),
  status: OrderStatusDTOSchema,
  paymentStatus: PaymentStatusDTOSchema,
  fulfillmentType: FulfillmentTypeDTOSchema,
  subtotal: z.number().check(z.int()),
  discount: z.number().check(z.int()),
  tax: z.number().check(z.int()),
  serviceFee: z.number().check(z.int()),
  total: z.number().check(z.int()),
  paidAmount: z.number().check(z.int()),
  lines: z.array(
    z.object({
      serviceName: z.string(),
      quantity: z.number(),
      pricingUnit: PricingUnitDTOSchema,
      lineTotal: z.number().check(z.int()),
      termsAndConditions: z.nullable(z.string()),
    }),
  ),
  createdAt: z.string(),
})

export type PublicReceiptDTO = z.infer<typeof PublicReceiptDTOSchema>
