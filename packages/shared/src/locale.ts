/** Default locale and timezone; override via APP_LOCALE / APP_TIMEZONE (or VITE_ prefixed in web). */
export const DEFAULT_LOCALE = 'id-ID'
export const DEFAULT_TIMEZONE = 'Asia/Jakarta'

function isValidLocale(value: string): boolean {
  try {
    return Intl.DateTimeFormat.supportedLocalesOf([value]).length > 0
  } catch {
    return false
  }
}

function isValidTimezone(value: string): boolean {
  try {
    new Intl.DateTimeFormat('en-US', { timeZone: value })
    return true
  } catch {
    return false
  }
}

/** Returns a valid locale tag, falling back to DEFAULT_LOCALE for empty/invalid input. */
export function resolveLocale(value?: string | null): string {
  const trimmed = value?.trim()
  return trimmed && isValidLocale(trimmed) ? trimmed : DEFAULT_LOCALE
}

/** Returns a valid IANA timezone, falling back to DEFAULT_TIMEZONE for empty/invalid input. */
export function resolveTimezone(value?: string | null): string {
  const trimmed = value?.trim()
  return trimmed && isValidTimezone(trimmed) ? trimmed : DEFAULT_TIMEZONE
}

function readEnv(names: string[]): string | undefined {
  const meta = (import.meta as unknown as { env?: Record<string, string | undefined> }).env
  const proc = (globalThis as { process?: { env?: Record<string, string | undefined> } }).process
    ?.env
  for (const name of names) {
    const found = meta?.[name] ?? proc?.[name]
    if (found) return found
  }
  return undefined
}

/** Active locale from environment (safe in browser, SSR and Workers). */
export function getAppLocale(): string {
  return resolveLocale(readEnv(['VITE_APP_LOCALE', 'APP_LOCALE']))
}

/** Active timezone from environment (safe in browser, SSR and Workers). */
export function getAppTimezone(): string {
  return resolveTimezone(readEnv(['VITE_APP_TIMEZONE', 'APP_TIMEZONE']))
}
