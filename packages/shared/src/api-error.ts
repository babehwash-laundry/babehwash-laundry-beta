import { z } from 'zod/v4-mini'

export const API_ERROR_CODE_LIST = [
  'validation_error',
  'unauthorized',
  'forbidden',
  'not_found',
  'conflict',
  'not_implemented',
  'database_unavailable',
  'internal_error',
] as const

export type ApiErrorCodeDTO = (typeof API_ERROR_CODE_LIST)[number]

export const ApiErrorCodeDTOSchema = Object.assign(
  z.union([
    z.literal('validation_error'),
    z.literal('unauthorized'),
    z.literal('forbidden'),
    z.literal('not_found'),
    z.literal('conflict'),
    z.literal('not_implemented'),
    z.literal('database_unavailable'),
    z.literal('internal_error'),
  ]),
  { options: API_ERROR_CODE_LIST },
)

export const ApiErrorDTOSchema = z.object({
  error: z.object({
    code: z.union([ApiErrorCodeDTOSchema, z.string().check(z.minLength(1))]),
    message: z.string().check(z.minLength(1)),
  }),
})

export type ApiErrorDTO = z.infer<typeof ApiErrorDTOSchema>

/** Compatibility aliases kept until Task 15 removes barrel/legacy names. */
export const apiErrorCodeSchema = ApiErrorCodeDTOSchema
export type ApiErrorCode = ApiErrorCodeDTO
export const apiErrorSchema = ApiErrorDTOSchema
export type ApiError = ApiErrorDTO
