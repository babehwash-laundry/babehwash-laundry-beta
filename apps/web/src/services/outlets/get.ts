import { OutletDTOSchema, paginatedResponseSchema } from '@babehwash-laundry-beta/shared/contracts'
import { z } from 'zod/v4-mini'
import { apiBlobCall, apiCall, resolveOrganizationEndpoint } from '@/services/http'

export const OutletListParamsDTOSchema = z.object({
  organizationId: z.optional(z.nullable(z.string().check(z.minLength(1)))),
  page: z.optional(z.number().check(z.int(), z.minimum(1))),
  pageSize: z.optional(z.number().check(z.int(), z.minimum(1), z.maximum(100))),
  search: z.optional(z.string().check(z.trim(), z.maxLength(120))),
})

export type OutletListParamsDTO = z.infer<typeof OutletListParamsDTOSchema>

export const OutletListResponseDTOSchema = paginatedResponseSchema(OutletDTOSchema)
export type OutletListResponseDTO = z.infer<typeof OutletListResponseDTOSchema>

export const OutletDetailParamsDTOSchema = z.object({
  outletId: z.uuid(),
  organizationId: z.optional(z.nullable(z.string().check(z.minLength(1)))),
})

export type OutletDetailParamsDTO = z.infer<typeof OutletDetailParamsDTOSchema>

export { OutletDTOSchema }
export type OutletDTO = z.infer<typeof OutletDTOSchema>

function buildPaginationQuery(params: {
  page?: number
  pageSize?: number
  search?: string
}): string {
  const searchParams = new URLSearchParams()
  if (params.page !== undefined) searchParams.set('page', String(params.page))
  if (params.pageSize !== undefined) searchParams.set('pageSize', String(params.pageSize))
  if (params.search) searchParams.set('search', params.search)
  const qs = searchParams.toString()
  return qs ? `?${qs}` : ''
}

/** Fetches a paginated outlet list for the active or specified organization. */
export async function getOutletList(
  params: OutletListParamsDTO = {},
): Promise<OutletListResponseDTO> {
  const { organizationId, ...pagination } = params
  return await apiCall({
    url: resolveOrganizationEndpoint({
      path: `/outlets${buildPaginationQuery(pagination)}`,
      organizationId,
    }),
    schema: OutletListResponseDTOSchema,
    init: { method: 'GET' },
  })
}

/** Fetches a single outlet by ID. */
export async function getOutlet(params: OutletDetailParamsDTO): Promise<OutletDTO> {
  return await apiCall({
    url: resolveOrganizationEndpoint({
      path: `/outlets/${params.outletId}`,
      organizationId: params.organizationId,
    }),
    schema: OutletDTOSchema,
    init: { method: 'GET' },
  })
}

/** Downloads the outlet logo image blob when present. */
export async function getOutletLogo(params: OutletDetailParamsDTO): Promise<Blob> {
  return await apiBlobCall({
    url: resolveOrganizationEndpoint({
      path: `/outlets/${params.outletId}/logo`,
      organizationId: params.organizationId,
    }),
    init: { method: 'GET' },
    fallbackErrorMessage: 'Logo outlet tidak ditemukan.',
  })
}
