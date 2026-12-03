import { CustomerDTOSchema } from '@babehwash-laundry-beta/shared/contracts'
import { z } from 'zod/v4-mini'
import { apiCall, resolveOrganizationEndpoint } from '@/services/http'

export const UpdateCustomerParamsDTOSchema = z.object({
  customerId: z.uuid(),
  organizationId: z.optional(z.nullable(z.string().check(z.minLength(1)))),
})
export type UpdateCustomerParamsDTO = z.infer<typeof UpdateCustomerParamsDTOSchema>

export const UpdateCustomerRequestBodyDTOSchema = z
  .object({
    outletId: z.optional(z.nullable(z.uuid())),
    fullName: z.optional(z.string().check(z.trim(), z.minLength(1), z.maxLength(120))),
    whatsappNumber: z.optional(
      z
        .string()
        .check(
          z.trim(),
          z.minLength(8),
          z.maxLength(20),
          z.regex(/^[0-9+]+$/, { error: 'Nomor WhatsApp hanya boleh angka dan +' }),
        ),
    ),
    address: z.optional(z.nullable(z.string().check(z.trim(), z.maxLength(500)))),
    notes: z.optional(z.nullable(z.string().check(z.trim(), z.maxLength(1000)))),
  })
  .check(
    z.refine((value) => Object.values(value).some((field) => field !== undefined), {
      error: 'minimal satu field',
    }),
  )
export type UpdateCustomerRequestBodyDTO = z.infer<typeof UpdateCustomerRequestBodyDTOSchema>
export const UpdateCustomerResponseDTOSchema = CustomerDTOSchema
export type UpdateCustomerResponseDTO = z.infer<typeof UpdateCustomerResponseDTOSchema>

/** Updates a customer by ID. */
export async function updateCustomer({
  params,
  body,
}: {
  params: UpdateCustomerParamsDTO
  body: UpdateCustomerRequestBodyDTO
}): Promise<UpdateCustomerResponseDTO> {
  return await apiCall({
    url: resolveOrganizationEndpoint({
      path: `/customers/${params.customerId}`,
      organizationId: params.organizationId,
    }),
    schema: UpdateCustomerResponseDTOSchema,
    init: { method: 'PATCH', body: JSON.stringify(body) },
  })
}
