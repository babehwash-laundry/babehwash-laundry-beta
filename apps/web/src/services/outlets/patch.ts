import { OutletDTOSchema } from '@babehwash-laundry-beta/shared/contracts'
import { z } from 'zod/v4-mini'
import { apiCall, resolveOrganizationEndpoint } from '@/services/http'

export const UpdateOutletParamsDTOSchema = z.object({
  outletId: z.uuid(),
  organizationId: z.optional(z.nullable(z.string().check(z.minLength(1)))),
})

export type UpdateOutletParamsDTO = z.infer<typeof UpdateOutletParamsDTOSchema>

export const UpdateOutletRequestBodyDTOSchema = z
  .object({
    name: z.optional(z.string().check(z.trim(), z.minLength(1), z.maxLength(120))),
    code: z.optional(z.string().check(z.trim(), z.minLength(1), z.maxLength(32))),
    address: z.optional(z.nullable(z.string().check(z.trim(), z.maxLength(500)))),
    phone: z.optional(z.nullable(z.string().check(z.trim(), z.maxLength(32)))),
    whatsappNumber: z.optional(z.nullable(z.string().check(z.trim(), z.maxLength(32)))),
    socialLinks: z.optional(z.nullable(z.record(z.string(), z.string()))),
    termsAndConditions: z.optional(z.nullable(z.string().check(z.maxLength(4000)))),
    taxRateBps: z.optional(z.number().check(z.int(), z.minimum(0), z.maximum(100_00))),
    serviceFee: z.optional(z.number().check(z.int(), z.minimum(0))),
    isActive: z.optional(z.boolean()),
  })
  .check(
    z.refine((value) => Object.values(value).some((fieldValue) => fieldValue !== undefined), {
      error: 'minimal satu field',
    }),
  )

export type UpdateOutletRequestBodyDTO = z.infer<typeof UpdateOutletRequestBodyDTOSchema>

export const UpdateOutletResponseDTOSchema = OutletDTOSchema
export type UpdateOutletResponseDTO = z.infer<typeof UpdateOutletResponseDTOSchema>

/** Updates an outlet profile by ID. */
export async function updateOutlet({
  params,
  body,
}: {
  params: UpdateOutletParamsDTO
  body: UpdateOutletRequestBodyDTO
}): Promise<UpdateOutletResponseDTO> {
  return await apiCall({
    url: resolveOrganizationEndpoint({
      path: `/outlets/${params.outletId}`,
      organizationId: params.organizationId,
    }),
    schema: UpdateOutletResponseDTOSchema,
    init: {
      method: 'PATCH',
      body: JSON.stringify(body),
    },
  })
}
