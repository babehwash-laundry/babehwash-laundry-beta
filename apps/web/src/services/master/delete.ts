import { z } from 'zod/v4-mini'
import { apiCall, resolveOrganizationEndpoint } from '@/services/http'

const OrgScopeParamsDTOSchema = z.object({
  organizationId: z.optional(z.nullable(z.string().check(z.minLength(1)))),
})

export const DeleteMasterResponseDTOSchema = z.object({
  ok: z.literal(true),
})
export type DeleteMasterResponseDTO = z.infer<typeof DeleteMasterResponseDTOSchema>

export const DeleteServiceParamsDTOSchema = z.extend(OrgScopeParamsDTOSchema, {
  serviceId: z.uuid(),
})
export type DeleteServiceParamsDTO = z.infer<typeof DeleteServiceParamsDTOSchema>

export const DeletePerfumeParamsDTOSchema = z.extend(OrgScopeParamsDTOSchema, {
  perfumeId: z.uuid(),
})
export type DeletePerfumeParamsDTO = z.infer<typeof DeletePerfumeParamsDTOSchema>

export const DeleteItemCatalogParamsDTOSchema = z.extend(OrgScopeParamsDTOSchema, {
  itemCatalogId: z.uuid(),
})
export type DeleteItemCatalogParamsDTO = z.infer<typeof DeleteItemCatalogParamsDTOSchema>

export const DeletePaymentMethodParamsDTOSchema = z.extend(OrgScopeParamsDTOSchema, {
  paymentMethodId: z.uuid(),
})
export type DeletePaymentMethodParamsDTO = z.infer<typeof DeletePaymentMethodParamsDTOSchema>

export const DeleteVoucherParamsDTOSchema = z.extend(OrgScopeParamsDTOSchema, {
  voucherId: z.uuid(),
})
export type DeleteVoucherParamsDTO = z.infer<typeof DeleteVoucherParamsDTOSchema>

/** Soft-deletes a laundry service. */
export async function deleteService(
  params: DeleteServiceParamsDTO,
): Promise<DeleteMasterResponseDTO> {
  return await apiCall({
    url: resolveOrganizationEndpoint({
      path: `/services/${params.serviceId}`,
      organizationId: params.organizationId,
    }),
    schema: DeleteMasterResponseDTOSchema,
    init: { method: 'DELETE' },
  })
}

/** Soft-deletes a perfume. */
export async function deletePerfume(
  params: DeletePerfumeParamsDTO,
): Promise<DeleteMasterResponseDTO> {
  return await apiCall({
    url: resolveOrganizationEndpoint({
      path: `/perfumes/${params.perfumeId}`,
      organizationId: params.organizationId,
    }),
    schema: DeleteMasterResponseDTOSchema,
    init: { method: 'DELETE' },
  })
}

/** Soft-deletes an item catalog entry. */
export async function deleteItemCatalog(
  params: DeleteItemCatalogParamsDTO,
): Promise<DeleteMasterResponseDTO> {
  return await apiCall({
    url: resolveOrganizationEndpoint({
      path: `/item-catalog/${params.itemCatalogId}`,
      organizationId: params.organizationId,
    }),
    schema: DeleteMasterResponseDTOSchema,
    init: { method: 'DELETE' },
  })
}

/** Soft-deletes a payment method. */
export async function deletePaymentMethod(
  params: DeletePaymentMethodParamsDTO,
): Promise<DeleteMasterResponseDTO> {
  return await apiCall({
    url: resolveOrganizationEndpoint({
      path: `/payment-methods/${params.paymentMethodId}`,
      organizationId: params.organizationId,
    }),
    schema: DeleteMasterResponseDTOSchema,
    init: { method: 'DELETE' },
  })
}

/** Soft-deletes a voucher. */
export async function deleteVoucher(
  params: DeleteVoucherParamsDTO,
): Promise<DeleteMasterResponseDTO> {
  return await apiCall({
    url: resolveOrganizationEndpoint({
      path: `/vouchers/${params.voucherId}`,
      organizationId: params.organizationId,
    }),
    schema: DeleteMasterResponseDTOSchema,
    init: { method: 'DELETE' },
  })
}
