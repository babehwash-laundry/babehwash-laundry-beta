import { resolveAuthLocale, type AuthLocale } from './messages'

/**
 * Worker bindings read by the Auth BFF. `SUPABASE_PUBLISHABLE_KEY` is a publishable (not
 * secret-role) key, but it still lives only in `apps/api` (ADR 0010).
 */
export type AuthBindings = {
  SUPABASE_URL?: string | undefined
  SUPABASE_PUBLISHABLE_KEY?: string | undefined
  OAUTH_GOOGLE_ENABLED?: string | boolean | undefined
  APP_LOCALE?: string | undefined
  WEB_ORIGIN?: string | undefined
}

export type AuthServerEnv = {
  supabaseUrl: string
  publishableKey: string
  oauthGoogleEnabled?: boolean
  appLocale?: AuthLocale
}

export type AuthRuntimeFlags = {
  oauthGoogleEnabled: boolean
  appLocale: AuthLocale
}

const DEFAULT_WEB_ORIGINS = ['http://localhost:3760', 'http://127.0.0.1:3760']

function readTrimmedString(value: unknown): string | undefined {
  return typeof value === 'string' && value.trim() ? value.trim() : undefined
}

export function parseBooleanEnv(value: unknown, defaultValue = false): boolean {
  if (typeof value === 'boolean') return value
  if (typeof value === 'string') {
    const normalized = value.trim().toLowerCase()
    if (normalized === 'true' || normalized === '1') return true
    if (normalized === 'false' || normalized === '0') return false
  }
  return defaultValue
}

/** Non-secret runtime flags; safe to call even when Supabase credentials are missing. */
export function getAuthRuntimeFlags(bindings: AuthBindings | undefined): AuthRuntimeFlags {
  return {
    oauthGoogleEnabled: parseBooleanEnv(bindings?.OAUTH_GOOGLE_ENABLED, false),
    appLocale: resolveAuthLocale(readTrimmedString(bindings?.APP_LOCALE)),
  }
}

/** Supabase Auth credentials; returns `null` when `SUPABASE_URL`/`SUPABASE_PUBLISHABLE_KEY` is unset. */
export function getAuthServerEnv(bindings: AuthBindings | undefined): AuthServerEnv | null {
  const supabaseUrl = readTrimmedString(bindings?.SUPABASE_URL)
  const publishableKey = readTrimmedString(bindings?.SUPABASE_PUBLISHABLE_KEY)
  if (!supabaseUrl || !publishableKey) return null

  const flags = getAuthRuntimeFlags(bindings)
  return {
    supabaseUrl: supabaseUrl.replace(/\/+$/, ''),
    publishableKey,
    oauthGoogleEnabled: flags.oauthGoogleEnabled,
    appLocale: flags.appLocale,
  }
}

/** Normalized allowlist of public web origins (`WEB_ORIGIN`, comma-separated). */
export function resolveAllowedWebOrigins(raw: string | undefined): string[] {
  const parsed =
    raw
      ?.split(',')
      .map((origin) => origin.trim().replace(/\/+$/, ''))
      .filter((origin) => origin.length > 0) ?? []
  return parsed.length > 0 ? parsed : DEFAULT_WEB_ORIGINS
}
