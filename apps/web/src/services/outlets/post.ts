import {
  ATTACHMENT_IMAGE_MIME_TYPES,
  ATTACHMENT_MAX_BYTES,
  CreateOutletInputDTOSchema,
  OutletDTOSchema,
} from '@babehwash-laundry-beta/shared/contracts'
import { z } from 'zod/v4-mini'
import { ApiClientRequestError, apiCall, resolveOrganizationEndpoint } from '@/services/http'

export const CreateOutletParamsDTOSchema = z.object({
  organizationId: z.optional(z.nullable(z.string().check(z.minLength(1)))),
})

export type CreateOutletParamsDTO = z.infer<typeof CreateOutletParamsDTOSchema>

export { CreateOutletInputDTOSchema }
export type CreateOutletRequestBodyDTO = z.infer<typeof CreateOutletInputDTOSchema>

export const CreateOutletResponseDTOSchema = OutletDTOSchema
export type CreateOutletResponseDTO = z.infer<typeof CreateOutletResponseDTOSchema>

export const UploadOutletLogoParamsDTOSchema = z.object({
  outletId: z.uuid(),
  organizationId: z.optional(z.nullable(z.string().check(z.minLength(1)))),
})

export type UploadOutletLogoParamsDTO = z.infer<typeof UploadOutletLogoParamsDTOSchema>

export const UploadOutletLogoRequestBodyDTOSchema = z.object({
  file: z.custom<File>((value) => typeof File !== 'undefined' && value instanceof File, {
    error: 'File logo wajib dipilih.',
  }),
})

export type UploadOutletLogoRequestBodyDTO = z.infer<typeof UploadOutletLogoRequestBodyDTOSchema>

export const UploadOutletLogoResponseDTOSchema = OutletDTOSchema
export type UploadOutletLogoResponseDTO = z.infer<typeof UploadOutletLogoResponseDTOSchema>

/** Creates a new outlet profile. */
export async function createOutlet({
  params,
  body,
}: {
  params?: CreateOutletParamsDTO
  body: CreateOutletRequestBodyDTO
}): Promise<CreateOutletResponseDTO> {
  return await apiCall({
    url: resolveOrganizationEndpoint({
      path: '/outlets',
      organizationId: params?.organizationId,
    }),
    schema: CreateOutletResponseDTOSchema,
    init: {
      method: 'POST',
      body: JSON.stringify(body),
    },
  })
}

/** Uploads an outlet logo as multipart FormData (JPEG/PNG/WebP, max 2 MB). */
export async function uploadOutletLogo({
  params,
  body,
}: {
  params: UploadOutletLogoParamsDTO
  body: UploadOutletLogoRequestBodyDTO
}): Promise<UploadOutletLogoResponseDTO> {
  const { file } = UploadOutletLogoRequestBodyDTOSchema.parse(body)

  if (!(ATTACHMENT_IMAGE_MIME_TYPES as readonly string[]).includes(file.type)) {
    throw new ApiClientRequestError({
      status: 400,
      code: 'invalid_file_type',
      message: 'Format logo harus JPEG, PNG, atau WebP.',
    })
  }

  if (file.size > ATTACHMENT_MAX_BYTES) {
    throw new ApiClientRequestError({
      status: 400,
      code: 'file_too_large',
      message: 'Ukuran logo maksimal 2 MB.',
    })
  }

  const formData = new FormData()
  formData.append('file', file)

  return await apiCall({
    url: resolveOrganizationEndpoint({
      path: `/outlets/${params.outletId}/logo`,
      organizationId: params.organizationId,
    }),
    schema: UploadOutletLogoResponseDTOSchema,
    init: {
      method: 'POST',
      body: formData,
    },
  })
}
