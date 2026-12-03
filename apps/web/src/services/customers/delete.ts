import { z } from 'zod/v4-mini'
import { apiCall, resolveOrganizationEndpoint } from '@/services/http'

export const DeleteCustomerParamsDTOSchema = z.object({
  customerId: z.uuid(),
  organizationId: z.optional(z.nullable(z.string().check(z.minLength(1)))),
})
export type DeleteCustomerParamsDTO = z.infer<typeof DeleteCustomerParamsDTOSchema>

export const DeleteCustomerResponseDTOSchema = z.object({
  ok: z.literal(true),
})
export type DeleteCustomerResponseDTO = z.infer<typeof DeleteCustomerResponseDTOSchema>

/** Soft-deletes a customer by ID. */
export async function deleteCustomer(
  params: DeleteCustomerParamsDTO,
): Promise<DeleteCustomerResponseDTO> {
  return await apiCall({
    url: resolveOrganizationEndpoint({
      path: `/customers/${params.customerId}`,
      organizationId: params.organizationId,
    }),
    schema: DeleteCustomerResponseDTOSchema,
    init: { method: 'DELETE' },
  })
}
