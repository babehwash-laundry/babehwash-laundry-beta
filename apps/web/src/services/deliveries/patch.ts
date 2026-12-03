import {
  DeliveryTaskDTOSchema,
  DeliveryTaskStatusDTOSchema,
} from '@babehwash-laundry-beta/shared/contracts'
import { z } from 'zod/v4-mini'
import { apiCall, resolveOrganizationEndpoint } from '@/services/http'

export const UpdateDeliveryTaskParamsDTOSchema = z.object({
  taskId: z.uuid(),
  organizationId: z.optional(z.nullable(z.string().check(z.minLength(1)))),
})
export type UpdateDeliveryTaskParamsDTO = z.infer<typeof UpdateDeliveryTaskParamsDTOSchema>

export const UpdateDeliveryTaskRequestBodyDTOSchema = z.object({
  status: z.optional(DeliveryTaskStatusDTOSchema),
  courierUserId: z.optional(z.nullable(z.uuid())),
  address: z.optional(z.nullable(z.string().check(z.trim(), z.maxLength(500)))),
  codAmount: z.optional(z.nullable(z.number().check(z.int(), z.minimum(0)))),
  notes: z.optional(z.nullable(z.string().check(z.trim(), z.maxLength(1000)))),
  proofPhotoObjectKey: z.optional(z.nullable(z.string().check(z.trim(), z.minLength(1)))),
})
export type UpdateDeliveryTaskRequestBodyDTO = z.infer<
  typeof UpdateDeliveryTaskRequestBodyDTOSchema
>
export const UpdateDeliveryTaskResponseDTOSchema = DeliveryTaskDTOSchema
export type UpdateDeliveryTaskResponseDTO = z.infer<typeof UpdateDeliveryTaskResponseDTOSchema>

/** Updates a delivery task (use complete endpoint for status=completed). */
export async function updateDeliveryTask({
  params,
  body,
}: {
  params: UpdateDeliveryTaskParamsDTO
  body: UpdateDeliveryTaskRequestBodyDTO
}): Promise<UpdateDeliveryTaskResponseDTO> {
  return await apiCall({
    url: resolveOrganizationEndpoint({
      path: `/deliveries/${params.taskId}`,
      organizationId: params.organizationId,
    }),
    schema: UpdateDeliveryTaskResponseDTOSchema,
    init: { method: 'PATCH', body: JSON.stringify(body) },
  })
}
