import { MeResponseDTOSchema, mePath } from '@babehwash-laundry-beta/shared/auth'
import { UpdateProfileRequestBodyDTOSchema } from '@babehwash-laundry-beta/shared/contracts'
import { z } from 'zod/v4-mini'
import { getApiBaseUrl } from '@/lib/api'
import { ApiClientRequestError, apiCall } from '@/services/http'

export const UpdateProfileParamsDTOSchema = z.object({
  accessToken: z.optional(z.string().check(z.minLength(1))),
})

export type UpdateProfileParamsDTO = z.infer<typeof UpdateProfileParamsDTOSchema>

export { UpdateProfileRequestBodyDTOSchema }
export type UpdateProfileRequestBodyDTO = z.infer<typeof UpdateProfileRequestBodyDTOSchema>

export const UpdateProfileResponseDTOSchema = MeResponseDTOSchema
export type UpdateProfileResponseDTO = z.infer<typeof UpdateProfileResponseDTOSchema>

/** Updates the authenticated user's profile fields on `PATCH /me`. */
export async function updateProfile(
  body: UpdateProfileRequestBodyDTO,
): Promise<UpdateProfileResponseDTO> {
  const parsedBody = UpdateProfileRequestBodyDTOSchema.safeParse(body)
  if (!parsedBody.success) {
    const message = parsedBody.error.issues[0]?.message ?? 'Data profil tidak valid.'
    throw new ApiClientRequestError({
      status: 400,
      code: 'validation_error',
      message,
    })
  }

  return await apiCall({
    url: `${getApiBaseUrl()}${mePath}`,
    schema: UpdateProfileResponseDTOSchema,
    init: {
      method: 'PATCH',
      body: JSON.stringify(parsedBody.data),
    },
  })
}
