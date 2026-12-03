import {
  ItemCatalogDTOSchema,
  PaymentMethodDTOSchema,
  PerfumeDTOSchema,
  ServiceDTOSchema,
  VoucherDTOSchema,
  paginatedResponseSchema,
} from '@babehwash-laundry-beta/shared/contracts'
import { z } from 'zod/v4-mini'
import { apiCall, resolveOrganizationEndpoint } from '@/services/http'

const OrgScopeParamsDTOSchema = z.object({
  organizationId: z.optional(z.nullable(z.string().check(z.minLength(1)))),
})

const ListPaginationFieldsDTOSchema = {
  page: z.optional(z.number().check(z.int(), z.minimum(1))),
  pageSize: z.optional(z.number().check(z.int(), z.minimum(1), z.maximum(100))),
  search: z.optional(z.string().check(z.trim(), z.maxLength(120))),
}

function buildListQuery(params: {
  page?: number
  pageSize?: number
  search?: string
  outletId?: string
}): string {
  const searchParams = new URLSearchParams()
  if (params.page !== undefined) searchParams.set('page', String(params.page))
  if (params.pageSize !== undefined) searchParams.set('pageSize', String(params.pageSize))
  if (params.search) searchParams.set('search', params.search)
  if (params.outletId) searchParams.set('outletId', params.outletId)
  const qs = searchParams.toString()
  return qs ? `?${qs}` : ''
}

export const ServiceListParamsDTOSchema = z.object({
  organizationId: z.optional(z.nullable(z.string().check(z.minLength(1)))),
  outletId: z.optional(z.uuid()),
  ...ListPaginationFieldsDTOSchema,
})
export type ServiceListParamsDTO = z.infer<typeof ServiceListParamsDTOSchema>
export const ServiceListResponseDTOSchema = paginatedResponseSchema(ServiceDTOSchema)
export type ServiceListResponseDTO = z.infer<typeof ServiceListResponseDTOSchema>
export const ServiceDetailParamsDTOSchema = z.extend(OrgScopeParamsDTOSchema, {
  serviceId: z.uuid(),
})
export type ServiceDetailParamsDTO = z.infer<typeof ServiceDetailParamsDTOSchema>
export { ServiceDTOSchema }
export type ServiceDTO = z.infer<typeof ServiceDTOSchema>

export const PerfumeListParamsDTOSchema = z.object({
  organizationId: z.optional(z.nullable(z.string().check(z.minLength(1)))),
  ...ListPaginationFieldsDTOSchema,
})
export type PerfumeListParamsDTO = z.infer<typeof PerfumeListParamsDTOSchema>
export const PerfumeListResponseDTOSchema = paginatedResponseSchema(PerfumeDTOSchema)
export type PerfumeListResponseDTO = z.infer<typeof PerfumeListResponseDTOSchema>
export const PerfumeDetailParamsDTOSchema = z.extend(OrgScopeParamsDTOSchema, {
  perfumeId: z.uuid(),
})
export type PerfumeDetailParamsDTO = z.infer<typeof PerfumeDetailParamsDTOSchema>
export { PerfumeDTOSchema }
export type PerfumeDTO = z.infer<typeof PerfumeDTOSchema>

export const ItemCatalogListParamsDTOSchema = z.object({
  organizationId: z.optional(z.nullable(z.string().check(z.minLength(1)))),
  ...ListPaginationFieldsDTOSchema,
})
export type ItemCatalogListParamsDTO = z.infer<typeof ItemCatalogListParamsDTOSchema>
export const ItemCatalogListResponseDTOSchema = paginatedResponseSchema(ItemCatalogDTOSchema)
export type ItemCatalogListResponseDTO = z.infer<typeof ItemCatalogListResponseDTOSchema>
export const ItemCatalogDetailParamsDTOSchema = z.extend(OrgScopeParamsDTOSchema, {
  itemCatalogId: z.uuid(),
})
export type ItemCatalogDetailParamsDTO = z.infer<typeof ItemCatalogDetailParamsDTOSchema>
export { ItemCatalogDTOSchema }
export type ItemCatalogDTO = z.infer<typeof ItemCatalogDTOSchema>

export const PaymentMethodListParamsDTOSchema = z.object({
  organizationId: z.optional(z.nullable(z.string().check(z.minLength(1)))),
  ...ListPaginationFieldsDTOSchema,
})
export type PaymentMethodListParamsDTO = z.infer<typeof PaymentMethodListParamsDTOSchema>
export const PaymentMethodListResponseDTOSchema = paginatedResponseSchema(PaymentMethodDTOSchema)
export type PaymentMethodListResponseDTO = z.infer<typeof PaymentMethodListResponseDTOSchema>
export const PaymentMethodDetailParamsDTOSchema = z.extend(OrgScopeParamsDTOSchema, {
  paymentMethodId: z.uuid(),
})
export type PaymentMethodDetailParamsDTO = z.infer<typeof PaymentMethodDetailParamsDTOSchema>
export { PaymentMethodDTOSchema }
export type PaymentMethodDTO = z.infer<typeof PaymentMethodDTOSchema>

