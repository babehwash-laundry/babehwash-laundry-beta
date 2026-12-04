export type AuthServerEnv = {
  supabaseUrl: string
  publishableKey: string
}

function readFromProcess(): Partial<AuthServerEnv> {
  return {
    supabaseUrl: process.env.SUPABASE_URL?.trim() || undefined,
    publishableKey: process.env.SUPABASE_PUBLISHABLE_KEY?.trim() || undefined,
  }
}

/**
 * Read Supabase Auth env per-request (Workers inject bindings per isolate/request).
 * NEVER use `VITE_SUPABASE_*` here — Auth credentials stay server-only (BFF HttpOnly session).
 */
export async function getAuthServerEnv(): Promise<AuthServerEnv | null> {
  let supabaseUrl: string | undefined
  let publishableKey: string | undefined

  try {
    const cf = await import('cloudflare:workers')
    const env = cf.env as {
      SUPABASE_URL?: unknown
      SUPABASE_PUBLISHABLE_KEY?: unknown
    }
    if (typeof env.SUPABASE_URL === 'string' && env.SUPABASE_URL.trim()) {
      supabaseUrl = env.SUPABASE_URL.trim()
    }
    if (typeof env.SUPABASE_PUBLISHABLE_KEY === 'string' && env.SUPABASE_PUBLISHABLE_KEY.trim()) {
      publishableKey = env.SUPABASE_PUBLISHABLE_KEY.trim()
    }
  } catch {
    // Outside Cloudflare Workers (local Vite / tests) — fall through to process.env
  }

  if (!supabaseUrl || !publishableKey) {
    const fromProcess = readFromProcess()
    supabaseUrl ??= fromProcess.supabaseUrl
    publishableKey ??= fromProcess.publishableKey
  }

  if (!supabaseUrl || !publishableKey) return null
  return { supabaseUrl: supabaseUrl.replace(/\/+$/, ''), publishableKey }
}
