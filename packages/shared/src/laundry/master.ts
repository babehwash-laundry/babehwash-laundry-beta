import { z } from 'zod/v4-mini'
import {
  InventoryMovementTypeDTOSchema,
  PricingUnitDTOSchema,
  ProductionStageDTOSchema,
  VoucherTypeDTOSchema,
} from './enums'

export const PaginationParamsDTOSchema = z.object({
  page: z._default(z.coerce.number().check(z.int(), z.minimum(1)), 1),
  pageSize: z._default(z.coerce.number().check(z.int(), z.minimum(1), z.maximum(100)), 20),
  search: z.optional(z.string().check(z.trim(), z.maxLength(120))),
})

export type PaginationParamsDTO = z.infer<typeof PaginationParamsDTOSchema>

export function paginatedResponseSchema<T extends z.ZodMiniType>(entrySchema: T) {
  return z.object({
    items: z.array(entrySchema),
    page: z.number().check(z.int(), z.minimum(1)),
    pageSize: z.number().check(z.int(), z.minimum(1)),
    total: z.number().check(z.int(), z.minimum(0)),
  })
}

export const OutletDTOSchema = z.object({
  id: z.uuid(),
  organizationId: z.uuid(),
  name: z.string().check(z.trim(), z.minLength(1), z.maxLength(120)),
  code: z.string().check(z.trim(), z.minLength(1), z.maxLength(32)),
  address: z.nullable(z.string()),
  phone: z.nullable(z.string()),
  whatsappNumber: z.nullable(z.string()),
  socialLinks: z.nullable(z.record(z.string(), z.string())),
  termsAndConditions: z.nullable(z.string()),
  taxRateBps: z.number().check(z.int(), z.minimum(0), z.maximum(100_00)),
  serviceFee: z.number().check(z.int(), z.minimum(0)),
  logoObjectKey: z.nullable(z.string()),
  isActive: z.boolean(),
  createdAt: z.string(),
  updatedAt: z.string(),
})

export type OutletDTO = z.infer<typeof OutletDTOSchema>

export const CreateOutletInputDTOSchema = z.object({
  name: z.string().check(z.trim(), z.minLength(1), z.maxLength(120)),
  code: z.string().check(z.trim(), z.minLength(1), z.maxLength(32)),
  address: z.optional(z.string().check(z.trim(), z.maxLength(500))),
  phone: z.optional(z.string().check(z.trim(), z.maxLength(32))),
  whatsappNumber: z.optional(z.string().check(z.trim(), z.maxLength(32))),
  socialLinks: z.optional(z.record(z.string(), z.string())),
  termsAndConditions: z.optional(z.string().check(z.maxLength(4000))),
  taxRateBps: z.optional(z.number().check(z.int(), z.minimum(0), z.maximum(100_00))),
  serviceFee: z.optional(z.number().check(z.int(), z.minimum(0))),
  isActive: z.optional(z.boolean()),
})

export type CreateOutletInputDTO = z.infer<typeof CreateOutletInputDTOSchema>

export const ServiceDTOSchema = z.object({
  id: z.uuid(),
  organizationId: z.uuid(),
  outletId: z.nullable(z.uuid()),
  name: z.string(),
  code: z.string(),
  pricingUnit: PricingUnitDTOSchema,
  unitPrice: z.number().check(z.int(), z.minimum(0)),
  workflowSteps: z.array(ProductionStageDTOSchema),
  estimatedHours: z.nullable(z.number().check(z.int(), z.minimum(0))),
  termsAndConditions: z.nullable(z.string()),
  isActive: z.boolean(),
  createdAt: z.string(),
  updatedAt: z.string(),
})

export type ServiceDTO = z.infer<typeof ServiceDTOSchema>

export const CreateServiceInputDTOSchema = z.object({
  outletId: z.optional(z.nullable(z.uuid())),
  name: z.string().check(z.trim(), z.minLength(1), z.maxLength(120)),
  code: z.string().check(z.trim(), z.minLength(1), z.maxLength(32)),
  pricingUnit: PricingUnitDTOSchema,
  unitPrice: z.number().check(z.int(), z.minimum(0)),
  workflowSteps: z.array(ProductionStageDTOSchema).check(z.minLength(1)),
  estimatedHours: z.optional(z.nullable(z.number().check(z.int(), z.minimum(0)))),
  termsAndConditions: z.optional(z.nullable(z.string().check(z.maxLength(4000)))),
  isActive: z.optional(z.boolean()),
})

export type CreateServiceInputDTO = z.infer<typeof CreateServiceInputDTOSchema>

export const PerfumeDTOSchema = z.object({
  id: z.uuid(),
  organizationId: z.uuid(),
  name: z.string(),
  code: z.string(),
  extraPrice: z.number().check(z.int(), z.minimum(0)),
  isActive: z.boolean(),
  createdAt: z.string(),
  updatedAt: z.string(),
})

export type PerfumeDTO = z.infer<typeof PerfumeDTOSchema>

export const CreatePerfumeInputDTOSchema = z.object({
  name: z.string().check(z.trim(), z.minLength(1), z.maxLength(120)),
  code: z.string().check(z.trim(), z.minLength(1), z.maxLength(32)),
  extraPrice: z.optional(z.number().check(z.int(), z.minimum(0))),
  isActive: z.optional(z.boolean()),
})

export type CreatePerfumeInputDTO = z.infer<typeof CreatePerfumeInputDTOSchema>

export const ItemCatalogDTOSchema = z.object({
  id: z.uuid(),
  organizationId: z.uuid(),
  name: z.string(),
  sku: z.string(),
  category: z.nullable(z.string()),
  isActive: z.boolean(),
  createdAt: z.string(),
  updatedAt: z.string(),
})

export type ItemCatalogDTO = z.infer<typeof ItemCatalogDTOSchema>

