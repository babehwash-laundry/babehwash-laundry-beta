import { z, type ZodMiniType } from 'zod/v4-mini'
import { profileStore } from '@/stores/profile'

const ApiErrorDetailsSchema = z.object({
  code: z.optional(z.string()),
  message: z.optional(z.string()),
})

const ApiErrorPayloadSchema = z.object({
  error: z.optional(ApiErrorDetailsSchema),
  code: z.optional(z.string()),
  message: z.optional(z.string()),
})

export class ApiClientRequestError extends Error {
  readonly status: number
  readonly code: string

  constructor({ status, code, message }: { status: number; code: string; message: string }) {
    super(message)
    this.name = 'ApiClientRequestError'
    this.status = status
    this.code = code
  }
}

/** Same-origin BFF proxy base. Browser NEVER talks to the API worker with a JS Bearer. */
export function getClientApiBaseUrl(): string {
  return '/api'
}

export type BuildApiHeadersInput = {
  hasJsonBody?: boolean
  headers?: HeadersInit
}

/** Compatibility alias — headers no longer inject Authorization from memory. */
export type BuildBearerHeadersInput = BuildApiHeadersInput

export function buildApiHeaders(input: BuildApiHeadersInput = {}): Record<string, string> {
  const headerMap: Record<string, string> = {
    Accept: 'application/json',
  }

  if (input.hasJsonBody) {
    headerMap['Content-Type'] = 'application/json'
  }

  if (input.headers) {
    new Headers(input.headers).forEach((value, key) => {
      headerMap[key] = value
    })
  }

  return headerMap
}

/** @deprecated Prefer `buildApiHeaders` — Bearer is injected by the BFF proxy, not the browser. */
export const buildBearerHeaders = buildApiHeaders

export type ResolveOrganizationEndpointInput = {
  path: string
  organizationId?: string | null
}

export function resolveOrganizationEndpoint({
  path,
  organizationId,
}: ResolveOrganizationEndpointInput): string {
  const resolvedOrganizationId =
    organizationId ?? profileStore.current.peek()?.me.activeOrganizationId

  if (!resolvedOrganizationId) {
    throw new ApiClientRequestError({
      status: 400,
      code: 'no_active_organization',
      message: 'Organisasi aktif tidak ditemukan.',
    })
  }

  const normalizedPath = path.length === 0 ? '' : path.startsWith('/') ? path : `/${path}`
  return `${getClientApiBaseUrl()}/organizations/${resolvedOrganizationId}${normalizedPath}`
}

async function parseErrorResponse({
  response,
  fallbackMessage,
}: {
  response: Response
  fallbackMessage?: string
}): Promise<ApiClientRequestError> {
  let rawPayload: unknown = null
  try {
    rawPayload = await response.json()
  } catch {
    rawPayload = null
  }

  const parsedError = ApiErrorPayloadSchema.safeParse(rawPayload)
  const errorData = parsedError.success ? (parsedError.data.error ?? parsedError.data) : undefined
  const code = errorData?.code && errorData.code.length > 0 ? errorData.code : 'api_error'
  const message =
    errorData?.message && errorData.message.length > 0
      ? errorData.message
      : (fallbackMessage ?? `Permintaan gagal (${response.status}).`)

  return new ApiClientRequestError({
    status: response.status,
    code,
    message,
  })
}

export type ApiCallInput<TSchema extends ZodMiniType> = {
  url: string
  schema: TSchema
  init?: RequestInit
  fallbackErrorMessage?: string
}

export async function apiCall<TSchema extends ZodMiniType>({
  url,
  schema,
  init,
  fallbackErrorMessage,
}: ApiCallInput<TSchema>): Promise<z.infer<TSchema>> {
  const hasJsonBody = Boolean(init?.body) && !(init?.body instanceof FormData)
  const response = await fetch(url, {
    ...init,
    credentials: init?.credentials ?? 'same-origin',
    headers: buildApiHeaders({
      hasJsonBody,
      headers: init?.headers,
    }),
    cache: init?.cache ?? 'no-store',
  })

  if (!response.ok) {
    throw await parseErrorResponse({
      response,
      fallbackMessage: fallbackErrorMessage,
    })
  }

  if (response.status === 204) {
    const emptyUndefinedResult = schema.safeParse(undefined)
    if (emptyUndefinedResult.success) {
      return emptyUndefinedResult.data
    }
    return schema.parse(null)
  }

  const rawPayload: unknown = await response.json()
  return schema.parse(rawPayload)
}

export type ApiBlobCallInput = {
  url: string
  init?: RequestInit
  fallbackErrorMessage?: string
}

export async function apiBlobCall({
  url,
  init,
  fallbackErrorMessage,
}: ApiBlobCallInput): Promise<Blob> {
  const headers = buildApiHeaders({
    headers: init?.headers,
  })
  delete headers.Accept

  const response = await fetch(url, {
    ...init,
    credentials: init?.credentials ?? 'same-origin',
    headers,
    cache: init?.cache ?? 'no-store',
  })

  if (!response.ok) {
    throw await parseErrorResponse({
      response,
      fallbackMessage: fallbackErrorMessage,
    })
  }

  return await response.blob()
}
