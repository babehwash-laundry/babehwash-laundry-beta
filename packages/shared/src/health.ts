import { z } from 'zod/v4-mini'

export const HealthResponseDTOSchema = z.object({
  status: z.literal('ok'),
  service: z.string().check(z.minLength(1)),
})

export type HealthResponseDTO = z.infer<typeof HealthResponseDTOSchema>

/** Compatibility aliases kept until Task 15 removes barrel/legacy names. */
export const healthResponseSchema = HealthResponseDTOSchema
export type HealthResponse = HealthResponseDTO
