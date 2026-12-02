import { z } from 'zod/v4-mini'
import { apiCall, resolveOrganizationEndpoint } from '@/services/http'

export const DeleteMemberParamsDTOSchema = z.object({
  membershipId: z.string().check(z.minLength(1)),
  organizationId: z.optional(z.nullable(z.string().check(z.minLength(1)))),
})

export type DeleteMemberParamsDTO = z.infer<typeof DeleteMemberParamsDTOSchema>

export const DeleteMemberResponseDTOSchema = z.void()
export type DeleteMemberResponseDTO = z.infer<typeof DeleteMemberResponseDTOSchema>

/** Removes a member from the organization by membership ID. */
export async function deleteMember(
  params: DeleteMemberParamsDTO,
): Promise<DeleteMemberResponseDTO> {
  return await apiCall({
    url: resolveOrganizationEndpoint({
      path: `/members/${params.membershipId}`,
      organizationId: params.organizationId,
    }),
    schema: DeleteMemberResponseDTOSchema,
    init: { method: 'DELETE' },
  })
}
