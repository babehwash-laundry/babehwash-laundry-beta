import { z } from 'zod/v4-mini'
import {
  DeliveryTaskStatusDTOSchema,
  DeliveryTaskTypeDTOSchema,
  OrderStatusDTOSchema,
  ProductionStageDTOSchema,
} from './enums'
import { PaginationParamsDTOSchema } from './master'
import { OrderItemDTOSchema } from './orders'

export const ProductionCheckInputDTOSchema = z
  .object({
    orderId: z.uuid(),
    stage: ProductionStageDTOSchema,
    rackCode: z.optional(z.string().check(z.trim(), z.maxLength(32))),
  })
  .check(
    z.superRefine((value, ctx) => {
      if (value.stage === 'rak_penyimpanan' && !value.rackCode?.trim()) {
        ctx.issues.push({
          code: 'custom',
          path: ['rackCode'],
          message: 'Kode rak wajib diisi pada tahap rak penyimpanan',
          input: value.rackCode,
        })
      }
    }),
  )

export type ProductionCheckInputDTO = z.infer<typeof ProductionCheckInputDTOSchema>

export const ProductionQueueItemDTOSchema = z.object({
  orderId: z.uuid(),
  orderNumber: z.string(),
  outletId: z.uuid(),
  customerName: z.string(),
  status: OrderStatusDTOSchema,
  completedStages: z.array(ProductionStageDTOSchema),
  remainingStages: z.array(ProductionStageDTOSchema),
  rackCode: z.nullable(z.string()),
  createdAt: z.string(),
})

export type ProductionQueueItemDTO = z.infer<typeof ProductionQueueItemDTOSchema>

export const ProductionLookupParamsDTOSchema = z.object({
  outletId: z.optional(z.uuid()),
  qrOrOrderNumber: z.string().check(z.trim(), z.minLength(1), z.maxLength(120)),
})

export type ProductionLookupParamsDTO = z.infer<typeof ProductionLookupParamsDTOSchema>

export const ProductionStageLogDTOSchema = z.object({
  stage: ProductionStageDTOSchema,
  completedBy: z.nullable(z.string()),
  completedByName: z.nullable(z.string()),
  completedAt: z.string(),
  rackCode: z.nullable(z.string()),
})

export type ProductionStageLogDTO = z.infer<typeof ProductionStageLogDTOSchema>

export const ProductionLookupLineDTOSchema = z.object({
  id: z.uuid(),
  serviceId: z.uuid(),
  serviceName: z.string(),
  workflowSteps: z.array(ProductionStageDTOSchema),
  items: z.array(OrderItemDTOSchema),
})

export type ProductionLookupLineDTO = z.infer<typeof ProductionLookupLineDTOSchema>

/** Full production lookup / stage-complete payload (includes checklist meta). */
export const ProductionOrderDetailDTOSchema = z.object({
  orderId: z.uuid(),
  orderNumber: z.string(),
  outletId: z.uuid(),
  customerName: z.string(),
  customerWhatsapp: z.string(),
  status: OrderStatusDTOSchema,
  qrCodePayload: z.string(),
  rackCode: z.nullable(z.string()),
  requiredStages: z.array(ProductionStageDTOSchema),
  completedStages: z.array(ProductionStageDTOSchema),
  remainingStages: z.array(ProductionStageDTOSchema),
  stageLogs: z.array(ProductionStageLogDTOSchema),
  lines: z.array(ProductionLookupLineDTOSchema),
  createdAt: z.string(),
})

export type ProductionOrderDetailDTO = z.infer<typeof ProductionOrderDetailDTOSchema>

export const DeliveryTaskDTOSchema = z.object({
  id: z.uuid(),
  organizationId: z.uuid(),
  outletId: z.uuid(),
  orderId: z.uuid(),
  orderNumber: z.string(),
  customerName: z.string(),
  customerWhatsapp: z.string(),
  courierUserId: z.nullable(z.uuid()),
  taskType: DeliveryTaskTypeDTOSchema,
  status: DeliveryTaskStatusDTOSchema,
  address: z.nullable(z.string()),
  codAmount: z.nullable(z.number().check(z.int(), z.minimum(0))),
  proofPhotoObjectKey: z.nullable(z.string()),
  notes: z.nullable(z.string()),
  completedAt: z.nullable(z.string()),
  createdAt: z.string(),
  updatedAt: z.string(),
})

export type DeliveryTaskDTO = z.infer<typeof DeliveryTaskDTOSchema>

export const DeliveryTaskListParamsDTOSchema = z.extend(PaginationParamsDTOSchema, {
  outletId: z.optional(z.uuid()),
  courierUserId: z.optional(z.uuid()),
  taskType: z.optional(DeliveryTaskTypeDTOSchema),
  status: z.optional(DeliveryTaskStatusDTOSchema),
})

export type DeliveryTaskListParamsDTO = z.infer<typeof DeliveryTaskListParamsDTOSchema>

export const CompleteDeliveryInputDTOSchema = z.object({
  status: z.literal('completed'),
  proofPhotoObjectKey: z.optional(z.string().check(z.trim(), z.minLength(1))),
  codPayment: z.optional(
    z.object({
      paymentMethodId: z.uuid(),
      amount: z.number().check(z.int(), z.minimum(1)),
      note: z.optional(z.string().check(z.trim(), z.maxLength(500))),
    }),
  ),
  notes: z.optional(z.string().check(z.trim(), z.maxLength(1000))),
})

export type CompleteDeliveryInputDTO = z.infer<typeof CompleteDeliveryInputDTOSchema>

export const SendWhatsAppInputDTOSchema = z.object({
  orderId: z.uuid(),
  whatsappNumber: z.optional(
    z
      .string()
      .check(
        z.trim(),
        z.minLength(8),
        z.maxLength(20),
        z.regex(/^[0-9+]+$/, { error: 'Nomor WhatsApp hanya boleh angka dan +' }),
      ),
  ),
  message: z.optional(z.string().check(z.trim(), z.maxLength(2000))),
})

export type SendWhatsAppInputDTO = z.infer<typeof SendWhatsAppInputDTOSchema>
