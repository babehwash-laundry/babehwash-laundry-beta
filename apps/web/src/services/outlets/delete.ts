import { z } from 'zod/v4-mini'
import { apiCall, resolveOrganizationEndpoint } from '@/services/http'

export const DeleteOutletParamsDTOSchema = z.object({
  outletId: z.uuid(),
  organizationId: z.optional(z.nullable(z.string().check(z.minLength(1)))),
})

export type DeleteOutletParamsDTO = z.infer<typeof DeleteOutletParamsDTOSchema>

export const DeleteOutletResponseDTOSchema = z.object({
  ok: z.literal(true),
})

export type DeleteOutletResponseDTO = z.infer<typeof DeleteOutletResponseDTOSchema>

/** Soft-deletes an outlet by ID. */
export async function deleteOutlet(
  params: DeleteOutletParamsDTO,
): Promise<DeleteOutletResponseDTO> {
  return await apiCall({
    url: resolveOrganizationEndpoint({
      path: `/outlets/${params.outletId}`,
      organizationId: params.organizationId,
    }),
    schema: DeleteOutletResponseDTOSchema,
    init: { method: 'DELETE' },
  })
}
