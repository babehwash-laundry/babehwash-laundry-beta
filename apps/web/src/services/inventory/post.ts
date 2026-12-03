import {
  CreateInventoryItemInputDTOSchema,
  InventoryAdjustmentInputDTOSchema,
  InventoryItemDTOSchema,
  InventoryMovementDTOSchema,
} from '@babehwash-laundry-beta/shared/contracts'
import { z } from 'zod/v4-mini'
import { apiCall, resolveOrganizationEndpoint } from '@/services/http'

export const CreateInventoryParamsDTOSchema = z.object({
  organizationId: z.optional(z.nullable(z.string().check(z.minLength(1)))),
})
export type CreateInventoryParamsDTO = z.infer<typeof CreateInventoryParamsDTOSchema>

export { CreateInventoryItemInputDTOSchema }
export type CreateInventoryItemRequestBodyDTO = z.infer<typeof CreateInventoryItemInputDTOSchema>
export const CreateInventoryItemResponseDTOSchema = InventoryItemDTOSchema
export type CreateInventoryItemResponseDTO = z.infer<typeof CreateInventoryItemResponseDTOSchema>

export { InventoryAdjustmentInputDTOSchema }
export type InventoryAdjustmentRequestBodyDTO = z.infer<typeof InventoryAdjustmentInputDTOSchema>
export const InventoryAdjustmentResponseDTOSchema = z.object({
  item: InventoryItemDTOSchema,
  movement: InventoryMovementDTOSchema,
})
export type InventoryAdjustmentResponseDTO = z.infer<typeof InventoryAdjustmentResponseDTOSchema>

/** Creates an inventory stock item. */
export async function createInventoryItem({
  params,
  body,
}: {
  params?: CreateInventoryParamsDTO
  body: CreateInventoryItemRequestBodyDTO
}): Promise<CreateInventoryItemResponseDTO> {
  return await apiCall({
    url: resolveOrganizationEndpoint({
      path: '/inventory/items',
      organizationId: params?.organizationId,
    }),
    schema: CreateInventoryItemResponseDTOSchema,
    init: { method: 'POST', body: JSON.stringify(body) },
  })
}

/** Applies a restock or manual stock adjustment. */
export async function applyInventoryAdjustment({
  params,
  body,
}: {
  params?: CreateInventoryParamsDTO
  body: InventoryAdjustmentRequestBodyDTO
}): Promise<InventoryAdjustmentResponseDTO> {
  return await apiCall({
    url: resolveOrganizationEndpoint({
      path: '/inventory/adjustments',
      organizationId: params?.organizationId,
    }),
    schema: InventoryAdjustmentResponseDTOSchema,
    init: { method: 'POST', body: JSON.stringify(body) },
  })
}
