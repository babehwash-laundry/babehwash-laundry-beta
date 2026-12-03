import {
  InventoryItemDTOSchema,
  InventoryMovementDTOSchema,
  ServiceInventoryUsageDTOSchema,
  paginatedResponseSchema,
} from '@babehwash-laundry-beta/shared/contracts'
import { z } from 'zod/v4-mini'
import { apiCall, resolveOrganizationEndpoint } from '@/services/http'

function buildListQuery(params: {
  page?: number
  pageSize?: number
  search?: string
  outletId?: string
  serviceId?: string
  inventoryItemId?: string
}): string {
  const searchParams = new URLSearchParams()
  if (params.page !== undefined) searchParams.set('page', String(params.page))
  if (params.pageSize !== undefined) searchParams.set('pageSize', String(params.pageSize))
  if (params.search) searchParams.set('search', params.search)
  if (params.outletId) searchParams.set('outletId', params.outletId)
  if (params.serviceId) searchParams.set('serviceId', params.serviceId)
  if (params.inventoryItemId) searchParams.set('inventoryItemId', params.inventoryItemId)
  const qs = searchParams.toString()
  return qs ? `?${qs}` : ''
}

const listPaginationFields = {
  page: z.optional(z.number().check(z.int(), z.minimum(1))),
  pageSize: z.optional(z.number().check(z.int(), z.minimum(1), z.maximum(100))),
  search: z.optional(z.string().check(z.trim(), z.maxLength(120))),
}

export const InventoryItemListParamsDTOSchema = z.object({
  organizationId: z.optional(z.nullable(z.string().check(z.minLength(1)))),
  outletId: z.optional(z.uuid()),
  ...listPaginationFields,
})
export type InventoryItemListParamsDTO = z.infer<typeof InventoryItemListParamsDTOSchema>
export const InventoryItemListResponseDTOSchema = paginatedResponseSchema(InventoryItemDTOSchema)
export type InventoryItemListResponseDTO = z.infer<typeof InventoryItemListResponseDTOSchema>

export const InventoryItemDetailParamsDTOSchema = z.object({
  inventoryItemId: z.uuid(),
  organizationId: z.optional(z.nullable(z.string().check(z.minLength(1)))),
})
export type InventoryItemDetailParamsDTO = z.infer<typeof InventoryItemDetailParamsDTOSchema>
export { InventoryItemDTOSchema }
export type InventoryItemDTO = z.infer<typeof InventoryItemDTOSchema>

export const ServiceInventoryUsageListParamsDTOSchema = z.object({
  organizationId: z.optional(z.nullable(z.string().check(z.minLength(1)))),
  serviceId: z.optional(z.uuid()),
  ...listPaginationFields,
})
export type ServiceInventoryUsageListParamsDTO = z.infer<
  typeof ServiceInventoryUsageListParamsDTOSchema
>
export const ServiceInventoryUsageListResponseDTOSchema = paginatedResponseSchema(
  ServiceInventoryUsageDTOSchema,
)
export type ServiceInventoryUsageListResponseDTO = z.infer<
  typeof ServiceInventoryUsageListResponseDTOSchema
>
export { ServiceInventoryUsageDTOSchema }
export type ServiceInventoryUsageDTO = z.infer<typeof ServiceInventoryUsageDTOSchema>

export const InventoryMovementListParamsDTOSchema = z.object({
  organizationId: z.optional(z.nullable(z.string().check(z.minLength(1)))),
  outletId: z.optional(z.uuid()),
  inventoryItemId: z.optional(z.uuid()),
  ...listPaginationFields,
})
export type InventoryMovementListParamsDTO = z.infer<typeof InventoryMovementListParamsDTOSchema>
export const InventoryMovementListResponseDTOSchema = paginatedResponseSchema(
  InventoryMovementDTOSchema,
)
export type InventoryMovementListResponseDTO = z.infer<
  typeof InventoryMovementListResponseDTOSchema
>
export { InventoryMovementDTOSchema }
export type InventoryMovementDTO = z.infer<typeof InventoryMovementDTOSchema>

/** Fetches paginated inventory items. */
export async function getInventoryItemList(
  params: InventoryItemListParamsDTO = {},
): Promise<InventoryItemListResponseDTO> {
  const { organizationId, outletId, ...pagination } = params
  return await apiCall({
    url: resolveOrganizationEndpoint({
      path: `/inventory/items${buildListQuery({ ...pagination, outletId })}`,
      organizationId,
    }),
    schema: InventoryItemListResponseDTOSchema,
    init: { method: 'GET' },
  })
}

/** Fetches a single inventory item by ID. */
export async function getInventoryItem(
  params: InventoryItemDetailParamsDTO,
): Promise<InventoryItemDTO> {
  return await apiCall({
    url: resolveOrganizationEndpoint({
      path: `/inventory/items/${params.inventoryItemId}`,
      organizationId: params.organizationId,
    }),
    schema: InventoryItemDTOSchema,
    init: { method: 'GET' },
  })
}

/** Fetches paginated service inventory usage recipes. */
export async function getServiceInventoryUsageList(
  params: ServiceInventoryUsageListParamsDTO = {},
): Promise<ServiceInventoryUsageListResponseDTO> {
  const { organizationId, serviceId, ...pagination } = params
  return await apiCall({
    url: resolveOrganizationEndpoint({
      path: `/inventory/usages${buildListQuery({ ...pagination, serviceId })}`,
      organizationId,
    }),
    schema: ServiceInventoryUsageListResponseDTOSchema,
    init: { method: 'GET' },
  })
}

/** Fetches paginated inventory movement ledger entries. */
export async function getInventoryMovementList(
  params: InventoryMovementListParamsDTO = {},
): Promise<InventoryMovementListResponseDTO> {
  const { organizationId, outletId, inventoryItemId, ...pagination } = params
  return await apiCall({
    url: resolveOrganizationEndpoint({
      path: `/inventory/movements${buildListQuery({ ...pagination, outletId, inventoryItemId })}`,
      organizationId,
    }),
    schema: InventoryMovementListResponseDTOSchema,
    init: { method: 'GET' },
  })
}
