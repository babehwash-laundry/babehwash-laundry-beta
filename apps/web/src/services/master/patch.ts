import {
  ItemCatalogDTOSchema,
  PaymentMethodDTOSchema,
  PerfumeDTOSchema,
  PricingUnitDTOSchema,
  ProductionStageDTOSchema,
  ServiceDTOSchema,
  VoucherDTOSchema,
  VoucherTypeDTOSchema,
} from '@babehwash-laundry-beta/shared/contracts'
import { z } from 'zod/v4-mini'
import { apiCall, resolveOrganizationEndpoint } from '@/services/http'

const OrgScopeParamsDTOSchema = z.object({
  organizationId: z.optional(z.nullable(z.string().check(z.minLength(1)))),
})

const atLeastOneField = z.refine(
  (value) =>
    typeof value === 'object' &&
    value !== null &&
    Object.values(value as Record<string, unknown>).some((field) => field !== undefined),
  { error: 'minimal satu field' },
)

export const UpdateServiceParamsDTOSchema = z.extend(OrgScopeParamsDTOSchema, {
  serviceId: z.uuid(),
})
export type UpdateServiceParamsDTO = z.infer<typeof UpdateServiceParamsDTOSchema>
export const UpdateServiceRequestBodyDTOSchema = z
  .object({
    outletId: z.optional(z.nullable(z.uuid())),
    name: z.optional(z.string().check(z.trim(), z.minLength(1), z.maxLength(120))),
    code: z.optional(z.string().check(z.trim(), z.minLength(1), z.maxLength(32))),
    pricingUnit: z.optional(PricingUnitDTOSchema),
    unitPrice: z.optional(z.number().check(z.int(), z.minimum(0))),
    workflowSteps: z.optional(z.array(ProductionStageDTOSchema).check(z.minLength(1))),
    estimatedHours: z.optional(z.nullable(z.number().check(z.int(), z.minimum(0)))),
    termsAndConditions: z.optional(z.nullable(z.string().check(z.maxLength(4000)))),
    isActive: z.optional(z.boolean()),
  })
  .check(atLeastOneField)
export type UpdateServiceRequestBodyDTO = z.infer<typeof UpdateServiceRequestBodyDTOSchema>
export const UpdateServiceResponseDTOSchema = ServiceDTOSchema
export type UpdateServiceResponseDTO = z.infer<typeof UpdateServiceResponseDTOSchema>

export const UpdatePerfumeParamsDTOSchema = z.extend(OrgScopeParamsDTOSchema, {
  perfumeId: z.uuid(),
})
export type UpdatePerfumeParamsDTO = z.infer<typeof UpdatePerfumeParamsDTOSchema>
export const UpdatePerfumeRequestBodyDTOSchema = z
  .object({
    name: z.optional(z.string().check(z.trim(), z.minLength(1), z.maxLength(120))),
    code: z.optional(z.string().check(z.trim(), z.minLength(1), z.maxLength(32))),
    extraPrice: z.optional(z.number().check(z.int(), z.minimum(0))),
    isActive: z.optional(z.boolean()),
  })
  .check(atLeastOneField)
export type UpdatePerfumeRequestBodyDTO = z.infer<typeof UpdatePerfumeRequestBodyDTOSchema>
export const UpdatePerfumeResponseDTOSchema = PerfumeDTOSchema
export type UpdatePerfumeResponseDTO = z.infer<typeof UpdatePerfumeResponseDTOSchema>

export const UpdateItemCatalogParamsDTOSchema = z.extend(OrgScopeParamsDTOSchema, {
  itemCatalogId: z.uuid(),
})
export type UpdateItemCatalogParamsDTO = z.infer<typeof UpdateItemCatalogParamsDTOSchema>
export const UpdateItemCatalogRequestBodyDTOSchema = z
  .object({
    name: z.optional(z.string().check(z.trim(), z.minLength(1), z.maxLength(120))),
    sku: z.optional(z.string().check(z.trim(), z.minLength(1), z.maxLength(64))),
    category: z.optional(z.nullable(z.string().check(z.trim(), z.maxLength(64)))),
    isActive: z.optional(z.boolean()),
  })
  .check(atLeastOneField)
export type UpdateItemCatalogRequestBodyDTO = z.infer<typeof UpdateItemCatalogRequestBodyDTOSchema>
export const UpdateItemCatalogResponseDTOSchema = ItemCatalogDTOSchema
export type UpdateItemCatalogResponseDTO = z.infer<typeof UpdateItemCatalogResponseDTOSchema>

export const UpdatePaymentMethodParamsDTOSchema = z.extend(OrgScopeParamsDTOSchema, {
  paymentMethodId: z.uuid(),
})
export type UpdatePaymentMethodParamsDTO = z.infer<typeof UpdatePaymentMethodParamsDTOSchema>
export const UpdatePaymentMethodRequestBodyDTOSchema = z
  .object({
    name: z.optional(z.string().check(z.trim(), z.minLength(1), z.maxLength(80))),
    code: z.optional(z.string().check(z.trim(), z.minLength(1), z.maxLength(32))),
    isActive: z.optional(z.boolean()),
  })
  .check(atLeastOneField)
