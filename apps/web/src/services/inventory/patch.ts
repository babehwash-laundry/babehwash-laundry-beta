import { InventoryItemDTOSchema } from '@babehwash-laundry-beta/shared/contracts'
import { z } from 'zod/v4-mini'
import { apiCall, resolveOrganizationEndpoint } from '@/services/http'

export const UpdateInventoryItemParamsDTOSchema = z.object({
  inventoryItemId: z.uuid(),
  organizationId: z.optional(z.nullable(z.string().check(z.minLength(1)))),
})
export type UpdateInventoryItemParamsDTO = z.infer<typeof UpdateInventoryItemParamsDTOSchema>

export const UpdateInventoryItemRequestBodyDTOSchema = z
  .object({
    name: z.optional(z.string().check(z.trim(), z.minLength(1), z.maxLength(120))),
    sku: z.optional(z.string().check(z.trim(), z.minLength(1), z.maxLength(64))),
    unit: z.optional(z.string().check(z.trim(), z.minLength(1), z.maxLength(32))),
    minStockQty: z.optional(z.number().check(z.minimum(0))),
    isActive: z.optional(z.boolean()),
  })
  .check(
    z.refine((value) => Object.values(value).some((fieldValue) => fieldValue !== undefined), {
      error: 'minimal satu field',
    }),
  )
export type UpdateInventoryItemRequestBodyDTO = z.infer<
  typeof UpdateInventoryItemRequestBodyDTOSchema
>
export const UpdateInventoryItemResponseDTOSchema = InventoryItemDTOSchema
export type UpdateInventoryItemResponseDTO = z.infer<typeof UpdateInventoryItemResponseDTOSchema>

/** Updates inventory item metadata (not stock quantity). */
export async function updateInventoryItem({
  params,
  body,
}: {
  params: UpdateInventoryItemParamsDTO
  body: UpdateInventoryItemRequestBodyDTO
}): Promise<UpdateInventoryItemResponseDTO> {
  return await apiCall({
    url: resolveOrganizationEndpoint({
      path: `/inventory/items/${params.inventoryItemId}`,
      organizationId: params.organizationId,
    }),
    schema: UpdateInventoryItemResponseDTOSchema,
    init: { method: 'PATCH', body: JSON.stringify(body) },
  })
}
