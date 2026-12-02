const defaultApiUrl = 'http://localhost:3761'
const LOCAL_API_ORIGIN = 'http://localhost:3761'
const SERVICE_BINDING_ORIGIN = 'https://babehwash-laundry-beta-api.internal'

export type ApiServiceBinding = {
  fetch: typeof fetch
}

export function resolveApiBaseUrl(rawUrl: string | undefined): string {
  const trimmed = rawUrl?.trim()
  const configured = trimmed && trimmed.length > 0 ? trimmed : defaultApiUrl
  return configured.replace(/\/+$/, '')
}

export function getApiBaseUrl(): string {
  return resolveApiBaseUrl(import.meta.env.VITE_API_URL)
}

export function stripApiPrefix(pathname: string): string {
  const stripped = pathname.replace(/^\/api(?=\/|$)/, '')
  return stripped.startsWith('/') ? stripped : `/${stripped}`
}

export async function proxyToApi({
  request,
  apiBindingOverride,
}: {
  request: Request
  apiBindingOverride?: ApiServiceBinding | null
}): Promise<Response> {
  const incomingUrl = new URL(request.url)
  const strippedPath = stripApiPrefix(incomingUrl.pathname)
  const search = incomingUrl.search

  const headers = new Headers(request.headers)
  headers.delete('host')

  const method = request.method.toUpperCase()
  const hasBody = method !== 'GET' && method !== 'HEAD'
  const rawBody = hasBody ? await request.arrayBuffer() : undefined

  const init: RequestInit = {
    method,
    headers,
    body: rawBody && rawBody.byteLength > 0 ? rawBody : undefined,
    redirect: 'manual',
  }

  const apiBinding = apiBindingOverride ?? null
  const upstreamResponse =
    apiBinding && typeof apiBinding.fetch === 'function'
      ? await apiBinding.fetch(
          new Request(`${SERVICE_BINDING_ORIGIN}${strippedPath}${search}`, init),
        )
      : await fetch(`${LOCAL_API_ORIGIN}${strippedPath}${search}`, init)

  return new Response(upstreamResponse.body, {
    status: upstreamResponse.status,
    statusText: upstreamResponse.statusText,
    headers: new Headers(upstreamResponse.headers),
  })
}