export const CreateItemCatalogInputDTOSchema = z.object({
  name: z.string().check(z.trim(), z.minLength(1), z.maxLength(120)),
  sku: z.string().check(z.trim(), z.minLength(1), z.maxLength(64)),
  category: z.optional(z.nullable(z.string().check(z.trim(), z.maxLength(64)))),
  isActive: z.optional(z.boolean()),
})

export type CreateItemCatalogInputDTO = z.infer<typeof CreateItemCatalogInputDTOSchema>

export const PaymentMethodDTOSchema = z.object({
  id: z.uuid(),
  organizationId: z.uuid(),
  name: z.string(),
  code: z.string(),
  isActive: z.boolean(),
  createdAt: z.string(),
  updatedAt: z.string(),
})

export type PaymentMethodDTO = z.infer<typeof PaymentMethodDTOSchema>

export const CreatePaymentMethodInputDTOSchema = z.object({
  name: z.string().check(z.trim(), z.minLength(1), z.maxLength(80)),
  code: z.string().check(z.trim(), z.minLength(1), z.maxLength(32)),
  isActive: z.optional(z.boolean()),
})

export type CreatePaymentMethodInputDTO = z.infer<typeof CreatePaymentMethodInputDTOSchema>

export const VoucherDTOSchema = z.object({
  id: z.uuid(),
  organizationId: z.uuid(),
  code: z.string(),
  name: z.string(),
  voucherType: VoucherTypeDTOSchema,
  value: z.number().check(z.int(), z.minimum(0)),
  minOrderAmount: z.nullable(z.number().check(z.int(), z.minimum(0))),
  maxDiscountAmount: z.nullable(z.number().check(z.int(), z.minimum(0))),
  validFrom: z.nullable(z.string()),
  validTo: z.nullable(z.string()),
  isActive: z.boolean(),
  createdAt: z.string(),
  updatedAt: z.string(),
})

export type VoucherDTO = z.infer<typeof VoucherDTOSchema>

export const CreateVoucherInputDTOSchema = z.object({
  code: z.string().check(z.trim(), z.minLength(1), z.maxLength(32)),
  name: z.string().check(z.trim(), z.minLength(1), z.maxLength(120)),
  voucherType: VoucherTypeDTOSchema,
  value: z.number().check(z.int(), z.minimum(0)),
  minOrderAmount: z.optional(z.nullable(z.number().check(z.int(), z.minimum(0)))),
  maxDiscountAmount: z.optional(z.nullable(z.number().check(z.int(), z.minimum(0)))),
  validFrom: z.optional(z.nullable(z.string())),
  validTo: z.optional(z.nullable(z.string())),
  isActive: z.optional(z.boolean()),
})

export type CreateVoucherInputDTO = z.infer<typeof CreateVoucherInputDTOSchema>

export const InventoryItemDTOSchema = z.object({
  id: z.uuid(),
  organizationId: z.uuid(),
  outletId: z.uuid(),
  name: z.string(),
  sku: z.string(),
  unit: z.string(),
  stockQty: z.number(),
  minStockQty: z.number(),
  isActive: z.boolean(),
  createdAt: z.string(),
  updatedAt: z.string(),
})

export type InventoryItemDTO = z.infer<typeof InventoryItemDTOSchema>

export const CreateInventoryItemInputDTOSchema = z.object({
  outletId: z.uuid(),
  name: z.string().check(z.trim(), z.minLength(1), z.maxLength(120)),
  sku: z.string().check(z.trim(), z.minLength(1), z.maxLength(64)),
  unit: z.string().check(z.trim(), z.minLength(1), z.maxLength(32)),
  stockQty: z.optional(z.number().check(z.minimum(0))),
  minStockQty: z.optional(z.number().check(z.minimum(0))),
  isActive: z.optional(z.boolean()),
})

export type CreateInventoryItemInputDTO = z.infer<typeof CreateInventoryItemInputDTOSchema>

export const ServiceInventoryUsageDTOSchema = z.object({
  id: z.uuid(),
  serviceId: z.uuid(),
  inventoryItemId: z.uuid(),
  qtyPerUnit: z.number().check(z.minimum(0)),
  createdAt: z.string(),
  updatedAt: z.string(),
})

export type ServiceInventoryUsageDTO = z.infer<typeof ServiceInventoryUsageDTOSchema>

export const UpsertServiceInventoryUsageInputDTOSchema = z.object({
  serviceId: z.uuid(),
  inventoryItemId: z.uuid(),
  qtyPerUnit: z.number().check(z.minimum(0)),
})

export type UpsertServiceInventoryUsageInputDTO = z.infer<
  typeof UpsertServiceInventoryUsageInputDTOSchema
>

export const InventoryAdjustmentInputDTOSchema = z.object({
  inventoryItemId: z.uuid(),
  movementType: z.union([z.literal('restock'), z.literal('manual_adjust')]),
  quantity: z
    .number()
    .check(z.refine((value) => value !== 0, { error: 'kuantitas tidak boleh 0' })),
  note: z.optional(z.string().check(z.trim(), z.maxLength(500))),
})

export type InventoryAdjustmentInputDTO = z.infer<typeof InventoryAdjustmentInputDTOSchema>

export const InventoryMovementDTOSchema = z.object({
  id: z.uuid(),
  organizationId: z.uuid(),
  outletId: z.uuid(),
  inventoryItemId: z.uuid(),
  orderId: z.nullable(z.uuid()),
  movementType: InventoryMovementTypeDTOSchema,
  quantity: z.number(),
  note: z.nullable(z.string()),
  createdBy: z.nullable(z.uuid()),
  createdAt: z.string(),
})

export type InventoryMovementDTO = z.infer<typeof InventoryMovementDTOSchema>
