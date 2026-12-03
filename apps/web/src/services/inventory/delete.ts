import { z } from 'zod/v4-mini'
import { apiCall, resolveOrganizationEndpoint } from '@/services/http'

export const DeleteInventoryResponseDTOSchema = z.object({
  ok: z.literal(true),
})
export type DeleteInventoryResponseDTO = z.infer<typeof DeleteInventoryResponseDTOSchema>

export const DeleteInventoryItemParamsDTOSchema = z.object({
  inventoryItemId: z.uuid(),
  organizationId: z.optional(z.nullable(z.string().check(z.minLength(1)))),
})
export type DeleteInventoryItemParamsDTO = z.infer<typeof DeleteInventoryItemParamsDTOSchema>

export const DeleteServiceInventoryUsageParamsDTOSchema = z.object({
  usageId: z.uuid(),
  organizationId: z.optional(z.nullable(z.string().check(z.minLength(1)))),
})
export type DeleteServiceInventoryUsageParamsDTO = z.infer<
  typeof DeleteServiceInventoryUsageParamsDTOSchema
>

/** Soft-deletes an inventory item. */
export async function deleteInventoryItem(
  params: DeleteInventoryItemParamsDTO,
): Promise<DeleteInventoryResponseDTO> {
  return await apiCall({
    url: resolveOrganizationEndpoint({
      path: `/inventory/items/${params.inventoryItemId}`,
      organizationId: params.organizationId,
    }),
    schema: DeleteInventoryResponseDTOSchema,
    init: { method: 'DELETE' },
  })
}

/** Deletes a service inventory usage recipe. */
export async function deleteServiceInventoryUsage(
  params: DeleteServiceInventoryUsageParamsDTO,
): Promise<DeleteInventoryResponseDTO> {
  return await apiCall({
    url: resolveOrganizationEndpoint({
      path: `/inventory/usages/${params.usageId}`,
      organizationId: params.organizationId,
    }),
    schema: DeleteInventoryResponseDTOSchema,
    init: { method: 'DELETE' },
  })
}
