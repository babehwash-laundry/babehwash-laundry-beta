import { MeResponseDTOSchema, mePath } from '@babehwash-laundry-beta/shared/auth'
import { z } from 'zod/v4-mini'
import { getApiBaseUrl } from '@/lib/api'
import { apiCall } from '@/services/http'

export const DeleteAvatarParamsDTOSchema = z.object({
  accessToken: z.optional(z.string().check(z.minLength(1))),
})

export type DeleteAvatarParamsDTO = z.infer<typeof DeleteAvatarParamsDTOSchema>

export const DeleteAvatarResponseDTOSchema = MeResponseDTOSchema
export type DeleteAvatarResponseDTO = z.infer<typeof DeleteAvatarResponseDTOSchema>

/** Deletes the custom profile avatar via `DELETE /me/avatar`. */
export async function deleteAvatar(
  params: DeleteAvatarParamsDTO = {},
): Promise<DeleteAvatarResponseDTO> {
  return await apiCall({
    url: `${getApiBaseUrl()}${mePath}/avatar`,
    schema: DeleteAvatarResponseDTOSchema,
    init: { method: 'DELETE' },
    token: params.accessToken,
  })
}
