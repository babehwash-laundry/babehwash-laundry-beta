import { z, type ZodMiniType } from 'zod/v4-mini'
import { getApiBaseUrl } from '@/lib/api'
import { profileStore } from '@/stores/profile'
import { sessionStore } from '@/stores/session'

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

export type BuildBearerHeadersInput = {
  token?: string | null
  hasJsonBody?: boolean
  headers?: HeadersInit
}

export function buildBearerHeaders(input: BuildBearerHeadersInput = {}): Record<string, string> {
  const headerMap: Record<string, string> = {
    Accept: 'application/json',
  }

  const resolvedToken = input.token ?? sessionStore.current.peek()?.accessToken
  if (resolvedToken) {
    headerMap.Authorization = `Bearer ${resolvedToken}`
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
  return `${getApiBaseUrl()}/organizations/${resolvedOrganizationId}${normalizedPath}`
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
  token?: string | null
  fallbackErrorMessage?: string
}

export async function apiCall<TSchema extends ZodMiniType>({
  url,
  schema,
  init,
  token,
  fallbackErrorMessage,
}: ApiCallInput<TSchema>): Promise<z.infer<TSchema>> {
  const hasJsonBody = Boolean(init?.body) && !(init?.body instanceof FormData)
  const response = await fetch(url, {
    ...init,
    headers: buildBearerHeaders({
      token,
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
  token?: string | null
  fallbackErrorMessage?: string
}

export async function apiBlobCall({
  url,
  init,
  token,
  fallbackErrorMessage,
}: ApiBlobCallInput): Promise<Blob> {
  const headers = buildBearerHeaders({
    token,
    headers: init?.headers,
  })
  delete headers.Accept

  const response = await fetch(url, {
    ...init,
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