export const VoucherListParamsDTOSchema = z.object({
  organizationId: z.optional(z.nullable(z.string().check(z.minLength(1)))),
  ...ListPaginationFieldsDTOSchema,
})
export type VoucherListParamsDTO = z.infer<typeof VoucherListParamsDTOSchema>
export const VoucherListResponseDTOSchema = paginatedResponseSchema(VoucherDTOSchema)
export type VoucherListResponseDTO = z.infer<typeof VoucherListResponseDTOSchema>
export const VoucherDetailParamsDTOSchema = z.extend(OrgScopeParamsDTOSchema, {
  voucherId: z.uuid(),
})
export type VoucherDetailParamsDTO = z.infer<typeof VoucherDetailParamsDTOSchema>
export { VoucherDTOSchema }
export type VoucherDTO = z.infer<typeof VoucherDTOSchema>

/** Fetches paginated laundry services. */
export async function getServiceList(
  params: ServiceListParamsDTO = {},
): Promise<ServiceListResponseDTO> {
  const { organizationId, outletId, ...pagination } = params
  return await apiCall({
    url: resolveOrganizationEndpoint({
      path: `/services${buildListQuery({ ...pagination, outletId })}`,
      organizationId,
    }),
    schema: ServiceListResponseDTOSchema,
    init: { method: 'GET' },
  })
}

/** Fetches a single service by ID. */
export async function getService(params: ServiceDetailParamsDTO): Promise<ServiceDTO> {
  return await apiCall({
    url: resolveOrganizationEndpoint({
      path: `/services/${params.serviceId}`,
      organizationId: params.organizationId,
    }),
    schema: ServiceDTOSchema,
    init: { method: 'GET' },
  })
}

/** Fetches paginated perfumes. */
export async function getPerfumeList(
  params: PerfumeListParamsDTO = {},
): Promise<PerfumeListResponseDTO> {
  const { organizationId, ...pagination } = params
  return await apiCall({
    url: resolveOrganizationEndpoint({
      path: `/perfumes${buildListQuery(pagination)}`,
      organizationId,
    }),
    schema: PerfumeListResponseDTOSchema,
    init: { method: 'GET' },
  })
}

/** Fetches a single perfume by ID. */
export async function getPerfume(params: PerfumeDetailParamsDTO): Promise<PerfumeDTO> {
  return await apiCall({
    url: resolveOrganizationEndpoint({
      path: `/perfumes/${params.perfumeId}`,
      organizationId: params.organizationId,
    }),
    schema: PerfumeDTOSchema,
    init: { method: 'GET' },
  })
}

/** Fetches paginated item catalog entries. */
export async function getItemCatalogList(
  params: ItemCatalogListParamsDTO = {},
): Promise<ItemCatalogListResponseDTO> {
  const { organizationId, ...pagination } = params
  return await apiCall({
    url: resolveOrganizationEndpoint({
      path: `/item-catalog${buildListQuery(pagination)}`,
      organizationId,
    }),
    schema: ItemCatalogListResponseDTOSchema,
    init: { method: 'GET' },
  })
}

/** Fetches a single item catalog entry by ID. */
export async function getItemCatalog(params: ItemCatalogDetailParamsDTO): Promise<ItemCatalogDTO> {
  return await apiCall({
    url: resolveOrganizationEndpoint({
      path: `/item-catalog/${params.itemCatalogId}`,
      organizationId: params.organizationId,
    }),
    schema: ItemCatalogDTOSchema,
    init: { method: 'GET' },
  })
}

/** Fetches paginated payment methods. */
export async function getPaymentMethodList(
  params: PaymentMethodListParamsDTO = {},
): Promise<PaymentMethodListResponseDTO> {
  const { organizationId, ...pagination } = params
  return await apiCall({
    url: resolveOrganizationEndpoint({
      path: `/payment-methods${buildListQuery(pagination)}`,
      organizationId,
    }),
    schema: PaymentMethodListResponseDTOSchema,
    init: { method: 'GET' },
  })
}

/** Fetches a single payment method by ID. */
export async function getPaymentMethod(
  params: PaymentMethodDetailParamsDTO,
): Promise<PaymentMethodDTO> {
  return await apiCall({
    url: resolveOrganizationEndpoint({
      path: `/payment-methods/${params.paymentMethodId}`,
      organizationId: params.organizationId,
    }),
    schema: PaymentMethodDTOSchema,
    init: { method: 'GET' },
  })
}

/** Fetches paginated vouchers. */
export async function getVoucherList(
  params: VoucherListParamsDTO = {},
): Promise<VoucherListResponseDTO> {
  const { organizationId, ...pagination } = params
  return await apiCall({
    url: resolveOrganizationEndpoint({
      path: `/vouchers${buildListQuery(pagination)}`,
      organizationId,
    }),
    schema: VoucherListResponseDTOSchema,
    init: { method: 'GET' },
  })
}

/** Fetches a single voucher by ID. */
export async function getVoucher(params: VoucherDetailParamsDTO): Promise<VoucherDTO> {
  return await apiCall({
    url: resolveOrganizationEndpoint({
      path: `/vouchers/${params.voucherId}`,
      organizationId: params.organizationId,
    }),
    schema: VoucherDTOSchema,
    init: { method: 'GET' },
  })
}
