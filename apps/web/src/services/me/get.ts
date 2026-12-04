import { MeResponseDTOSchema, mePath } from '@babehwash-laundry-beta/shared/auth'
import { z } from 'zod/v4-mini'
import { loginCopy } from '@/lib/login'
import { apiCall, getClientApiBaseUrl } from '@/services/http'

export const MeGetResponseDTOSchema = MeResponseDTOSchema

export type MeGetResponseDTO = z.infer<typeof MeGetResponseDTOSchema>

/** Fetches the authenticated user profile and memberships from `/me` via same-origin BFF. */
export async function getMe(): Promise<MeGetResponseDTO> {
  return await apiCall({
    url: `${getClientApiBaseUrl()}${mePath}`,
    schema: MeGetResponseDTOSchema,
    fallbackErrorMessage: loginCopy.network,
  })
}
