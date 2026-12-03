import {
  ATTACHMENT_IMAGE_MIME_TYPES,
  ATTACHMENT_MAX_BYTES,
  CreateOrderInputDTOSchema,
  OrderDetailDTOSchema,
  OrderItemDTOSchema,
  OrderPaymentInputDTOSchema,
  RequestVoidInputDTOSchema,
} from '@babehwash-laundry-beta/shared/contracts'
import { z } from 'zod/v4-mini'
import { ApiClientRequestError, apiCall, resolveOrganizationEndpoint } from '@/services/http'

export const CreateOrderParamsDTOSchema = z.object({
  organizationId: z.optional(z.nullable(z.string().check(z.minLength(1)))),
})
export type CreateOrderParamsDTO = z.infer<typeof CreateOrderParamsDTOSchema>

export { CreateOrderInputDTOSchema }
export type CreateOrderRequestBodyDTO = z.infer<typeof CreateOrderInputDTOSchema>
export const CreateOrderResponseDTOSchema = OrderDetailDTOSchema
export type CreateOrderResponseDTO = z.infer<typeof CreateOrderResponseDTOSchema>

export const OrderActionParamsDTOSchema = z.object({
  orderId: z.uuid(),
  organizationId: z.optional(z.nullable(z.string().check(z.minLength(1)))),
})
export type OrderActionParamsDTO = z.infer<typeof OrderActionParamsDTOSchema>

export { OrderPaymentInputDTOSchema }
export type AddOrderPaymentRequestBodyDTO = z.infer<typeof OrderPaymentInputDTOSchema>
export const AddOrderPaymentResponseDTOSchema = OrderDetailDTOSchema
export type AddOrderPaymentResponseDTO = z.infer<typeof AddOrderPaymentResponseDTOSchema>

export const UploadOrderItemPhotoParamsDTOSchema = z.object({
  orderId: z.uuid(),
  itemId: z.uuid(),
  organizationId: z.optional(z.nullable(z.string().check(z.minLength(1)))),
})
export type UploadOrderItemPhotoParamsDTO = z.infer<typeof UploadOrderItemPhotoParamsDTOSchema>

export const UploadOrderItemPhotoRequestBodyDTOSchema = z.object({
  file: z.custom<File>((value) => typeof File !== 'undefined' && value instanceof File, {
    error: 'File foto wajib dipilih.',
  }),
})
export type UploadOrderItemPhotoRequestBodyDTO = z.infer<
  typeof UploadOrderItemPhotoRequestBodyDTOSchema
>
export const UploadOrderItemPhotoResponseDTOSchema = OrderItemDTOSchema
export type UploadOrderItemPhotoResponseDTO = z.infer<typeof UploadOrderItemPhotoResponseDTOSchema>

export { RequestVoidInputDTOSchema }
export type RequestVoidRequestBodyDTO = z.infer<typeof RequestVoidInputDTOSchema>
export const VoidActionResponseDTOSchema = OrderDetailDTOSchema
export type VoidActionResponseDTO = z.infer<typeof VoidActionResponseDTOSchema>

/** Creates a POS order. */
export async function createOrder({
  params,
  body,
}: {
  params?: CreateOrderParamsDTO
  body: CreateOrderRequestBodyDTO
}): Promise<CreateOrderResponseDTO> {
  return await apiCall({
    url: resolveOrganizationEndpoint({
      path: '/orders',
      organizationId: params?.organizationId,
    }),
    schema: CreateOrderResponseDTOSchema,
    init: { method: 'POST', body: JSON.stringify(body) },
  })
}

/** Adds a payment installment to an order. */
export async function addOrderPayment({
  params,
  body,
}: {
  params: OrderActionParamsDTO
  body: AddOrderPaymentRequestBodyDTO
}): Promise<AddOrderPaymentResponseDTO> {
  return await apiCall({
    url: resolveOrganizationEndpoint({
      path: `/orders/${params.orderId}/payments`,
      organizationId: params.organizationId,
    }),
    schema: AddOrderPaymentResponseDTOSchema,
    init: { method: 'POST', body: JSON.stringify(body) },
  })
}

/** Uploads an order item proof photo as multipart FormData. */
export async function uploadOrderItemPhoto({
  params,
  body,
}: {
  params: UploadOrderItemPhotoParamsDTO
  body: UploadOrderItemPhotoRequestBodyDTO
}): Promise<UploadOrderItemPhotoResponseDTO> {
  const { file } = UploadOrderItemPhotoRequestBodyDTOSchema.parse(body)

  if (!(ATTACHMENT_IMAGE_MIME_TYPES as readonly string[]).includes(file.type)) {
    throw new ApiClientRequestError({
      status: 400,
      code: 'invalid_file_type',
      message: 'Format foto harus JPEG, PNG, atau WebP.',
    })
  }

  if (file.size > ATTACHMENT_MAX_BYTES) {
    throw new ApiClientRequestError({
      status: 400,
      code: 'file_too_large',
      message: 'Ukuran foto maksimal 2 MB.',
    })
  }

  const formData = new FormData()
  formData.append('file', file)

  return await apiCall({
    url: resolveOrganizationEndpoint({
      path: `/orders/${params.orderId}/items/${params.itemId}/photo`,
      organizationId: params.organizationId,
    }),
    schema: UploadOrderItemPhotoResponseDTOSchema,
    init: { method: 'POST', body: formData },
  })
}

/** Requests void approval for an order. */
export async function requestOrderVoid({
  params,
  body,
}: {
  params: OrderActionParamsDTO
  body: RequestVoidRequestBodyDTO
}): Promise<VoidActionResponseDTO> {
  return await apiCall({
    url: resolveOrganizationEndpoint({
      path: `/orders/${params.orderId}/request-void`,
      organizationId: params.organizationId,
    }),
    schema: VoidActionResponseDTOSchema,
    init: { method: 'POST', body: JSON.stringify(body) },
  })
}

/** Approves a pending void request. */
export async function approveOrderVoid(
  params: OrderActionParamsDTO,
): Promise<VoidActionResponseDTO> {
  return await apiCall({
    url: resolveOrganizationEndpoint({
      path: `/orders/${params.orderId}/approve-void`,
      organizationId: params.organizationId,
    }),
    schema: VoidActionResponseDTOSchema,
    init: { method: 'POST' },
  })
}

/** Rejects a pending void request. */
export async function rejectOrderVoid(
  params: OrderActionParamsDTO,
): Promise<VoidActionResponseDTO> {
  return await apiCall({
    url: resolveOrganizationEndpoint({
      path: `/orders/${params.orderId}/reject-void`,
      organizationId: params.organizationId,
    }),
    schema: VoidActionResponseDTOSchema,
    init: { method: 'POST' },
  })
}
