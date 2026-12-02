import { MemberListResponseDTOSchema } from '@babehwash-laundry-beta/shared/contracts'
import { z } from 'zod/v4-mini'
import { apiCall, resolveOrganizationEndpoint } from '@/services/http'

export const MemberListParamsDTOSchema = z.object({
  organizationId: z.optional(z.nullable(z.string().check(z.minLength(1)))),
})

export type MemberListParamsDTO = z.infer<typeof MemberListParamsDTOSchema>

export { MemberListResponseDTOSchema }
export type MemberListResponseDTO = z.infer<typeof MemberListResponseDTOSchema>

/** Fetches all organization members and validates against `MemberListResponseDTOSchema`. */
export async function getMemberList(
  params: MemberListParamsDTO = {},
): Promise<MemberListResponseDTO> {
  return await apiCall({
    url: resolveOrganizationEndpoint({
      path: '/members',
      organizationId: params.organizationId,
    }),
    schema: MemberListResponseDTOSchema,
    init: { method: 'GET' },
  })
}
