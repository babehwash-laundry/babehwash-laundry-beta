import { createFileRoute } from '@tanstack/react-router'
import { extractApiEnvBindings, proxyToApi } from '@/lib/api'

async function proxyApiRequest({ request }: { request: Request }): Promise<Response> {
  let cfEnv: unknown
  try {
    cfEnv = (await import('cloudflare:workers')).env
  } catch {
    // Fallback to local API origin when running outside Cloudflare Workers
  }

  const { apiBinding, apiOrigin } = extractApiEnvBindings(cfEnv)
  return proxyToApi({
    request,
    apiBindingOverride: apiBinding,
    apiOriginOverride: apiOrigin,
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
