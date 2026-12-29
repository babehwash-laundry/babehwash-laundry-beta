import { drizzle } from 'drizzle-orm/postgres-js'
import postgres from 'postgres'
import { dbSchema } from './schema'

export type Database = ReturnType<typeof drizzle<typeof dbSchema>>

export type DatabaseInstance = {
  db: Database
  client: ReturnType<typeof postgres>
}

const developmentDatabaseCache = new Map<string, DatabaseInstance>()

const LOCAL_DB_HOSTS = new Set(['localhost', '127.0.0.1', '::1'])

function resolvePostgresSsl(databaseUrl: string): 'require' | undefined {
  try {
    const parsed = new URL(databaseUrl)
    const sslMode = parsed.searchParams.get('sslmode')?.toLowerCase()
    if (sslMode === 'disable') return undefined
    if (sslMode === 'require' || sslMode === 'verify-ca' || sslMode === 'verify-full') {
      return 'require'
    }
    return LOCAL_DB_HOSTS.has(parsed.hostname.toLowerCase()) ? undefined : 'require'
  } catch {
    return undefined
  }
}

export function createDatabase(
  databaseUrl: string,
  options?: { max?: number; idleTimeout?: number; prepare?: boolean },
): DatabaseInstance {
  const ssl = resolvePostgresSsl(databaseUrl)
  const client = postgres(databaseUrl, {
    prepare: options?.prepare ?? false,
    max: options?.max ?? 4,
    fetch_types: false,
    connect_timeout: 10,
    idle_timeout: options?.idleTimeout ?? 5,
    ...(ssl ? { ssl } : {}),
  })

  return {
    db: drizzle(client, { schema: dbSchema }),
    client,
  }
}

export function getDevelopmentDatabase(databaseUrl: string): DatabaseInstance {
  const existing = developmentDatabaseCache.get(databaseUrl)
  if (existing) return existing

  const instance = createDatabase(databaseUrl, { max: 5, idleTimeout: 30 })
  developmentDatabaseCache.set(databaseUrl, instance)
  return instance
}
