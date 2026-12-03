import {
  DeliveryTaskDTOSchema,
  DeliveryTaskStatusDTOSchema,
  DeliveryTaskTypeDTOSchema,
  paginatedResponseSchema,
} from '@babehwash-laundry-beta/shared/contracts'
import { z } from 'zod/v4-mini'
import { apiCall, resolveOrganizationEndpoint } from '@/services/http'

function buildDeliveryListQuery(params: {
  page?: number
  pageSize?: number
  search?: string
  outletId?: string
  courierUserId?: string
  taskType?: string
  status?: string
}): string {
  const searchParams = new URLSearchParams()
  if (params.page !== undefined) searchParams.set('page', String(params.page))
  if (params.pageSize !== undefined) searchParams.set('pageSize', String(params.pageSize))
  if (params.search) searchParams.set('search', params.search)
  if (params.outletId) searchParams.set('outletId', params.outletId)
  if (params.courierUserId) searchParams.set('courierUserId', params.courierUserId)
  if (params.taskType) searchParams.set('taskType', params.taskType)
  if (params.status) searchParams.set('status', params.status)
  const qs = searchParams.toString()
  return qs ? `?${qs}` : ''
}

export const DeliveryTaskListQueryParamsDTOSchema = z.object({
  organizationId: z.optional(z.nullable(z.string().check(z.minLength(1)))),
  page: z.optional(z.number().check(z.int(), z.minimum(1))),
  pageSize: z.optional(z.number().check(z.int(), z.minimum(1), z.maximum(100))),
  search: z.optional(z.string().check(z.trim(), z.maxLength(120))),
  outletId: z.optional(z.uuid()),
  courierUserId: z.optional(z.uuid()),
  taskType: z.optional(DeliveryTaskTypeDTOSchema),
  status: z.optional(DeliveryTaskStatusDTOSchema),
})
export type DeliveryTaskListQueryParamsDTO = z.infer<typeof DeliveryTaskListQueryParamsDTOSchema>
export const DeliveryTaskListResponseDTOSchema = paginatedResponseSchema(DeliveryTaskDTOSchema)
export type DeliveryTaskListResponseDTO = z.infer<typeof DeliveryTaskListResponseDTOSchema>

export const DeliveryTaskDetailParamsDTOSchema = z.object({
  taskId: z.uuid(),
  organizationId: z.optional(z.nullable(z.string().check(z.minLength(1)))),
})
export type DeliveryTaskDetailParamsDTO = z.infer<typeof DeliveryTaskDetailParamsDTOSchema>
export { DeliveryTaskDTOSchema }
export type DeliveryTaskDTO = z.infer<typeof DeliveryTaskDTOSchema>

/** Fetches paginated courier delivery tasks. */
export async function getDeliveryTaskList(
  params: DeliveryTaskListQueryParamsDTO = {},
): Promise<DeliveryTaskListResponseDTO> {
  const { organizationId, ...filters } = params
  return await apiCall({
    url: resolveOrganizationEndpoint({
      path: `/deliveries${buildDeliveryListQuery(filters)}`,
      organizationId,
    }),
    schema: DeliveryTaskListResponseDTOSchema,
    init: { method: 'GET' },
  })
}

/** Fetches a single delivery task by ID. */
export async function getDeliveryTask(
  params: DeliveryTaskDetailParamsDTO,
): Promise<DeliveryTaskDTO> {
  return await apiCall({
    url: resolveOrganizationEndpoint({
      path: `/deliveries/${params.taskId}`,
      organizationId: params.organizationId,
    }),
    schema: DeliveryTaskDTOSchema,
    init: { method: 'GET' },
  })
}
