import {
  ProductionLookupParamsDTOSchema,
  ProductionOrderDetailDTOSchema,
  ProductionQueueItemDTOSchema,
  paginatedResponseSchema,
} from '@babehwash-laundry-beta/shared/contracts'
import { z } from 'zod/v4-mini'
import { apiCall, resolveOrganizationEndpoint } from '@/services/http'

function buildQueueQuery(params: {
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

export const ProductionQueueParamsDTOSchema = z.object({
  organizationId: z.optional(z.nullable(z.string().check(z.minLength(1)))),
  outletId: z.optional(z.uuid()),
  page: z.optional(z.number().check(z.int(), z.minimum(1))),
  pageSize: z.optional(z.number().check(z.int(), z.minimum(1), z.maximum(100))),
  search: z.optional(z.string().check(z.trim(), z.maxLength(120))),
})
export type ProductionQueueParamsDTO = z.infer<typeof ProductionQueueParamsDTOSchema>
export const ProductionQueueResponseDTOSchema = paginatedResponseSchema(
  ProductionQueueItemDTOSchema,
)
export type ProductionQueueResponseDTO = z.infer<typeof ProductionQueueResponseDTOSchema>
export { ProductionQueueItemDTOSchema }
export type ProductionQueueItemDTO = z.infer<typeof ProductionQueueItemDTOSchema>

export const ProductionLookupQueryParamsDTOSchema = z.extend(ProductionLookupParamsDTOSchema, {
  organizationId: z.optional(z.nullable(z.string().check(z.minLength(1)))),
})
export type ProductionLookupQueryParamsDTO = z.infer<typeof ProductionLookupQueryParamsDTOSchema>
export const ProductionLookupResponseDTOSchema = ProductionOrderDetailDTOSchema
export type ProductionLookupResponseDTO = z.infer<typeof ProductionLookupResponseDTOSchema>
export { ProductionOrderDetailDTOSchema }
export type ProductionOrderDetailDTO = z.infer<typeof ProductionOrderDetailDTOSchema>

/** Fetches the workshop production queue. */
export async function getProductionQueue(
  params: ProductionQueueParamsDTO = {},
): Promise<ProductionQueueResponseDTO> {
  const { organizationId, outletId, ...pagination } = params
  return await apiCall({
    url: resolveOrganizationEndpoint({
      path: `/production/queue${buildQueueQuery({ ...pagination, outletId })}`,
      organizationId,
    }),
    schema: ProductionQueueResponseDTOSchema,
    init: { method: 'GET' },
  })
}

/** Looks up a production order by QR payload or order number (full checklist payload). */
export async function lookupProductionOrder(
  params: ProductionLookupQueryParamsDTO,
): Promise<ProductionLookupResponseDTO> {
  const searchParams = new URLSearchParams()
  searchParams.set('qrOrOrderNumber', params.qrOrOrderNumber)
  if (params.outletId) searchParams.set('outletId', params.outletId)
  return await apiCall({
    url: resolveOrganizationEndpoint({
      path: `/production/lookup?${searchParams.toString()}`,
      organizationId: params.organizationId,
    }),
    schema: ProductionLookupResponseDTOSchema,
    init: { method: 'GET' },
  })
}
