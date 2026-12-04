import { MeResponseDTOSchema, mePath } from '@babehwash-laundry-beta/shared/auth'
import { z } from 'zod/v4-mini'
import { apiCall, getClientApiBaseUrl } from '@/services/http'

export const DeleteAvatarResponseDTOSchema = MeResponseDTOSchema
export type DeleteAvatarResponseDTO = z.infer<typeof DeleteAvatarResponseDTOSchema>

/** Deletes the custom profile avatar via `DELETE /me/avatar`. */
export async function deleteAvatar(): Promise<DeleteAvatarResponseDTO> {
  return await apiCall({
    url: `${getClientApiBaseUrl()}${mePath}/avatar`,
    schema: DeleteAvatarResponseDTOSchema,
    init: { method: 'DELETE' },
  })
}
