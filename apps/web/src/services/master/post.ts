import {
  CreateItemCatalogInputDTOSchema,
  CreatePaymentMethodInputDTOSchema,
  CreatePerfumeInputDTOSchema,
  CreateServiceInputDTOSchema,
  CreateVoucherInputDTOSchema,
  ItemCatalogDTOSchema,
  PaymentMethodDTOSchema,
  PerfumeDTOSchema,
  ServiceDTOSchema,
  VoucherDTOSchema,
} from '@babehwash-laundry-beta/shared/contracts'
import { z } from 'zod/v4-mini'
import { apiCall, resolveOrganizationEndpoint } from '@/services/http'

export const CreateMasterParamsDTOSchema = z.object({
  organizationId: z.optional(z.nullable(z.string().check(z.minLength(1)))),
})
export type CreateMasterParamsDTO = z.infer<typeof CreateMasterParamsDTOSchema>

export { CreateServiceInputDTOSchema }
export type CreateServiceRequestBodyDTO = z.infer<typeof CreateServiceInputDTOSchema>
export const CreateServiceResponseDTOSchema = ServiceDTOSchema
export type CreateServiceResponseDTO = z.infer<typeof CreateServiceResponseDTOSchema>

export { CreatePerfumeInputDTOSchema }
export type CreatePerfumeRequestBodyDTO = z.infer<typeof CreatePerfumeInputDTOSchema>
export const CreatePerfumeResponseDTOSchema = PerfumeDTOSchema
export type CreatePerfumeResponseDTO = z.infer<typeof CreatePerfumeResponseDTOSchema>

export { CreateItemCatalogInputDTOSchema }
export type CreateItemCatalogRequestBodyDTO = z.infer<typeof CreateItemCatalogInputDTOSchema>
export const CreateItemCatalogResponseDTOSchema = ItemCatalogDTOSchema
export type CreateItemCatalogResponseDTO = z.infer<typeof CreateItemCatalogResponseDTOSchema>

export { CreatePaymentMethodInputDTOSchema }
export type CreatePaymentMethodRequestBodyDTO = z.infer<typeof CreatePaymentMethodInputDTOSchema>
export const CreatePaymentMethodResponseDTOSchema = PaymentMethodDTOSchema
export type CreatePaymentMethodResponseDTO = z.infer<typeof CreatePaymentMethodResponseDTOSchema>

export { CreateVoucherInputDTOSchema }
export type CreateVoucherRequestBodyDTO = z.infer<typeof CreateVoucherInputDTOSchema>
export const CreateVoucherResponseDTOSchema = VoucherDTOSchema
export type CreateVoucherResponseDTO = z.infer<typeof CreateVoucherResponseDTOSchema>

/** Creates a laundry service. */
export async function createService({
  params,
  body,
}: {
  params?: CreateMasterParamsDTO
  body: CreateServiceRequestBodyDTO
}): Promise<CreateServiceResponseDTO> {
  return await apiCall({
    url: resolveOrganizationEndpoint({
      path: '/services',
      organizationId: params?.organizationId,
    }),
    schema: CreateServiceResponseDTOSchema,
    init: { method: 'POST', body: JSON.stringify(body) },
  })
}

/** Creates a perfume option. */
export async function createPerfume({
  params,
  body,
}: {
  params?: CreateMasterParamsDTO
  body: CreatePerfumeRequestBodyDTO
}): Promise<CreatePerfumeResponseDTO> {
  return await apiCall({
    url: resolveOrganizationEndpoint({
      path: '/perfumes',
      organizationId: params?.organizationId,
    }),
    schema: CreatePerfumeResponseDTOSchema,
    init: { method: 'POST', body: JSON.stringify(body) },
  })
}

/** Creates an item catalog entry. */
export async function createItemCatalog({
  params,
  body,
}: {
  params?: CreateMasterParamsDTO
  body: CreateItemCatalogRequestBodyDTO
}): Promise<CreateItemCatalogResponseDTO> {
  return await apiCall({
    url: resolveOrganizationEndpoint({
      path: '/item-catalog',
      organizationId: params?.organizationId,
    }),
    schema: CreateItemCatalogResponseDTOSchema,
    init: { method: 'POST', body: JSON.stringify(body) },
  })
}

/** Creates a payment method. */
export async function createPaymentMethod({
  params,
  body,
}: {
  params?: CreateMasterParamsDTO
  body: CreatePaymentMethodRequestBodyDTO
}): Promise<CreatePaymentMethodResponseDTO> {
  return await apiCall({
    url: resolveOrganizationEndpoint({
      path: '/payment-methods',
      organizationId: params?.organizationId,
    }),
    schema: CreatePaymentMethodResponseDTOSchema,
    init: { method: 'POST', body: JSON.stringify(body) },
  })
}

/** Creates a voucher. */
export async function createVoucher({
  params,
  body,
}: {
  params?: CreateMasterParamsDTO
  body: CreateVoucherRequestBodyDTO
}): Promise<CreateVoucherResponseDTO> {
  return await apiCall({
    url: resolveOrganizationEndpoint({
      path: '/vouchers',
      organizationId: params?.organizationId,
    }),
    schema: CreateVoucherResponseDTOSchema,
    init: { method: 'POST', body: JSON.stringify(body) },
  })
}