export type UpdatePaymentMethodRequestBodyDTO = z.infer<
  typeof UpdatePaymentMethodRequestBodyDTOSchema
>
export const UpdatePaymentMethodResponseDTOSchema = PaymentMethodDTOSchema
export type UpdatePaymentMethodResponseDTO = z.infer<typeof UpdatePaymentMethodResponseDTOSchema>

export const UpdateVoucherParamsDTOSchema = z.extend(OrgScopeParamsDTOSchema, {
  voucherId: z.uuid(),
})
export type UpdateVoucherParamsDTO = z.infer<typeof UpdateVoucherParamsDTOSchema>
export const UpdateVoucherRequestBodyDTOSchema = z
  .object({
    code: z.optional(z.string().check(z.trim(), z.minLength(1), z.maxLength(32))),
    name: z.optional(z.string().check(z.trim(), z.minLength(1), z.maxLength(120))),
    voucherType: z.optional(VoucherTypeDTOSchema),
    value: z.optional(z.number().check(z.int(), z.minimum(0))),
    minOrderAmount: z.optional(z.nullable(z.number().check(z.int(), z.minimum(0)))),
    maxDiscountAmount: z.optional(z.nullable(z.number().check(z.int(), z.minimum(0)))),
    validFrom: z.optional(z.nullable(z.string())),
    validTo: z.optional(z.nullable(z.string())),
    isActive: z.optional(z.boolean()),
  })
  .check(atLeastOneField)
export type UpdateVoucherRequestBodyDTO = z.infer<typeof UpdateVoucherRequestBodyDTOSchema>
export const UpdateVoucherResponseDTOSchema = VoucherDTOSchema
export type UpdateVoucherResponseDTO = z.infer<typeof UpdateVoucherResponseDTOSchema>

/** Updates a laundry service by ID. */
export async function updateService({
  params,
  body,
}: {
  params: UpdateServiceParamsDTO
  body: UpdateServiceRequestBodyDTO
}): Promise<UpdateServiceResponseDTO> {
  return await apiCall({
    url: resolveOrganizationEndpoint({
      path: `/services/${params.serviceId}`,
      organizationId: params.organizationId,
    }),
    schema: UpdateServiceResponseDTOSchema,
    init: { method: 'PATCH', body: JSON.stringify(body) },
  })
}

/** Updates a perfume by ID. */
export async function updatePerfume({
  params,
  body,
}: {
  params: UpdatePerfumeParamsDTO
  body: UpdatePerfumeRequestBodyDTO
}): Promise<UpdatePerfumeResponseDTO> {
  return await apiCall({
    url: resolveOrganizationEndpoint({
      path: `/perfumes/${params.perfumeId}`,
      organizationId: params.organizationId,
    }),
    schema: UpdatePerfumeResponseDTOSchema,
    init: { method: 'PATCH', body: JSON.stringify(body) },
  })
}

/** Updates an item catalog entry by ID. */
export async function updateItemCatalog({
  params,
  body,
}: {
  params: UpdateItemCatalogParamsDTO
  body: UpdateItemCatalogRequestBodyDTO
}): Promise<UpdateItemCatalogResponseDTO> {
  return await apiCall({
    url: resolveOrganizationEndpoint({
      path: `/item-catalog/${params.itemCatalogId}`,
      organizationId: params.organizationId,
    }),
    schema: UpdateItemCatalogResponseDTOSchema,
    init: { method: 'PATCH', body: JSON.stringify(body) },
  })
}

/** Updates a payment method by ID. */
export async function updatePaymentMethod({
  params,
  body,
}: {
  params: UpdatePaymentMethodParamsDTO
  body: UpdatePaymentMethodRequestBodyDTO
}): Promise<UpdatePaymentMethodResponseDTO> {
  return await apiCall({
    url: resolveOrganizationEndpoint({
      path: `/payment-methods/${params.paymentMethodId}`,
      organizationId: params.organizationId,
    }),
    schema: UpdatePaymentMethodResponseDTOSchema,
    init: { method: 'PATCH', body: JSON.stringify(body) },
  })
}

/** Updates a voucher by ID. */
export async function updateVoucher({
  params,
  body,
}: {
  params: UpdateVoucherParamsDTO
  body: UpdateVoucherRequestBodyDTO
}): Promise<UpdateVoucherResponseDTO> {
  return await apiCall({
    url: resolveOrganizationEndpoint({
      path: `/vouchers/${params.voucherId}`,
      organizationId: params.organizationId,
    }),
    schema: UpdateVoucherResponseDTOSchema,
    init: { method: 'PATCH', body: JSON.stringify(body) },
  })
}
