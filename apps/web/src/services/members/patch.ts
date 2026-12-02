import {
  MemberDTOSchema,
  UpdateMemberRequestBodyDTOSchema,
} from '@babehwash-laundry-beta/shared/contracts'
import { z } from 'zod/v4-mini'
import { apiCall, resolveOrganizationEndpoint } from '@/services/http'

export const UpdateMemberParamsDTOSchema = z.object({
  membershipId: z.string().check(z.minLength(1)),
  organizationId: z.optional(z.nullable(z.string().check(z.minLength(1)))),
})

export type UpdateMemberParamsDTO = z.infer<typeof UpdateMemberParamsDTOSchema>

export { UpdateMemberRequestBodyDTOSchema }
export type UpdateMemberRequestBodyDTO = z.infer<typeof UpdateMemberRequestBodyDTOSchema>

export const UpdateMemberResponseDTOSchema = MemberDTOSchema
export type UpdateMemberResponseDTO = z.infer<typeof UpdateMemberResponseDTOSchema>

/** Updates an organization member's role, profile, or password by membership ID. */
export async function updateMember({
  params,
  body,
}: {
  params: UpdateMemberParamsDTO
  body: UpdateMemberRequestBodyDTO
}): Promise<UpdateMemberResponseDTO> {
  return await apiCall({
    url: resolveOrganizationEndpoint({
      path: `/members/${params.membershipId}`,
      organizationId: params.organizationId,
    }),
    schema: UpdateMemberResponseDTOSchema,
    init: {
      method: 'PATCH',
      body: JSON.stringify(body),
    },
  })
}
