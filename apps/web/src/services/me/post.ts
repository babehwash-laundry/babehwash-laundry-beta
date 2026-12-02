import { AVATAR_MAX_BYTES, MeResponseDTOSchema, mePath } from '@babehwash-laundry-beta/shared/auth'
import { ATTACHMENT_IMAGE_MIME_TYPES } from '@babehwash-laundry-beta/shared/contracts'
import { z } from 'zod/v4-mini'
import { getApiBaseUrl } from '@/lib/api'
import { ApiClientRequestError, apiCall } from '@/services/http'

export const UploadAvatarParamsDTOSchema = z.object({
  accessToken: z.optional(z.string().check(z.minLength(1))),
})

export type UploadAvatarParamsDTO = z.infer<typeof UploadAvatarParamsDTOSchema>

export const UploadAvatarRequestBodyDTOSchema = z.object({
  file: z.custom<File>((value) => typeof File !== 'undefined' && value instanceof File, {
    error: 'File foto wajib dipilih.',
  }),
})

export type UploadAvatarRequestBodyDTO = z.infer<typeof UploadAvatarRequestBodyDTOSchema>

export const UploadAvatarResponseDTOSchema = MeResponseDTOSchema
export type UploadAvatarResponseDTO = z.infer<typeof UploadAvatarResponseDTOSchema>

/** Uploads a validated JPEG, PNG, or WebP avatar image to `POST /me/avatar`. */
export async function uploadAvatar(
  body: UploadAvatarRequestBodyDTO,
): Promise<UploadAvatarResponseDTO> {
  const { file } = UploadAvatarRequestBodyDTOSchema.parse(body)

  if (!(ATTACHMENT_IMAGE_MIME_TYPES as readonly string[]).includes(file.type)) {
    throw new ApiClientRequestError({
      status: 400,
      code: 'invalid_file_type',
      message: 'Format foto harus JPEG, PNG, atau WebP.',
    })
  }

  if (file.size > AVATAR_MAX_BYTES) {
    throw new ApiClientRequestError({
      status: 400,
      code: 'file_too_large',
      message: 'Ukuran foto maksimal 2 MB.',
    })
  }

  const formData = new FormData()
  formData.append('file', file)

  return await apiCall({
    url: `${getApiBaseUrl()}${mePath}/avatar`,
    schema: UploadAvatarResponseDTOSchema,
    init: {
      method: 'POST',
      body: formData,
    },
  })
}
