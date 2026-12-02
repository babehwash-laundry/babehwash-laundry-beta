import {
  AuditActionDTOSchema,
  AuditEntityTypeDTOSchema,
  AuditLogPageResponseDTOSchema,
} from '@babehwash-laundry-beta/shared/contracts'
import { z } from 'zod/v4-mini'
import { apiCall, resolveOrganizationEndpoint } from '@/services/http'

export const AuditLogListParamsDTOSchema = z.object({
  organizationId: z.optional(z.nullable(z.string().check(z.minLength(1)))),
  limit: z.optional(z.number().check(z.int(), z.minimum(1), z.maximum(100))),
  offset: z.optional(z.number().check(z.int(), z.minimum(0))),
  entityType: z.optional(AuditEntityTypeDTOSchema),
  action: z.optional(AuditActionDTOSchema),
  actorUserId: z.optional(z.string().check(z.minLength(1))),
  entityId: z.optional(z.string().check(z.minLength(1))),
  from: z.optional(z.string().check(z.minLength(1))),
  to: z.optional(z.string().check(z.minLength(1))),
})

export type AuditLogListParamsDTO = z.infer<typeof AuditLogListParamsDTOSchema>

export const AuditLogListResponseDTOSchema = AuditLogPageResponseDTOSchema
export type AuditLogListResponseDTO = z.infer<typeof AuditLogListResponseDTOSchema>

function buildAuditLogListQueryString(params: AuditLogListParamsDTO): string {
  const searchParams = new URLSearchParams()
  if (params.limit !== undefined) searchParams.set('limit', String(params.limit))
  if (params.offset !== undefined) searchParams.set('offset', String(params.offset))
  if (params.entityType) searchParams.set('entityType', params.entityType)
  if (params.action) searchParams.set('action', params.action)
  if (params.actorUserId) searchParams.set('actorUserId', params.actorUserId)
  if (params.entityId) searchParams.set('entityId', params.entityId)
  if (params.from) searchParams.set('from', params.from)
  if (params.to) searchParams.set('to', params.to)
  const qs = searchParams.toString()
  return qs ? `?${qs}` : ''
}

/** Fetches paginated audit logs for the specified or active organization. */
export async function getAuditLogList(
  params: AuditLogListParamsDTO = {},
): Promise<AuditLogListResponseDTO> {
  const qs = buildAuditLogListQueryString(params)
  return await apiCall({
    url: resolveOrganizationEndpoint({
      path: `/audit-logs${qs}`,
      organizationId: params.organizationId,
    }),
    schema: AuditLogListResponseDTOSchema,
    init: { method: 'GET' },
  })
}
