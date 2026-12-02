import { createFileRoute } from '@tanstack/react-router'
import { proxyToApi, type ApiServiceBinding } from '@/lib/api'

async function proxyApiRequest({ request }: { request: Request }): Promise<Response> {
  let apiBinding: ApiServiceBinding | null = null
  try {
    const cf = await import('cloudflare:workers')
    const candidate = (cf.env as { API?: ApiServiceBinding } | undefined)?.API
    if (candidate && typeof candidate.fetch === 'function') {
      apiBinding = candidate
    }
  } catch {
    // Fallback to local API origin when running outside Cloudflare Workers
  }

  return proxyToApi({
    request,
    apiBindingOverride: apiBinding,
  })
}

export const Route = createFileRoute('/api/$')({
  server: {
    handlers: {
      ANY: proxyApiRequest,
      GET: proxyApiRequest,
      POST: proxyApiRequest,
      PUT: proxyApiRequest,
      PATCH: proxyApiRequest,
      DELETE: proxyApiRequest,
      OPTIONS: proxyApiRequest,
      HEAD: proxyApiRequest,
    },
  },
})
