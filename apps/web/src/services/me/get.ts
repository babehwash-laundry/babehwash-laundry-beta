import { MeResponseDTOSchema, mePath } from '@babehwash-laundry-beta/shared/auth'
import { z } from 'zod/v4-mini'
import { getApiBaseUrl } from '@/lib/api'
import { loginCopy } from '@/lib/login'
import { apiCall } from '@/services/http'

export const MeGetParamsDTOSchema = z.object({
  accessToken: z.optional(z.string().check(z.minLength(1))),
})

export type MeGetParamsDTO = z.infer<typeof MeGetParamsDTOSchema>

export const MeGetResponseDTOSchema = MeResponseDTOSchema

export type MeGetResponseDTO = z.infer<typeof MeGetResponseDTOSchema>

/** Fetches the authenticated user profile and memberships from `/me`. */
export async function getMe(params: MeGetParamsDTO = {}): Promise<MeGetResponseDTO> {
  return await apiCall({
    url: `${getApiBaseUrl()}${mePath}`,
    schema: MeGetResponseDTOSchema,
    token: params.accessToken,
    fallbackErrorMessage: loginCopy.network,
  })
}
