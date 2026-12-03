import {
  CustomerDTOSchema,
  OrderSummaryDTOSchema,
  paginatedResponseSchema,
} from '@babehwash-laundry-beta/shared/contracts'
import { z } from 'zod/v4-mini'
import { apiCall, resolveOrganizationEndpoint } from '@/services/http'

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

const listPaginationFields = {
  page: z.optional(z.number().check(z.int(), z.minimum(1))),
  pageSize: z.optional(z.number().check(z.int(), z.minimum(1), z.maximum(100))),
  search: z.optional(z.string().check(z.trim(), z.maxLength(120))),
}

export const CustomerListParamsDTOSchema = z.object({
  organizationId: z.optional(z.nullable(z.string().check(z.minLength(1)))),
  outletId: z.optional(z.uuid()),
  ...listPaginationFields,
})
export type CustomerListParamsDTO = z.infer<typeof CustomerListParamsDTOSchema>
export const CustomerListResponseDTOSchema = paginatedResponseSchema(CustomerDTOSchema)
export type CustomerListResponseDTO = z.infer<typeof CustomerListResponseDTOSchema>

export const CustomerDetailParamsDTOSchema = z.object({
  customerId: z.uuid(),
  organizationId: z.optional(z.nullable(z.string().check(z.minLength(1)))),
})
export type CustomerDetailParamsDTO = z.infer<typeof CustomerDetailParamsDTOSchema>
export { CustomerDTOSchema }
export type CustomerDTO = z.infer<typeof CustomerDTOSchema>

export const CustomerOrderListParamsDTOSchema = z.object({
  customerId: z.uuid(),
  organizationId: z.optional(z.nullable(z.string().check(z.minLength(1)))),
  ...listPaginationFields,
})
export type CustomerOrderListParamsDTO = z.infer<typeof CustomerOrderListParamsDTOSchema>
export const CustomerOrderListResponseDTOSchema = paginatedResponseSchema(OrderSummaryDTOSchema)
export type CustomerOrderListResponseDTO = z.infer<typeof CustomerOrderListResponseDTOSchema>

/** Fetches a paginated customer directory. */
export async function getCustomerList(
  params: CustomerListParamsDTO = {},
): Promise<CustomerListResponseDTO> {
  const { organizationId, outletId, ...pagination } = params
  return await apiCall({
    url: resolveOrganizationEndpoint({
      path: `/customers${buildListQuery({ ...pagination, outletId })}`,
      organizationId,
    }),
    schema: CustomerListResponseDTOSchema,
    init: { method: 'GET' },
  })
}

/** Fetches a single customer by ID. */
export async function getCustomer(params: CustomerDetailParamsDTO): Promise<CustomerDTO> {
  return await apiCall({
    url: resolveOrganizationEndpoint({
      path: `/customers/${params.customerId}`,
      organizationId: params.organizationId,
    }),
    schema: CustomerDTOSchema,
    init: { method: 'GET' },
  })
}

/** Fetches paginated orders belonging to a customer. */
export async function getCustomerOrderList(
  params: CustomerOrderListParamsDTO,
): Promise<CustomerOrderListResponseDTO> {
  const { organizationId, customerId, ...pagination } = params
  return await apiCall({
    url: resolveOrganizationEndpoint({
      path: `/customers/${customerId}/orders${buildListQuery(pagination)}`,
      organizationId,
    }),
    schema: CustomerOrderListResponseDTOSchema,
    init: { method: 'GET' },
  })
}
