import {
  CreateMemberRequestBodyDTOSchema,
  MemberDTOSchema,
} from '@babehwash-laundry-beta/shared/contracts'
import { z } from 'zod/v4-mini'
import { apiCall, resolveOrganizationEndpoint } from '@/services/http'

export const CreateMemberParamsDTOSchema = z.object({
  organizationId: z.optional(z.nullable(z.string().check(z.minLength(1)))),
})

export type CreateMemberParamsDTO = z.infer<typeof CreateMemberParamsDTOSchema>

export { CreateMemberRequestBodyDTOSchema }
export type CreateMemberRequestBodyDTO = z.infer<typeof CreateMemberRequestBodyDTOSchema>

export const CreateMemberResponseDTOSchema = MemberDTOSchema
export type CreateMemberResponseDTO = z.infer<typeof CreateMemberResponseDTOSchema>

/** Creates a new user membership in the active organization. */
export async function createMember({
  params,
  body,
}: {
  params?: CreateMemberParamsDTO
  body: CreateMemberRequestBodyDTO
}): Promise<CreateMemberResponseDTO> {
  return await apiCall({
    url: resolveOrganizationEndpoint({
      path: '/members',
      organizationId: params?.organizationId,
    }),
    schema: CreateMemberResponseDTOSchema,
    init: {
      method: 'POST',
      body: JSON.stringify(body),
    },
  })
}
