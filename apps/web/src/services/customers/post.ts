import {
  CreateCustomerInputDTOSchema,
  CustomerDTOSchema,
} from '@babehwash-laundry-beta/shared/contracts'
import { z } from 'zod/v4-mini'
import { apiCall, resolveOrganizationEndpoint } from '@/services/http'

export const CreateCustomerParamsDTOSchema = z.object({
  organizationId: z.optional(z.nullable(z.string().check(z.minLength(1)))),
})
export type CreateCustomerParamsDTO = z.infer<typeof CreateCustomerParamsDTOSchema>

export { CreateCustomerInputDTOSchema }
export type CreateCustomerRequestBodyDTO = z.infer<typeof CreateCustomerInputDTOSchema>
export const CreateCustomerResponseDTOSchema = CustomerDTOSchema
export type CreateCustomerResponseDTO = z.infer<typeof CreateCustomerResponseDTOSchema>

/** Creates a customer directory entry. */
export async function createCustomer({
  params,
  body,
}: {
  params?: CreateCustomerParamsDTO
  body: CreateCustomerRequestBodyDTO
}): Promise<CreateCustomerResponseDTO> {
  return await apiCall({
    url: resolveOrganizationEndpoint({
      path: '/customers',
      organizationId: params?.organizationId,
    }),
    schema: CreateCustomerResponseDTOSchema,
    init: { method: 'POST', body: JSON.stringify(body) },
  })
}
