import { HealthResponseDTOSchema } from '@babehwash-laundry-beta/shared/health'
import { Hono } from 'hono'
import type { ApiEnv } from '../env'
import { errorBody } from '../http/errors'

export const healthRoutes = new Hono<ApiEnv>()

healthRoutes.get('/health', (c) => {
  const body = HealthResponseDTOSchema.parse({
    status: 'ok',
    service: 'api',
  })

  return c.json(body)
})

healthRoutes.get('/health/ready', async (c) => {
  const database = c.get('getDatabase')?.()
  if (!database) {
    return c.json(errorBody('database_unavailable', 'DATABASE_URL belum diisi'), 503)
  }

  try {
    await database.client`select 1`
  } catch {
    return c.json(errorBody('database_unavailable', 'Database tidak dapat dihubungi'), 503)
  }

  return c.json({ status: 'ok', service: 'api', database: 'ok' })
})
