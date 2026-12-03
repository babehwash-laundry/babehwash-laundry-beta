import {
  ATTACHMENT_IMAGE_MIME_TYPES,
  ATTACHMENT_MAX_BYTES,
  CompleteDeliveryInputDTOSchema,
  DeliveryTaskDTOSchema,
  DeliveryTaskTypeDTOSchema,
} from '@babehwash-laundry-beta/shared/contracts'
import { z } from 'zod/v4-mini'
import { ApiClientRequestError, apiCall, resolveOrganizationEndpoint } from '@/services/http'

export const CreateDeliveryTaskParamsDTOSchema = z.object({
  organizationId: z.optional(z.nullable(z.string().check(z.minLength(1)))),
})
export type CreateDeliveryTaskParamsDTO = z.infer<typeof CreateDeliveryTaskParamsDTOSchema>

export const CreateDeliveryTaskRequestBodyDTOSchema = z.object({
  outletId: z.uuid(),
  orderId: z.uuid(),
  taskType: DeliveryTaskTypeDTOSchema,
  courierUserId: z.optional(z.nullable(z.uuid())),
  address: z.optional(z.nullable(z.string().check(z.trim(), z.maxLength(500)))),
  codAmount: z.optional(z.nullable(z.number().check(z.int(), z.minimum(0)))),
  notes: z.optional(z.nullable(z.string().check(z.trim(), z.maxLength(1000)))),
})
export type CreateDeliveryTaskRequestBodyDTO = z.infer<
  typeof CreateDeliveryTaskRequestBodyDTOSchema
>
export const CreateDeliveryTaskResponseDTOSchema = DeliveryTaskDTOSchema
export type CreateDeliveryTaskResponseDTO = z.infer<typeof CreateDeliveryTaskResponseDTOSchema>

export const DeliveryTaskActionParamsDTOSchema = z.object({
  taskId: z.uuid(),
  organizationId: z.optional(z.nullable(z.string().check(z.minLength(1)))),
})
export type DeliveryTaskActionParamsDTO = z.infer<typeof DeliveryTaskActionParamsDTOSchema>

export { CompleteDeliveryInputDTOSchema }
export type CompleteDeliveryRequestBodyDTO = z.infer<typeof CompleteDeliveryInputDTOSchema>
export const CompleteDeliveryResponseDTOSchema = DeliveryTaskDTOSchema
export type CompleteDeliveryResponseDTO = z.infer<typeof CompleteDeliveryResponseDTOSchema>

export const UploadDeliveryProofRequestBodyDTOSchema = z.object({
  file: z.custom<File>((value) => typeof File !== 'undefined' && value instanceof File, {
    error: 'File bukti wajib dipilih.',
  }),
})
export type UploadDeliveryProofRequestBodyDTO = z.infer<
  typeof UploadDeliveryProofRequestBodyDTOSchema
>
export const UploadDeliveryProofResponseDTOSchema = DeliveryTaskDTOSchema
export type UploadDeliveryProofResponseDTO = z.infer<typeof UploadDeliveryProofResponseDTOSchema>

/** Creates a courier pickup or delivery task. */
export async function createDeliveryTask({
  params,
  body,
}: {
  params?: CreateDeliveryTaskParamsDTO
  body: CreateDeliveryTaskRequestBodyDTO
}): Promise<CreateDeliveryTaskResponseDTO> {
  return await apiCall({
    url: resolveOrganizationEndpoint({
      path: '/deliveries',
      organizationId: params?.organizationId,
    }),
    schema: CreateDeliveryTaskResponseDTOSchema,
    init: { method: 'POST', body: JSON.stringify(body) },
  })
}

/** Completes a delivery task with optional COD payment. */
export async function completeDeliveryTask({
  params,
  body,
}: {
  params: DeliveryTaskActionParamsDTO
  body: CompleteDeliveryRequestBodyDTO
}): Promise<CompleteDeliveryResponseDTO> {
  return await apiCall({
    url: resolveOrganizationEndpoint({
      path: `/deliveries/${params.taskId}/complete`,
      organizationId: params.organizationId,
    }),
    schema: CompleteDeliveryResponseDTOSchema,
    init: { method: 'POST', body: JSON.stringify(body) },
  })
}

/** Uploads a delivery proof photo as multipart FormData. */
export async function uploadDeliveryProof({
  params,
  body,
}: {
  params: DeliveryTaskActionParamsDTO
  body: UploadDeliveryProofRequestBodyDTO
}): Promise<UploadDeliveryProofResponseDTO> {
  const { file } = UploadDeliveryProofRequestBodyDTOSchema.parse(body)

  if (!(ATTACHMENT_IMAGE_MIME_TYPES as readonly string[]).includes(file.type)) {
    throw new ApiClientRequestError({
      status: 400,
      code: 'invalid_file_type',
      message: 'Format bukti harus JPEG, PNG, atau WebP.',
    })
  }

  if (file.size > ATTACHMENT_MAX_BYTES) {
    throw new ApiClientRequestError({
      status: 400,
      code: 'file_too_large',
      message: 'Ukuran bukti maksimal 2 MB.',
    })
  }

  const formData = new FormData()
  formData.append('file', file)

  return await apiCall({
    url: resolveOrganizationEndpoint({
      path: `/deliveries/${params.taskId}/proof`,
      organizationId: params.organizationId,
    }),
    schema: UploadDeliveryProofResponseDTOSchema,
    init: { method: 'POST', body: formData },
  })
}
