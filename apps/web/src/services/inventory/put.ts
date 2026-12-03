import {
  ServiceInventoryUsageDTOSchema,
  UpsertServiceInventoryUsageInputDTOSchema,
} from '@babehwash-laundry-beta/shared/contracts'
import { z } from 'zod/v4-mini'
import { apiCall, resolveOrganizationEndpoint } from '@/services/http'

export const UpsertServiceInventoryUsageParamsDTOSchema = z.object({
  organizationId: z.optional(z.nullable(z.string().check(z.minLength(1)))),
})
export type UpsertServiceInventoryUsageParamsDTO = z.infer<
  typeof UpsertServiceInventoryUsageParamsDTOSchema
>

export { UpsertServiceInventoryUsageInputDTOSchema }
export type UpsertServiceInventoryUsageRequestBodyDTO = z.infer<
  typeof UpsertServiceInventoryUsageInputDTOSchema
>
export const UpsertServiceInventoryUsageResponseDTOSchema = ServiceInventoryUsageDTOSchema
export type UpsertServiceInventoryUsageResponseDTO = z.infer<
  typeof UpsertServiceInventoryUsageResponseDTOSchema
>

/** Creates or updates a service inventory usage recipe. */
export async function upsertServiceInventoryUsage({
  params,
  body,
}: {
  params?: UpsertServiceInventoryUsageParamsDTO
  body: UpsertServiceInventoryUsageRequestBodyDTO
}): Promise<UpsertServiceInventoryUsageResponseDTO> {
  return await apiCall({
    url: resolveOrganizationEndpoint({
      path: '/inventory/usages',
      organizationId: params?.organizationId,
    }),
    schema: UpsertServiceInventoryUsageResponseDTOSchema,
    init: { method: 'PUT', body: JSON.stringify(body) },
  })
}
