import {
  ProductionCheckInputDTOSchema,
  ProductionOrderDetailDTOSchema,
} from '@babehwash-laundry-beta/shared/contracts'
import { z } from 'zod/v4-mini'
import { apiCall, resolveOrganizationEndpoint } from '@/services/http'

export const CompleteProductionStageParamsDTOSchema = z.object({
  organizationId: z.optional(z.nullable(z.string().check(z.minLength(1)))),
})
export type CompleteProductionStageParamsDTO = z.infer<
  typeof CompleteProductionStageParamsDTOSchema
>

export { ProductionCheckInputDTOSchema }
export type CompleteProductionStageRequestBodyDTO = z.infer<typeof ProductionCheckInputDTOSchema>
export const CompleteProductionStageResponseDTOSchema = ProductionOrderDetailDTOSchema
export type CompleteProductionStageResponseDTO = z.infer<
  typeof CompleteProductionStageResponseDTOSchema
>

/** Marks a production stage as completed for an order. */
export async function completeProductionStage({
  params,
  body,
}: {
  params?: CompleteProductionStageParamsDTO
  body: CompleteProductionStageRequestBodyDTO
}): Promise<CompleteProductionStageResponseDTO> {
  return await apiCall({
    url: resolveOrganizationEndpoint({
      path: '/production/stages',
      organizationId: params?.organizationId,
    }),
    schema: CompleteProductionStageResponseDTOSchema,
    init: { method: 'POST', body: JSON.stringify(body) },
  })
}
