#!/usr/bin/env node
/**
 * Self-service interactive infrastructure & environment setup CLI.
 *
 * Run directly in your own terminal so secrets never enter AI chat context:
 *   - `setup:staging` (Gate #1): local env files, URL-encoded DB URI, Hyperdrive + wrangler.jsonc, R2
 *   - `setup:prod`    (Gate #2): Cloudflare Worker runtime secrets + GitHub Actions secrets/variables
 *   - `setup:check`   (Verify) : read-only readiness check (never prints secret values)
 */

import { spawnSync } from 'node:child_process'
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { dirname, join, resolve } from 'node:path'
import readline from 'node:readline'
import { Writable } from 'node:stream'
import { pathToFileURL } from 'node:url'
import { parseGhAuthStatus, parseGitRemoteRepo, withCanonicalTty } from './setup-github.mjs'

const PLACEHOLDER_PATTERN =
  /REPLACE_WITH_|__SUPABASE_|YOUR[-_ ]?(?:DATABASE[-_ ]?)?PASSWORD|\[YOUR[^\]]*PASSWORD\]/i

const C = {
  reset: '\x1b[0m',
  bold: '\x1b[1m',
  dim: '\x1b[2m',
  green: '\x1b[32m',
  yellow: '\x1b[33m',
  red: '\x1b[31m',
  cyan: '\x1b[36m',
}

/**
 * Parse a .env file into a plain key-value object (ignores comments & blank lines).
 */
export function parseEnvContent(content) {
  const result = {}
  for (const rawLine of content.split(/\r?\n/)) {
    const line = rawLine.trim()
    if (!line || line.startsWith('#')) continue
    const eqIndex = line.indexOf('=')
    if (eqIndex <= 0) continue
    const key = line.slice(0, eqIndex).trim()
    let value = line.slice(eqIndex + 1).trim()
    if (
      (value.startsWith('"') && value.endsWith('"')) ||
      (value.startsWith("'") && value.endsWith("'"))
    ) {
      value = value.slice(1, -1)
    }
    result[key] = value
  }
  return result
}

/**
 * Merge key-value updates into an existing .env file while preserving comments and unrelated keys.
 */
export function mergeEnvContent(existingContent, updates, headerComment = '') {
  // `null` removes a key; `undefined` leaves it untouched.
  const entries = Object.entries(updates).filter(([, value]) => value !== undefined)
  const remaining = new Map(entries)
  const lines = existingContent ? existingContent.split(/\r?\n/) : []
  const output = []

  if (!existingContent && headerComment) {
    output.push(`# ${headerComment}`)
  }

  for (const line of lines) {
    const activeMatch = line.match(/^\s*([A-Z0-9_]+)\s*=/)
    if (activeMatch && remaining.has(activeMatch[1])) {
      const key = activeMatch[1]
      const value = remaining.get(key)
      remaining.delete(key)
      if (value === null) continue
      output.push(`${key}=${value}`)
      continue
    }
    output.push(line)
  }

  if (remaining.size > 0) {
    if (output.length > 0 && output[output.length - 1].trim() !== '') {
      output.push('')
    }
    for (const [key, value] of remaining.entries()) {
      if (value === null) continue
      output.push(`${key}=${value}`)
    }
  }

  return `${output.join('\n').replace(/\n+$/, '')}\n`
}

/**
 * Detect whether a password string appears to already be URL-encoded (percent-encoded).
 */
export function isLikelyUrlEncoded(value) {
  if (!value || !/%[0-9A-Fa-f]{2}/.test(value)) return false
  try {
    return decodeURIComponent(value) !== value
  } catch {
    return false
  }
}

function isSafelyPercentEncoded(value) {
  if (!value || !/%[0-9A-Fa-f]{2}/.test(value)) return false
  if (/[@#?/:&\s[\]]/.test(value)) return false
  if (/%(?![0-9A-Fa-f]{2})/.test(value)) return false
  try {
    decodeURIComponent(value)
    return true
  } catch {
    return false
  }
}

function encodePasswordValue(password, alreadyEncoded = false) {
  if (!alreadyEncoded) return encodeURIComponent(password)
  if (isSafelyPercentEncoded(password)) return password
  try {
    return encodeURIComponent(decodeURIComponent(password))
  } catch {
    return encodeURIComponent(password)
  }
}

/**
 * Build CLI arguments for `wrangler hyperdrive create` with RLS-safe caching disabled.
 */
export function buildHyperdriveCreateArgs(configName, connectionString) {
  return [
    'hyperdrive',
    'create',
    configName,
    `--connection-string=${connectionString}`,
    '--caching-disabled',
  ]
}

/**
 * Classify `wrangler hyperdrive create` errors into credential errors vs other failures.
 */
export function classifyHyperdriveError(output) {
  if (/\bcode:\s*2013\b|invalid database credentials/i.test(output || '')) {
    return 'invalid_credentials'
  }
  return 'other'
}

const TRANSACTION_POOLER_ERROR =
  'Port 6543 (Transaction Pooler) is incompatible with Drizzle and Cloudflare Hyperdrive. In Supabase Dashboard -> Connect -> Connection String, select Method: Session pooler (port 5432) instead.'

/**
 * Build a valid PostgreSQL Session Pooler URI with URL-encoded password.
 */
export function buildPostgresPoolerUri({
  rawUri = '',
  projectRef = '',
  poolerHost = '',
  password = '',
  port = '5432',
  database = 'postgres',
  alreadyEncoded = false,
}) {
  const trimmedUri = rawUri
    .trim()
    .replace(/^(['"])(.*)\1$/, '$2')
    .trim()

  if (trimmedUri) {
    const match = trimmedUri.match(
      /^(postgres(?:ql)?):\/\/([^:@/]+):(.*)@([^@/?#]+)(\/[^?#]*)?(\?.*)?$/i,
    )
    if (!match) {
      throw new Error(
        'Invalid PostgreSQL URI format. Expected postgresql://user:password@host:5432/postgres',
      )
    }
    const [, scheme, user, uriPass, hostPort, dbPath = '/postgres', query = ''] = match
    const hostOnlyPort = hostPort.includes(':') ? hostPort : `${hostPort}:${port}`
    const normalizedPort = hostOnlyPort.split(':').pop()
    if (hostPort.endsWith(':6543') || normalizedPort === '6543') {
      throw new Error(TRANSACTION_POOLER_ERROR)
    }

    let effectivePass
    if (password !== '') {
      if (PLACEHOLDER_PATTERN.test(password)) {
        throw new Error('Database password is missing or still contains a placeholder.')
      }
      effectivePass = encodePasswordValue(password, alreadyEncoded)
    } else {
      let decodedUriPass = uriPass
      try {
        decodedUriPass = decodeURIComponent(uriPass)
      } catch {
        // Keep raw uriPass if not valid percent-encoding
      }
      if (
        !uriPass ||
        PLACEHOLDER_PATTERN.test(uriPass) ||
        PLACEHOLDER_PATTERN.test(decodedUriPass)
      ) {
        throw new Error('Database password is missing or still contains a placeholder.')
      }
      effectivePass = isSafelyPercentEncoded(uriPass) ? uriPass : encodeURIComponent(uriPass)
    }

    return {
      uri: `${scheme.toLowerCase()}://${user}:${effectivePass}@${hostOnlyPort}${dbPath}${query}`,
      portWarning: null,
    }
  }

  const ref = projectRef.trim()
  const host = poolerHost.trim()
  if (!ref) throw new Error('Supabase project ref is required.')
  if (!host) throw new Error('Supabase Session Pooler host is required.')
  const hostWithoutScheme = host.replace(/^https?:\/\//, '')
  if (hostWithoutScheme.endsWith(':6543') || String(port).trim() === '6543') {
    throw new Error(TRANSACTION_POOLER_ERROR)
  }
  if (!password || PLACEHOLDER_PATTERN.test(password)) {
    throw new Error('Database password is required.')
  }

  const cleanHost = hostWithoutScheme.replace(/:\d+$/, '')
  const encodedPassword = encodePasswordValue(password, alreadyEncoded)
  return {
    uri: `postgresql://postgres.${ref}:${encodedPassword}@${cleanHost}:${port}/${database}`,
    portWarning: null,
  }
}

/**
 * Extract a Cloudflare Hyperdrive ID (32-char hex or UUID) from `wrangler hyperdrive create` output.
 */
export function extractHyperdriveId(output) {
  if (!output) return null
  const trimmed = output.trim()

  // Try JSON output first
  try {
    const parsed = JSON.parse(trimmed)
    if (typeof parsed?.id === 'string' && parsed.id.length >= 16) {
      return parsed.id
    }
    if (typeof parsed?.result?.id === 'string' && parsed.result.id.length >= 16) {
      return parsed.result.id
    }
  } catch {
    // Fall through to text parsing
  }

  const labeledMatch = trimmed.match(
    /(?:\bid\b|configuration\s+id)["'\s:=│|]+([a-f0-9]{32}|[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12})/i,
  )
  if (labeledMatch) return labeledMatch[1]

  const hexMatch = trimmed.match(/\b([a-f0-9]{32})\b/i)
  return hexMatch ? hexMatch[1] : null
}

/**
 * Find an existing Hyperdrive configuration ID by name from `wrangler hyperdrive list` output.
 */
export function findExistingHyperdriveId(output, configName) {
  if (!output || !configName) return null
  const trimmed = output.trim()

  try {
    const parsed = JSON.parse(trimmed)
    const list = Array.isArray(parsed) ? parsed : Array.isArray(parsed?.result) ? parsed.result : []
    const found = list.find((item) => item?.name === configName && typeof item?.id === 'string')
    if (found) return found.id
  } catch {
    // Fall through to table text parsing
  }

  for (const line of trimmed.split(/\r?\n/)) {
    if (!line.includes(configName)) continue
    const idMatch = line.match(
      /\b([a-f0-9]{32}|[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12})\b/i,
    )
    if (idMatch) return idMatch[1]
  }
  return null
}

/**
 * Find the index range `[start, end)` of the `{ ... }` block that follows `"<key>": {`, starting
 * the search at `from`. Skips braces inside JSONC strings and comments. Returns null if absent.
 */
function findJsoncObjectRange(content, key, from = 0, until = content.length) {
  const keyRegex = new RegExp(`"${key}"\\s*:\\s*\\{`, 'g')
  keyRegex.lastIndex = from
  const keyMatch = keyRegex.exec(content)
  if (!keyMatch || keyMatch.index >= until) return null

  const open = keyMatch.index + keyMatch[0].length - 1
  let depth = 0
  for (let i = open; i < until; i += 1) {
    const ch = content[i]
    if (ch === '"') {
      i += 1
      while (i < until && content[i] !== '"') {
        if (content[i] === '\\') i += 1
        i += 1
      }
    } else if (ch === '/' && content[i + 1] === '/') {
      while (i < until && content[i] !== '\n') i += 1
    } else if (ch === '/' && content[i + 1] === '*') {
      const close = content.indexOf('*/', i + 2)
      i = close === -1 ? until : close + 1
    } else if (ch === '{') {
      depth += 1
    } else if (ch === '}') {
      depth -= 1
      if (depth === 0) return { start: open, end: i + 1 }
    }
  }
  return null
}

/**
 * Locate the `env.staging` block of a `wrangler.jsonc` string (null when absent).
 */
export function findWranglerStagingRange(wranglerContent) {
  const envRange = findJsoncObjectRange(wranglerContent, 'env')
  if (!envRange) return null
  return findJsoncObjectRange(wranglerContent, 'staging', envRange.start, envRange.end)
}

/**
 * Return a same-length copy of the content where everything outside the selected environment
 * scope is blanked, so regex offsets stay valid against the original text.
 *  - `production`: top-level config, with the `env.staging` block blanked.
 *  - `staging`: the `env.staging` block only (falls back to top-level when the block is absent).
 */
function scopeWranglerContent(wranglerContent, env) {
  const range = findWranglerStagingRange(wranglerContent)
  if (!range) return { text: wranglerContent, hasStagingBlock: false }
  const blank = (text) => text.replace(/[^\n]/g, ' ')
  const before = wranglerContent.slice(0, range.start)
  const inside = wranglerContent.slice(range.start, range.end)
  const after = wranglerContent.slice(range.end)
  const text =
    env === 'staging'
      ? `${blank(before)}${inside}${blank(after)}`
      : `${before}${blank(inside)}${after}`
  return { text, hasStagingBlock: true }
}

/**
 * Patch the Hyperdrive `id` inside `apps/api/wrangler.jsonc` while keeping JSONC comments intact.
 *
 * `options.env` selects the target scope (default `production`):
 *  - `staging`: patches the Hyperdrive `id` inside `env.staging` (falls back to the top-level
 *    binding only when the file has no `env.staging` block).
 *  - `production`: patches the top-level Hyperdrive `id`, never touching `env.staging`.
 */
export function patchWranglerHyperdriveId(wranglerContent, hyperdriveId, options = {}) {
  if (!hyperdriveId || !/^[a-f0-9-]{16,}$/i.test(hyperdriveId)) {
    throw new Error('Invalid Hyperdrive ID format.')
  }

  const env = options.env === 'staging' ? 'staging' : 'production'
  const { text, hasStagingBlock } = scopeWranglerContent(wranglerContent, env)
  const match = /("hyperdrive"\s*:\s*\[[\s\S]*?"id"\s*:\s*")([^"]*)(")/.exec(text)
  if (!match) {
    const scope = env === 'staging' && hasStagingBlock ? 'env.staging in ' : ''
    throw new Error(
      `Could not find a "hyperdrive" binding with an "id" field in ${scope}wrangler.jsonc.`,
    )
  }

  const idStart = match.index + match[1].length
  return `${wranglerContent.slice(0, idStart)}${hyperdriveId}${wranglerContent.slice(idStart + match[2].length)}`
}

/**
 * Patch `vars.WEB_ORIGIN` in `apps/api/wrangler.jsonc` for the selected scope while keeping JSONC
 * comments intact. `options.env`: `staging` patches `env.staging.vars`; `production` (default)
 * patches the top-level `vars`. Returns the content unchanged when no WEB_ORIGIN var is found.
 */
export function patchWranglerWebOrigin(wranglerContent, origin, options = {}) {
  const value = String(origin || '').trim()
  if (!value || /["\n\r\\]/.test(value)) {
    throw new Error('Invalid WEB_ORIGIN value.')
  }
  const env = options.env === 'staging' ? 'staging' : 'production'
  const { text } = scopeWranglerContent(wranglerContent, env)
  const match = /("WEB_ORIGIN"\s*:\s*")([^"]*)(")/.exec(text)
  if (!match) return wranglerContent
  const start = match.index + match[1].length
  return `${wranglerContent.slice(0, start)}${value}${wranglerContent.slice(start + match[2].length)}`
}

/** Read the current `WEB_ORIGIN` value for the selected scope ('' when absent). */
export function readWranglerWebOrigin(wranglerContent, options = {}) {
  const env = options.env === 'staging' ? 'staging' : 'production'
  const { text } = scopeWranglerContent(wranglerContent, env)
  return /"WEB_ORIGIN"\s*:\s*"([^"]*)"/.exec(text)?.[1] ?? ''
}

/**
 * Detect `wrangler secret put` failures caused by a Worker that has never been deployed
 * (Cloudflare error 10007 "This Worker does not exist on your account").
 */
export function isWorkerNotDeployedError(output) {
  return /\[code:\s*10007\]|worker (?:does not exist|not found)|this worker does not exist/i.test(
    String(output || ''),
  )
}

/** Scopes requested by on-the-fly `gh auth login` (kept aligned with setup-github FULL_ACCESS_SCOPES). */
export const GH_LOGIN_SCOPES = [
  'repo',
  'workflow',
  'read:org',
  'gist',
  'project',
  'admin:public_key',
  'delete_repo',
]

/**
 * Read basic metadata (worker name, hyperdrive id, R2 bucket names) from `wrangler.jsonc`.
 *
 * `options.env` (default `production`) selects which environment's Hyperdrive ID and R2 buckets
 * are reported. For `staging`, values come from `env.staging` (top-level fallback only when the
 * block is absent). The worker name always comes from the top-level config.
 */
export function extractWranglerConfigMeta(wranglerContent, options = {}) {
  const env = options.env === 'staging' ? 'staging' : 'production'
  const topLevel = scopeWranglerContent(wranglerContent, 'production')
  const scoped = env === 'staging' ? scopeWranglerContent(wranglerContent, 'staging') : topLevel

  const nameMatch = topLevel.text.match(/"name"\s*:\s*"([^"]+)"/)
  const hyperdriveMatch = scoped.text.match(/"hyperdrive"\s*:\s*\[[\s\S]*?"id"\s*:\s*"([^"]*)"/)
  const bucketMatches = [...scoped.text.matchAll(/"(?:preview_)?bucket_name"\s*:\s*"([^"]+)"/g)]
  const buckets = [...new Set(bucketMatches.map((m) => m[1]).filter(Boolean))]

  return {
    workerName: nameMatch ? nameMatch[1] : 'babehwash-laundry-beta-api',
    hyperdriveId: hyperdriveMatch ? hyperdriveMatch[1] : '',
    buckets,
    hasStagingEnv: scoped.hasStagingBlock,
  }
}

/**
 * Build the GitHub Actions staging secrets and variables pushed by `setup:staging`.
 * Empty values are dropped so a skipped prompt never overwrites an existing secret.
 */
export function buildStagingGithubPlan({
  cloudflareApiToken = '',
  cloudflareAccountId = '',
  supabaseUrl = '',
  publishableKey = '',
  migrateDatabaseUrl = '',
} = {}) {
  const keep = (entries) => entries.filter(([, value]) => Boolean(value))
  return {
    secrets: keep([
      ['CLOUDFLARE_API_TOKEN', cloudflareApiToken],
      ['CLOUDFLARE_ACCOUNT_ID', cloudflareAccountId],
      ['STAGING_SUPABASE_URL', supabaseUrl],
      ['STAGING_SUPABASE_PUBLISHABLE_KEY', publishableKey],
      ['STAGING_MIGRATE_DATABASE_URL', migrateDatabaseUrl],
      ['PREVIEW_SUPABASE_PUBLISHABLE_KEY', publishableKey],
    ]),
    // Preview/staging URL for API BFF + JWKS (not Vite client). Prefer Secret
    // STAGING_SUPABASE_URL; PREVIEW_SUPABASE_URL remains a Variable fallback for workflows.
    variables: keep([['PREVIEW_SUPABASE_URL', supabaseUrl]]),
  }
}

/**
 * Build the GitHub Actions production secrets pushed by `setup:prod` (matches `deploy.yml`).
 */
export function buildProdGithubSecrets({
  cloudflareApiToken = '',
  cloudflareAccountId = '',
  supabaseUrl = '',
  publishableKey = '',
  migrateDatabaseUrl = '',
} = {}) {
  return [
    ['CLOUDFLARE_API_TOKEN', cloudflareApiToken],
    ['CLOUDFLARE_ACCOUNT_ID', cloudflareAccountId],
    ['PROD_SUPABASE_URL', supabaseUrl],
    ['PROD_SUPABASE_PUBLISHABLE_KEY', publishableKey],
    ['PROD_MIGRATE_DATABASE_URL', migrateDatabaseUrl],
  ].filter(([, value]) => Boolean(value))
}

/**
 * Parse `supabase status -o env` (or plain `supabase status`) output for Local + Docker mode.
 */
export function parseSupabaseStatusOutput(output) {
  const env = parseEnvContent(output)
  const apiUrl = env.API_URL || output.match(/API URL:\s*(\S+)/i)?.[1] || 'http://127.0.0.1:3762'
  const dbUrl =
    env.DB_URL ||
    output.match(/DB URL:\s*(\S+)/i)?.[1] ||
    'postgresql://postgres:postgres@127.0.0.1:3763/postgres'
  const publishableKey =
    env.PUBLISHABLE_KEY ||
    env.ANON_KEY ||
    output.match(/(?:Publishable|anon)\s+key:\s*(\S+)/i)?.[1] ||
    ''

  return { apiUrl, dbUrl, publishableKey }
}

const BASELINE_WEB_ENV_KEYS = ['VITE_API_URL', 'VITE_APP_LOCALE', 'VITE_APP_TIMEZONE']

const BASELINE_API_ENV_KEYS = [
  'ENVIRONMENT',
  'SUPABASE_URL',
  'SUPABASE_PUBLISHABLE_KEY',
  'DATABASE_URL',
  'CLOUDFLARE_HYPERDRIVE_LOCAL_CONNECTION_STRING_HYPERDRIVE',
  'WEB_ORIGIN',
  'APP_LOCALE',
  'APP_TIMEZONE',
  'OAUTH_GOOGLE_ENABLED',
]

/** Legacy client-bake keys to strip from apps/web/.env.local (ADR 0008). */
const LEGACY_WEB_VITE_SUPABASE_CLEARS = {
  VITE_SUPABASE_URL: null,
  VITE_SUPABASE_PUBLISHABLE_KEY: null,
  VITE_SUPABASE_ANON_KEY: null,
}

/**
 * Extract custom required and commented optional env keys from an `.env.example` file.
 */
export function extractCustomEnvKeys(exampleContent, ignoredKeys = []) {
  if (!exampleContent) return { required: [], optional: [] }
  const ignored = new Set(ignoredKeys)
  const required = []
  const requiredSet = new Set()
  const optional = []
  const optionalSet = new Set()

  for (const rawLine of exampleContent.split(/\r?\n/)) {
    const line = rawLine.trim()
    if (!line) continue

    const activeMatch = line.match(/^([A-Z][A-Z0-9_]{2,})\s*=/)
    if (activeMatch) {
      const key = activeMatch[1]
      if (!ignored.has(key) && !requiredSet.has(key)) {
        requiredSet.add(key)
        required.push(key)
      }
      continue
    }

    const commentedMatch = line.match(/^#\s*([A-Z][A-Z0-9_]{2,})\s*=/)
    if (commentedMatch) {
      const key = commentedMatch[1]
      if (!ignored.has(key) && !requiredSet.has(key) && !optionalSet.has(key)) {
        optionalSet.add(key)
        optional.push(key)
      }
    }
  }

  return {
    required,
    optional: optional.filter((key) => !requiredSet.has(key)),
  }
}

/**
 * Inspect local env files & wrangler.jsonc without ever returning secret values.
 */
export function inspectSetupState(rootDir) {
  const checks = []

  const checkEnvFile = (relPath, requiredKeys, areaLabel = relPath) => {
    const absPath = join(rootDir, relPath)
    if (!existsSync(absPath)) {
      checks.push({ area: areaLabel, status: 'missing', detail: 'File does not exist' })
      return null
    }
    const env = parseEnvContent(readFileSync(absPath, 'utf8'))
    const missingKeys = []
    const placeholderKeys = []

    for (const key of requiredKeys) {
      const value = env[key]
      if (!value) {
        missingKeys.push(key)
      } else if (PLACEHOLDER_PATTERN.test(value)) {
        placeholderKeys.push(key)
      }
    }

    if (missingKeys.length > 0) {
      checks.push({
        area: areaLabel,
        status: 'missing',
        detail: `Missing keys: ${missingKeys.join(', ')}`,
      })
    } else if (placeholderKeys.length > 0) {
      checks.push({
        area: areaLabel,
        status: 'placeholder',
        detail: `Unfilled placeholders: ${placeholderKeys.join(', ')}`,
      })
    } else {
      checks.push({
        area: areaLabel,
        status: 'ok',
        detail: `${requiredKeys.length} required keys configured`,
      })
    }

    return env
  }

  // Client env: optional VITE_API_URL only — never require VITE_SUPABASE_* or apps/web/.dev.vars.
  const webEnv = checkEnvFile('apps/web/.env.local', [])
  const apiDevVars = checkEnvFile('apps/api/.dev.vars', [
    'ENVIRONMENT',
    'SUPABASE_URL',
    'SUPABASE_PUBLISHABLE_KEY',
    'DATABASE_URL',
    'CLOUDFLARE_HYPERDRIVE_LOCAL_CONNECTION_STRING_HYPERDRIVE',
  ])
  checkEnvFile('apps/api/.env.local', [
    'ENVIRONMENT',
    'SUPABASE_URL',
    'DATABASE_URL',
    'CLOUDFLARE_HYPERDRIVE_LOCAL_CONNECTION_STRING_HYPERDRIVE',
  ])

  const inspectCustomExampleKeys = (exampleRel, envRel, loadedEnv, ignoredKeys) => {
    const exampleAbs = join(rootDir, exampleRel)
    if (!existsSync(exampleAbs) || !loadedEnv) return
    const { required, optional } = extractCustomEnvKeys(
      readFileSync(exampleAbs, 'utf8'),
      ignoredKeys,
    )

    if (required.length > 0) {
      checkEnvFile(envRel, required, `${envRel} (custom)`)
    }

    if (optional.length > 0) {
      const unset = []
      const placeholders = []
      for (const key of optional) {
        const value = loadedEnv[key]
        if (!value) {
          unset.push(key)
        } else if (PLACEHOLDER_PATTERN.test(value)) {
          placeholders.push(key)
        }
      }

      if (placeholders.length > 0) {
        checks.push({
          area: `${envRel} (optional)`,
          status: 'placeholder',
          detail: `Unfilled placeholders: ${placeholders.join(', ')}`,
        })
      } else if (unset.length > 0) {
        checks.push({
          area: `${envRel} (optional)`,
          status: 'optional',
          detail: `Optional keys unset (fallback active): ${unset.join(', ')}`,
        })
      } else {
        checks.push({
          area: `${envRel} (optional)`,
          status: 'ok',
          detail: `${optional.length} optional key(s) configured`,
        })
      }
    }
  }

  inspectCustomExampleKeys(
    'apps/web/.env.example',
    'apps/web/.env.local',
    webEnv,
    BASELINE_WEB_ENV_KEYS,
  )
  inspectCustomExampleKeys(
    'apps/api/.env.example',
    'apps/api/.dev.vars',
    apiDevVars,
    BASELINE_API_ENV_KEYS,
  )

  const wranglerRel = 'apps/api/wrangler.jsonc'
  const wranglerAbs = join(rootDir, wranglerRel)
  if (!existsSync(wranglerAbs)) {
    checks.push({ area: wranglerRel, status: 'missing', detail: 'File does not exist' })
  } else {
    // setup:staging owns env.staging, so the check reads the staging Hyperdrive ID.
    const meta = extractWranglerConfigMeta(readFileSync(wranglerAbs, 'utf8'), { env: 'staging' })
    if (!meta.hyperdriveId || PLACEHOLDER_PATTERN.test(meta.hyperdriveId)) {
      checks.push({
        area: `${wranglerRel} (HYPERDRIVE)`,
        status: 'placeholder',
        detail: 'Hyperdrive ID is still a placeholder',
      })
    } else {
      checks.push({
        area: `${wranglerRel} (HYPERDRIVE)`,
        status: 'ok',
        detail: `Hyperdrive ID configured (${meta.hyperdriveId.slice(0, 8)}...)`,
      })
    }
  }

  return checks
}

// ---------------------------------------------------------------------------
// Interactive Terminal & Tooling Helpers
// ---------------------------------------------------------------------------

function writeEnvFile(absPath, updates, headerComment) {
  mkdirSync(dirname(absPath), { recursive: true })
  const existing = existsSync(absPath) ? readFileSync(absPath, 'utf8') : ''
  const next = mergeEnvContent(existing, updates, headerComment)
  writeFileSync(absPath, next, 'utf8')
}

/**
 * Format a single-line masked secret redraw string that never exceeds terminal width
 * (preventing `\r` line-wrap duplication when prompts or pasted tokens are long).
 */
export function formatMaskedSecretLine(prompt, valueLength, columns = 80) {
  const maxWidth = Math.max(20, (Number(columns) || 80) - 1)
  if (prompt.length + valueLength <= maxWidth) {
    return `${prompt}${'*'.repeat(valueLength)}`
  }
  const suffix = ` [${valueLength} chars]`
  const availableStars = Math.max(0, maxWidth - prompt.length - suffix.length)
  return `${prompt}${'*'.repeat(availableStars)}${suffix}`
}

/**
 * Word-wrap text cleanly to `columns` without splitting inside a single word or URL.
 */
export function wrapTerminalText(text, columns = 80) {
  const maxWidth = Math.max(24, Number(columns) || 80)
  return String(text ?? '')
    .split('\n')
    .map((paragraph) => {
      const words = paragraph.trim().split(/\s+/).filter(Boolean)
      if (words.length === 0) return ''
      const lines = []
      let current = words[0]
      for (let i = 1; i < words.length; i += 1) {
        const word = words[i]
        if (current.length + 1 + word.length <= maxWidth) {
          current += ` ${word}`
        } else {
          lines.push(current)
          current = word
        }
      }
      lines.push(current)
      return lines.join('\n')
    })
    .join('\n')
}

/**
 * Format a prompt so long questions or defaults wrap cleanly to the terminal viewport
 * and place a short `  > ` input prompt on its own line.
 */
export function formatResponsivePrompt(
  question,
  suffix = '',
  columns = 80,
  { plainSuffix = suffix } = {},
) {
  const cols = Math.max(24, Number(columns) || 80)
  const leadingMatch = String(question ?? '').match(/^(\n+)/)
  const leadingNl = leadingMatch ? leadingMatch[1] : ''
  const plainQuestion = String(question ?? '').slice(leadingNl.length)
  const singleLineLen = plainQuestion.length + plainSuffix.length + 2

  if (singleLineLen <= Math.max(24, cols - 16)) {
    return { header: '', prompt: `${question}${suffix}: ` }
  }

  const wrappedQuestion = wrapTerminalText(plainQuestion, cols)
  const wrappedLines = wrappedQuestion.split('\n')
  const lastLineLen = wrappedLines[wrappedLines.length - 1]?.length ?? 0

  let headerBody = wrappedQuestion
  if (plainSuffix.trim()) {
    if (lastLineLen + plainSuffix.length <= cols) {
      headerBody = `${wrappedQuestion}${suffix}`
    } else {
      headerBody = `${wrappedQuestion}\n  ${suffix.trim()}`
    }
  }

  return {
    header: `${leadingNl}${headerBody}\n`,
    prompt: '  > ',
  }
}

/**
 * Create a single-readline prompter with a mutable stdout stream that masks
 * secret input with `*` and strips bracketed-paste delimiters without closing/re-opening stdin.
 */
export function createPrompter() {
  let muted = false
  let secretPrompt = ''
  let rl = null

  const mutableStdout = new Writable({
    write(chunk, encoding, callback) {
      if (muted) {
        const cleanLine = (rl?.line ?? '').replaceAll('\x1b[200~', '').replaceAll('\x1b[201~', '')
        const line = formatMaskedSecretLine(
          secretPrompt,
          [...cleanLine].length,
          process.stdout.columns || 80,
        )
        process.stdout.write(`\r${line}\x1b[K`)
      } else {
        process.stdout.write(chunk, encoding)
      }
      callback()
    },
  })

  const ensureRl = () => {
    if (!rl) {
      rl = readline.createInterface({
        input: process.stdin,
        output: mutableStdout,
        terminal: Boolean(process.stdin.isTTY),
      })
    }
    return rl
  }

  return {
    text(question, defaultValue = '') {
      const activeRl = ensureRl()
      muted = false
      const plainSuffix = defaultValue ? ` (${defaultValue})` : ''
      const styledSuffix = defaultValue ? ` ${C.dim}(${defaultValue})${C.reset}` : ''
      const isTTY = Boolean(process.stdin.isTTY)
      const { header, prompt } = isTTY
        ? formatResponsivePrompt(question, styledSuffix, process.stdout.columns || 80, {
            plainSuffix,
          })
        : { header: '', prompt: `${question}${styledSuffix}: ` }
      if (header) process.stdout.write(header)
      return new Promise((resolveAnswer) => {
        activeRl.question(prompt, (answer) => {
          resolveAnswer(answer.trim() || defaultValue)
        })
      })
    },
    confirm(question, defaultYes = true) {
      const activeRl = ensureRl()
      muted = false
      const hint = defaultYes ? 'Y/n' : 'y/N'
      const plainSuffix = ` (${hint})`
      const styledSuffix = ` ${C.dim}(${hint})${C.reset}`
      const isTTY = Boolean(process.stdin.isTTY)
      const { header, prompt } = isTTY
        ? formatResponsivePrompt(question, styledSuffix, process.stdout.columns || 80, {
            plainSuffix,
          })
        : { header: '', prompt: `${question}${styledSuffix}: ` }
      if (header) process.stdout.write(header)
      return new Promise((resolveAnswer) => {
        activeRl.question(prompt, (answer) => {
          const normalized = answer.trim().toLowerCase()
          if (!normalized) return resolveAnswer(defaultYes)
          resolveAnswer(normalized === 'y' || normalized === 'yes')
        })
      })
    },
    secret(question) {
      const activeRl = ensureRl()
      return new Promise((resolveAnswer) => {
        const isTTY = Boolean(process.stdin.isTTY)
        const { header, prompt } = isTTY
          ? formatResponsivePrompt(question, '', process.stdout.columns || 80, { plainSuffix: '' })
          : { header: '', prompt: `${question}: ` }
        if (isTTY) {
          if (header) process.stdout.write(header)
          secretPrompt = prompt
          process.stdout.write(secretPrompt)
          muted = true
        } else {
          secretPrompt = prompt
        }
        activeRl.question(isTTY ? '' : secretPrompt, (answer) => {
          const clean = answer
            .replaceAll('\x1b[200~', '')
            .replaceAll('\x1b[201~', '')
            .replace(/[\r\n]+$/, '')
          if (isTTY) {
            const line = formatMaskedSecretLine(
              secretPrompt,
              [...clean].length,
              process.stdout.columns || 80,
            )
            process.stdout.write(`\r${line}\x1b[K\n`)
            muted = false
          }
          secretPrompt = ''
          resolveAnswer(clean)
        })
      })
    },
    runInteractive(fn) {
      if (rl) {
        rl.close()
        rl = null
      }
      muted = false
      secretPrompt = ''
      return withCanonicalTty(fn)
    },
    close() {
      if (rl) {
        rl.close()
        rl = null
      }
    },
  }
}

/**
 * Read a single secret from stdin without echoing plaintext characters.
 */
export async function promptSecret(question) {
  const prompter = createPrompter()
  try {
    return await prompter.secret(question)
  } finally {
    prompter.close()
  }
}

function resolveWranglerRunner(rootDir) {
  const localBins = [
    join(rootDir, 'apps/api/node_modules/.bin/wrangler'),
    join(rootDir, 'node_modules/.bin/wrangler'),
  ]
  for (const bin of localBins) {
    if (existsSync(bin)) return { cmd: bin, prefixArgs: [] }
  }
  const bunCheck = spawnSync('bun', ['--version'], { encoding: 'utf8' })
  if (bunCheck.status === 0) return { cmd: 'bunx', prefixArgs: ['wrangler'] }
  return { cmd: 'npx', prefixArgs: ['--yes', 'wrangler'] }
}

function runWrangler(rootDir, args, { accountId = '', profile = '', input } = {}) {
  const { cmd, prefixArgs } = resolveWranglerRunner(rootDir)
  const finalArgs = [...prefixArgs]
  if (profile) finalArgs.push('--profile', profile)
  finalArgs.push(...args)

  const env = { ...process.env }
  if (accountId) env.CLOUDFLARE_ACCOUNT_ID = accountId

  return spawnSync(cmd, finalArgs, {
    cwd: rootDir,
    env,
    input,
    encoding: 'utf8',
  })
}

// Per-process GitHub token for the selected account. Never mutates ~/.config/gh/hosts.yml
// (never switches the global gh account), so parallel workspaces cannot race on the active account.
let selectedGhToken = ''

function runGh(rootDir, args, { input } = {}) {
  const env = { ...process.env }
  if (selectedGhToken) env.GH_TOKEN = selectedGhToken
  return spawnSync('gh', args, {
    cwd: rootDir,
    env,
    input,
    encoding: 'utf8',
  })
}

/**
 * Report a failed `wrangler secret put`. A Worker that was never deployed is not a fatal error:
 * CI (`deploy-staging.yml` / `deploy.yml`) pushes the secrets on first deploy.
 */
function reportSecretPutFailure(label, name, res, workflow) {
  const output = (res.stderr || res.stdout || '').trim()
  if (isWorkerNotDeployedError(output)) {
    console.log(
      `${C.yellow}Skipped ${label} secret ${name}:${C.reset} the Worker has not had its initial \`wrangler deploy\` yet. GitHub Actions (${workflow}) will push secrets on first deploy, or deploy once and re-run this setup.`,
    )
    return 'not-deployed'
  }
  console.error(`${C.red}Failed to set ${label} secret ${name}:${C.reset} ${output}`)
  return 'failed'
}

function printCheckTable(checks) {
  console.log(`\n${C.bold}Environment & Infra Readiness Check${C.reset}`)
  let allOk = true
  for (const item of checks) {
    const badge =
      item.status === 'ok'
        ? `${C.green}OK${C.reset}`
        : item.status === 'optional'
          ? `${C.cyan}OPTIONAL${C.reset}`
          : item.status === 'placeholder'
            ? `${C.yellow}PLACEHOLDER${C.reset}`
            : `${C.red}MISSING${C.reset}`
    if (item.status !== 'ok' && item.status !== 'optional') allOk = false
    console.log(`  [${badge}] ${item.area} — ${C.dim}${item.detail}${C.reset}`)
  }
  console.log('')
  return allOk
}

// ---------------------------------------------------------------------------
// Command Handlers
// ---------------------------------------------------------------------------

async function resolvePasswordEncoding(prompter, password) {
  if (!password || !isLikelyUrlEncoded(password)) return false
  console.log(
    `${C.yellow}Note:${C.reset} Password looks URL-encoded (e.g. %40). This CLI automatically URL-encodes raw passwords.`,
  )
  return prompter.confirm('Is this password already URL-encoded?', true)
}

function writeStagingApiEnvFiles(rootDir, { supabaseUrl, publishableKey, dbUri }) {
  const header = 'Generated by scripts/setup-infra.mjs (Local + Remote Staging)'
  writeEnvFile(
    join(rootDir, 'apps/api/.dev.vars'),
    {
      ENVIRONMENT: 'staging',
      SUPABASE_URL: supabaseUrl,
      SUPABASE_PUBLISHABLE_KEY: publishableKey,
      DATABASE_URL: dbUri,
      CLOUDFLARE_HYPERDRIVE_LOCAL_CONNECTION_STRING_HYPERDRIVE: dbUri,
      WEB_ORIGIN: 'http://localhost:3760,http://127.0.0.1:3760',
    },
    header,
  )
  writeEnvFile(
    join(rootDir, 'apps/api/.env.local'),
    {
      ENVIRONMENT: 'staging',
      SUPABASE_URL: supabaseUrl,
      DATABASE_URL: dbUri,
      CLOUDFLARE_HYPERDRIVE_LOCAL_CONNECTION_STRING_HYPERDRIVE: dbUri,
      WEB_ORIGIN: 'http://localhost:3760,http://127.0.0.1:3760',
    },
    header,
  )
}

/** Client env: optional API URL only; strip legacy VITE_SUPABASE_* bake keys. */
function writeWebClientEnv(rootDir, { viteApiUrl }, headerComment) {
  writeEnvFile(
    join(rootDir, 'apps/web/.env.local'),
    {
      VITE_API_URL: viteApiUrl,
      ...LEGACY_WEB_VITE_SUPABASE_CLEARS,
    },
    headerComment,
  )
}

function firstNonPlaceholder(...candidates) {
  for (const value of candidates) {
    if (value && !PLACEHOLDER_PATTERN.test(value)) return value
  }
  return ''
}

function hasGithubRemote(rootDir) {
  const res = spawnSync('git', ['remote'], { cwd: rootDir, encoding: 'utf8' })
  return res.status === 0 && res.stdout.trim().length > 0
}

/**
 * Build numbered `gh` account choices and compute the 1-based default index
 * (preferring an account that matches the repository owner, then the active account).
 */
export function buildGhAccountChoices(accounts, repoOwner = '') {
  const normalizedOwner = (repoOwner || '').trim().toLowerCase()
  const options = (accounts || []).map((account) => {
    const matchesOwner = Boolean(
      normalizedOwner && account.username.toLowerCase() === normalizedOwner,
    )
    const tags = []
    if (account.active) tags.push('active')
    if (matchesOwner) tags.push('matches repo owner')
    const suffix = tags.length > 0 ? ` (${tags.join(', ')})` : ''
    return {
      type: 'account',
      username: account.username,
      active: Boolean(account.active),
      matchesOwner,
      label: `${account.username}${suffix}`,
    }
  })

  options.push({
    type: 'login',
    label: 'Login with a different GitHub account (gh auth login)',
  })

  const ownerIdx = options.findIndex((opt) => opt.type === 'account' && opt.matchesOwner)
  const activeIdx = options.findIndex((opt) => opt.type === 'account' && opt.active)
  const defaultIndex = ownerIdx >= 0 ? ownerIdx + 1 : activeIdx >= 0 ? activeIdx + 1 : 1

  return { options, defaultIndex }
}

/** Resolve `<login>`'s token via `gh auth token` and use it for child processes only. */
function useGhAccountToken(rootDir, username) {
  const res = spawnSync('gh', ['auth', 'token', '-h', 'github.com', '-u', username], {
    cwd: rootDir,
    encoding: 'utf8',
  })
  const token = (res.stdout || '').trim()
  if (res.status !== 0 || !token) {
    console.error(
      `${C.red}Failed to read gh token for ${username}:${C.reset} ${(res.stderr || '').trim()}`,
    )
    return false
  }
  selectedGhToken = token
  console.log(
    `${C.green}Using gh account ${username} for this run (global gh state untouched).${C.reset}`,
  )
  return true
}

/**
 * Ensure the right GitHub CLI account is selected (per-process GH_TOKEN) before pushing repository secrets/variables.
 * Lists logged-in accounts (defaulting to repo owner match) or runs `gh auth login` on the fly.
 */
async function ensureGhAccountForSecrets(rootDir, prompter) {
  const remoteRes = spawnSync('git', ['remote', 'get-url', 'origin'], {
    cwd: rootDir,
    encoding: 'utf8',
  })
  const parsedRemote = remoteRes.status === 0 ? parseGitRemoteRepo(remoteRes.stdout.trim()) : null
  if (!parsedRemote) {
    console.log(
      `\n${C.dim}No GitHub \`origin\` remote found in this directory. Skipping GitHub Actions secrets push.${C.reset}`,
    )
    return null
  }

  const runInteractiveLogin = () =>
    prompter.runInteractive(() =>
      spawnSync(
        'gh',
        ['auth', 'login', '-h', 'github.com', '-p', 'ssh', '-w', '-s', GH_LOGIN_SCOPES.join(',')],
        { cwd: rootDir, stdio: 'inherit' },
      ),
    )

  const readAccounts = () => {
    const res = runGh(rootDir, ['auth', 'status'])
    return parseGhAuthStatus(`${res.stdout || ''}\n${res.stderr || ''}`)
  }

  let accounts = readAccounts()
  if (accounts.length === 0) {
    const doLogin = await prompter.confirm(
      `\nNo GitHub CLI (gh) account is logged in for ${parsedRemote.owner}/${parsedRemote.repo}. Run \`gh auth login\` now?`,
      true,
    )
    if (!doLogin) return null
    const loginRes = runInteractiveLogin()
    if (loginRes.status !== 0) {
      console.log(`${C.yellow}gh auth login did not complete. Skipping GitHub secrets.${C.reset}`)
      return null
    }
    accounts = readAccounts()
    if (accounts.length === 0) {
      console.log(`${C.yellow}No active gh account detected after login.${C.reset}`)
      return null
    }
    const activeAfterLogin = accounts.find((a) => a.active) || accounts[0]
    if (!useGhAccountToken(rootDir, activeAfterLogin.username)) return null
    return {
      username: activeAfterLogin.username,
      owner: parsedRemote.owner,
      repo: parsedRemote.repo,
    }
  }

  const { options, defaultIndex } = buildGhAccountChoices(accounts, parsedRemote.owner)
  console.log(`\n${C.bold}GitHub target:${C.reset} ${parsedRemote.owner}/${parsedRemote.repo}`)
  options.forEach((opt, idx) => {
    console.log(`  ${C.cyan}${idx + 1}.${C.reset} ${opt.label}`)
  })

  const rawChoice = await prompter.text(
    'Select GitHub account for secrets push',
    String(defaultIndex),
  )
  const parsedChoice = Number.parseInt(rawChoice, 10)
  const selectedIndex =
    Number.isFinite(parsedChoice) && parsedChoice >= 1 && parsedChoice <= options.length
      ? parsedChoice - 1
      : defaultIndex - 1
  const selected = options[selectedIndex]

  if (selected.type === 'login') {
    const loginRes = runInteractiveLogin()
    if (loginRes.status !== 0) {
      console.log(`${C.yellow}gh auth login did not complete. Skipping GitHub secrets.${C.reset}`)
      return null
    }
    const updatedAccounts = readAccounts()
    const activeAfterLogin = updatedAccounts.find((a) => a.active) || updatedAccounts[0]
    if (!activeAfterLogin) return null
    if (!useGhAccountToken(rootDir, activeAfterLogin.username)) return null
    return {
      username: activeAfterLogin.username,
      owner: parsedRemote.owner,
      repo: parsedRemote.repo,
    }
  }

  if (!useGhAccountToken(rootDir, selected.username)) return null

  return { username: selected.username, owner: parsedRemote.owner, repo: parsedRemote.repo }
}

/**
 * Optional final step of `setup:staging`: push Worker staging runtime secrets (`--env staging`)
 * and GitHub Actions staging secrets/variables. Values travel via stdin or `--body`, never logged.
 */
async function offerStagingSecretPush(
  rootDir,
  prompter,
  { supabaseUrl, publishableKey, dbUri, accountId: knownAccountId, wranglerProfile: knownProfile },
) {
  let accountId = knownAccountId
  let wranglerProfile = knownProfile

  const pushWorkerSecrets = await prompter.confirm(
    '\nPush staging API Worker secrets (SUPABASE_URL + SUPABASE_PUBLISHABLE_KEY + DATABASE_URL)?',
    true,
  )
  if (pushWorkerSecrets) {
    if (!accountId) {
      accountId = await prompter.text(
        'Cloudflare Account ID (leave blank for default)',
        process.env.CLOUDFLARE_ACCOUNT_ID || '',
      )
    }
    if (!wranglerProfile) {
      wranglerProfile = await prompter.text(
        'Wrangler auth profile name (optional; press Enter to use default/active profile)',
        '',
      )
    }
    for (const [name, value] of [
      ['SUPABASE_URL', supabaseUrl],
      ['SUPABASE_PUBLISHABLE_KEY', publishableKey],
      ['DATABASE_URL', dbUri],
    ]) {
      if (!value) continue
      const res = runWrangler(
        rootDir,
        ['secret', 'put', name, '--env', 'staging', '--cwd', 'apps/api'],
        { accountId, profile: wranglerProfile, input: `${value}\n` },
      )
      if (res.status === 0) {
        console.log(`${C.green}Set staging API Worker secret: ${name}${C.reset}`)
      } else {
        reportSecretPutFailure('staging API Worker', name, res, 'deploy-staging.yml')
      }
    }
  }

  if (!hasGithubRemote(rootDir)) {
    console.log(
      `\n${C.dim}Skipping GitHub Actions staging secrets (no git remote configured).${C.reset}`,
    )
    return
  }

  const pushGh = await prompter.confirm(
    '\nPush Staging secrets and variables to GitHub Actions via `gh secret set` / `gh variable set`?',
    true,
  )
  if (!pushGh) return

  const ghTarget = await ensureGhAccountForSecrets(rootDir, prompter)
  if (!ghTarget) return

  console.log(
    `\n${C.dim}Tip: Create an Account API Token in Cloudflare Dashboard -> Manage Account -> Account API Tokens -> Create Token (template "Edit Cloudflare Workers"). Leave empty to skip updating token.${C.reset}`,
  )
  const cfApiToken = await prompter.secret('CLOUDFLARE_API_TOKEN (masked, optional)')
  if (!accountId) {
    accountId = await prompter.text(
      'Cloudflare Account ID (leave blank to skip CLOUDFLARE_ACCOUNT_ID)',
      process.env.CLOUDFLARE_ACCOUNT_ID || '',
    )
  }

  const plan = buildStagingGithubPlan({
    cloudflareApiToken: cfApiToken,
    cloudflareAccountId: accountId,
    supabaseUrl,
    publishableKey,
    migrateDatabaseUrl: dbUri,
  })

  for (const [name, value] of plan.secrets) {
    const res = runGh(rootDir, ['secret', 'set', name], { input: value })
    if (res.status === 0) {
      console.log(`${C.green}Set GitHub Secret: ${name}${C.reset}`)
    } else {
      console.error(
        `${C.red}Failed to set GitHub Secret ${name}:${C.reset} ${(res.stderr || res.stdout).trim()}`,
      )
    }
  }
  for (const [name, value] of plan.variables) {
    const res = runGh(rootDir, ['variable', 'set', name, '--body', value])
    if (res.status === 0) {
      console.log(`${C.green}Set GitHub Variable: ${name}${C.reset}`)
    } else {
      console.error(
        `${C.red}Failed to set GitHub Variable ${name}:${C.reset} ${(res.stderr || res.stdout).trim()}`,
      )
    }
  }
}

function detectPackageManager(rootDir) {
  const pkgPath = join(rootDir, 'package.json')
  if (existsSync(pkgPath)) {
    try {
      const pkg = JSON.parse(readFileSync(pkgPath, 'utf8'))
      if (typeof pkg.packageManager === 'string') {
        if (pkg.packageManager.startsWith('bun@')) return 'bun'
        if (pkg.packageManager.startsWith('pnpm@')) return 'pnpm'
        if (pkg.packageManager.startsWith('npm@')) return 'npm'
      }
    } catch {
      // Fall through to lockfile detection
    }
  }
  if (
    existsSync(join(rootDir, 'pnpm-workspace.yaml')) ||
    existsSync(join(rootDir, 'pnpm-lock.yaml'))
  ) {
    return 'pnpm'
  }
  if (existsSync(join(rootDir, 'package-lock.json'))) return 'npm'
  return 'bun'
}

/**
 * Format the post-`setup:staging` Supabase Auth checklist and next dev command.
 */
export function formatPostStagingChecklist({
  webOrigin = 'http://localhost:3760',
  pm = 'bun',
} = {}) {
  const origin =
    String(webOrigin || 'http://localhost:3760')
      .split(',')[0]
      .trim()
      .replace(/\/+$/, '') || 'http://localhost:3760'
  const packageManager = String(pm || 'bun').trim() || 'bun'

  return [
    'Next steps (Supabase Auth & Local Dev):',
    '  1. Open Supabase Dashboard -> Authentication -> URL Configuration -> Redirect URLs and add:',
    `     - ${origin}/api/auth/callback`,
    `     - ${origin}/**`,
    '  2. For staging UAT, open Authentication -> Sign In / Providers -> Email and disable "Confirm email"',
    '     (avoids the 2 emails/hour built-in mailer rate limit; re-enable with Custom SMTP before production).',
    `  3. Start the app with \`${packageManager} run dev\` and open ${origin}.`,
  ].join('\n')
}

async function runStagingSetup(rootDir) {
  console.log(
    `\n${C.bold}${C.cyan}=== Self-Service Staging Setup (Human-Only Gate #1) ===${C.reset}`,
  )
  console.log(
    `${C.dim}Runs locally in your terminal. Passwords & tokens are masked and never printed.${C.reset}\n`,
  )

  const prompter = createPrompter()
  try {
    const modeChoice = await prompter.text(
      'Select local dev mode [1 = Local + Remote Staging (recommended), 2 = Local + Docker]',
      '1',
    )

    if (modeChoice === '2') {
      const statusRes = spawnSync('supabase', ['status', '-o', 'env'], {
        cwd: rootDir,
        encoding: 'utf8',
      })
      const parsed =
        statusRes.status === 0
          ? parseSupabaseStatusOutput(statusRes.stdout)
          : {
              apiUrl: 'http://127.0.0.1:3762',
              dbUrl: 'postgresql://postgres:postgres@127.0.0.1:3763/postgres',
              publishableKey: '',
            }

      const apiUrl = await prompter.text('Local Supabase API URL', parsed.apiUrl)
      const dbUrl = await prompter.text('Local Supabase DB URL', parsed.dbUrl)
      const pubKey = await prompter.text(
        'Local Supabase Publishable Key (from `supabase status`)',
        parsed.publishableKey,
      )

      const dockerHeader = 'Generated by scripts/setup-infra.mjs (Local + Docker)'
      writeWebClientEnv(rootDir, { viteApiUrl: 'http://localhost:3761' }, dockerHeader)
      writeEnvFile(
        join(rootDir, 'apps/api/.dev.vars'),
        {
          ENVIRONMENT: 'development',
          SUPABASE_URL: apiUrl,
          SUPABASE_PUBLISHABLE_KEY: pubKey,
          DATABASE_URL: dbUrl,
          CLOUDFLARE_HYPERDRIVE_LOCAL_CONNECTION_STRING_HYPERDRIVE: dbUrl,
          WEB_ORIGIN: 'http://localhost:3760,http://127.0.0.1:3760',
        },
        dockerHeader,
      )
      writeEnvFile(
        join(rootDir, 'apps/api/.env.local'),
        {
          ENVIRONMENT: 'development',
          SUPABASE_URL: apiUrl,
          DATABASE_URL: dbUrl,
          CLOUDFLARE_HYPERDRIVE_LOCAL_CONNECTION_STRING_HYPERDRIVE: dbUrl,
          WEB_ORIGIN: 'http://localhost:3760,http://127.0.0.1:3760',
        },
        dockerHeader,
      )
      console.log(
        `\n${C.green}Local Docker env files updated (API BFF → apps/api/.dev.vars; no VITE_SUPABASE_*).${C.reset}`,
      )
      printCheckTable(inspectSetupState(rootDir))
      return
    }

    // Mode 1: Local + Remote Staging
    const existingWebEnv = existsSync(join(rootDir, 'apps/web/.env.local'))
      ? parseEnvContent(readFileSync(join(rootDir, 'apps/web/.env.local'), 'utf8'))
      : {}
    const existingApiDevVars = existsSync(join(rootDir, 'apps/api/.dev.vars'))
      ? parseEnvContent(readFileSync(join(rootDir, 'apps/api/.dev.vars'), 'utf8'))
      : {}
    const existingWebDevVars = existsSync(join(rootDir, 'apps/web/.dev.vars'))
      ? parseEnvContent(readFileSync(join(rootDir, 'apps/web/.dev.vars'), 'utf8'))
      : {}
    const existingApiExample = existsSync(join(rootDir, 'apps/api/.env.example'))
      ? parseEnvContent(readFileSync(join(rootDir, 'apps/api/.env.example'), 'utf8'))
      : {}

    const defaultSupaUrl = firstNonPlaceholder(
      existingApiDevVars.SUPABASE_URL,
      existingWebDevVars.SUPABASE_URL, // legacy migrate
      existingWebEnv.VITE_SUPABASE_URL, // legacy migrate
      existingApiExample.SUPABASE_URL,
    )

    const supabaseUrl = await prompter.text(
      'Supabase Staging Project URL (https://<ref>.supabase.co)',
      defaultSupaUrl,
    )
    const defaultPubKey = firstNonPlaceholder(
      existingApiDevVars.SUPABASE_PUBLISHABLE_KEY,
      existingWebDevVars.SUPABASE_PUBLISHABLE_KEY, // legacy migrate
      existingWebEnv.VITE_SUPABASE_PUBLISHABLE_KEY, // legacy migrate
    )
    const publishableKey = await prompter.text(
      'Supabase Staging Publishable Key (sb_publishable_...)',
      defaultPubKey,
    )

    console.log(
      `\n${C.dim}Tip: In Supabase Dashboard -> Connect -> Session pooler (:5432), copy the full URI (you can keep [YOUR-PASSWORD] or [YOUR-DATABASE-PASSWORD] as-is; enter your raw password below without URL-encoding it).${C.reset}`,
    )
    let rawPoolerUri = await prompter.text('Supabase Staging Session Pooler URI (:5432)')
    let dbPassword = await prompter.secret(
      'Supabase Staging DB Password (masked; raw password, leave empty if embedded in URI)',
    )
    let alreadyEncoded = await resolvePasswordEncoding(prompter, dbPassword)

    let { uri: dbUri, portWarning } = buildPostgresPoolerUri({
      rawUri: rawPoolerUri,
      password: dbPassword,
      alreadyEncoded,
    })
    if (portWarning) {
      console.log(`${C.yellow}Warning:${C.reset} ${portWarning}`)
    }

    const stagingHeader = 'Generated by scripts/setup-infra.mjs (Local + Remote Staging)'
    writeWebClientEnv(rootDir, { viteApiUrl: 'http://localhost:3761' }, stagingHeader)

    writeStagingApiEnvFiles(rootDir, { supabaseUrl, publishableKey, dbUri })
    console.log(
      `${C.green}Updated apps/web/.env.local, apps/api/.dev.vars, and apps/api/.env.local.${C.reset}`,
    )
    console.log(
      `${C.dim}API BFF secrets live in apps/api/.dev.vars (SUPABASE_URL + SUPABASE_PUBLISHABLE_KEY). Legacy VITE_SUPABASE_* stripped from .env.local.${C.reset}`,
    )

    // Cloudflare Hyperdrive & R2
    const wranglerPath = join(rootDir, 'apps/api/wrangler.jsonc')
    const wranglerContent = readFileSync(wranglerPath, 'utf8')
    const meta = extractWranglerConfigMeta(wranglerContent, { env: 'staging' })
    const defaultHyperdriveName = meta.workerName.replace(/-api$/, '-db')

    const setupHyperdrive = await prompter.confirm(
      `\nConfigure Cloudflare Hyperdrive (${defaultHyperdriveName}) and update env.staging in apps/api/wrangler.jsonc now?`,
      true,
    )

    let accountId = process.env.CLOUDFLARE_ACCOUNT_ID || ''
    let wranglerProfile = ''

    if (setupHyperdrive) {
      accountId = await prompter.text(
        'Cloudflare Account ID (leave blank to use default wrangler account)',
        accountId,
      )
      wranglerProfile = await prompter.text(
        'Wrangler auth profile name (optional; press Enter to use default/active profile)',
        '',
      )
      const configName = await prompter.text('Hyperdrive configuration name', defaultHyperdriveName)

      console.log(`${C.dim}Checking existing Hyperdrive configurations...${C.reset}`)
      const listRes = runWrangler(rootDir, ['hyperdrive', 'list'], {
        accountId,
        profile: wranglerProfile,
      })

      let hyperdriveId =
        listRes.status === 0 ? findExistingHyperdriveId(listRes.stdout, configName) : null
      let createAttempted = false
      let createSucceeded = false

      if (hyperdriveId) {
        console.log(
          `${C.green}Found existing Hyperdrive config "${configName}" (${hyperdriveId.slice(0, 8)}...). Reusing it.${C.reset}`,
        )
      } else {
        while (true) {
          createAttempted = true
          console.log(
            `${C.dim}Creating Hyperdrive configuration "${configName}" (--caching-disabled)...${C.reset}`,
          )
          const createRes = runWrangler(rootDir, buildHyperdriveCreateArgs(configName, dbUri), {
            accountId,
            profile: wranglerProfile,
          })

          if (createRes.status === 0) {
            createSucceeded = true
            hyperdriveId = extractHyperdriveId(`${createRes.stdout}\n${createRes.stderr}`)
            break
          }

          const errOutput = createRes.stderr || createRes.stdout
          console.error(
            `${C.red}Failed to create Hyperdrive configuration.${C.reset}\n${errOutput}`,
          )

          if (classifyHyperdriveError(errOutput) === 'invalid_credentials') {
            console.log(
              `${C.yellow}Diagnosis:${C.reset} Hyperdrive rejected the PostgreSQL credentials (code 2013). Common causes: wrong DB password, double URL-encoding (e.g. %40 encoded again), or mismatched Supabase pooler host/user.`,
            )
            const retryCreds = await prompter.confirm(
              'Re-enter Staging DB URI/password, update local env files, and retry Hyperdrive creation?',
              true,
            )
            if (retryCreds) {
              rawPoolerUri = await prompter.text(
                'Supabase Staging Session Pooler URI (:5432)',
                rawPoolerUri,
              )
              dbPassword = await prompter.secret(
                'Supabase Staging DB Password (masked; raw password, leave empty if embedded in URI)',
              )
              alreadyEncoded = await resolvePasswordEncoding(prompter, dbPassword)
              const rebuilt = buildPostgresPoolerUri({
                rawUri: rawPoolerUri,
                password: dbPassword,
                alreadyEncoded,
              })
              dbUri = rebuilt.uri
              if (rebuilt.portWarning) {
                console.log(`${C.yellow}Warning:${C.reset} ${rebuilt.portWarning}`)
              }
              writeStagingApiEnvFiles(rootDir, { supabaseUrl, dbUri })
              console.log(
                `${C.green}Updated apps/api/.dev.vars and apps/api/.env.local with new credentials.${C.reset}`,
              )
              continue
            }
            console.log(
              `${C.yellow}Warning:${C.reset} apps/api/.dev.vars and apps/api/.env.local still hold the credentials that failed Hyperdrive validation.`,
            )
          } else {
            console.log(
              `${C.yellow}Hyperdrive was not created; apps/api/wrangler.jsonc was left unchanged.${C.reset}`,
            )
          }
          break
        }
      }

      if (hyperdriveId) {
        const updatedWrangler = patchWranglerHyperdriveId(wranglerContent, hyperdriveId, {
          env: 'staging',
        })
        writeFileSync(wranglerPath, updatedWrangler, 'utf8')
        console.log(
          `${C.green}Updated apps/api/wrangler.jsonc with Hyperdrive ID ${hyperdriveId.slice(0, 8)}...${C.reset}`,
        )
      } else if (!createAttempted || createSucceeded) {
        console.log(
          `${C.yellow}Could not auto-detect Hyperdrive ID. You can paste it manually into apps/api/wrangler.jsonc.${C.reset}`,
        )
      }
    }

    if (meta.buckets.length > 0) {
      const setupR2 = await prompter.confirm(
        `Create missing Cloudflare staging R2 bucket(s) now (${meta.buckets.join(', ')})?`,
        true,
      )
      if (setupR2) {
        if (!accountId) {
          accountId = await prompter.text(
            'Cloudflare Account ID (leave blank for default)',
            process.env.CLOUDFLARE_ACCOUNT_ID || '',
          )
        }
        for (const bucket of meta.buckets) {
          const r2Res = runWrangler(rootDir, ['r2', 'bucket', 'create', bucket], {
            accountId,
            profile: wranglerProfile,
          })
          if (r2Res.status === 0) {
            console.log(`${C.green}Created R2 bucket: ${bucket}${C.reset}`)
          } else if (/already exists/i.test(`${r2Res.stdout}${r2Res.stderr}`)) {
            console.log(`${C.green}R2 bucket already exists: ${bucket}${C.reset}`)
          } else {
            console.log(
              `${C.yellow}R2 bucket "${bucket}" warning:${C.reset} ${(r2Res.stderr || r2Res.stdout).trim()}`,
            )
          }
        }
      }
    }

    await offerStagingSecretPush(rootDir, prompter, {
      supabaseUrl,
      publishableKey,
      dbUri,
      accountId,
      wranglerProfile,
    })

    const ok = printCheckTable(inspectSetupState(rootDir))
    if (ok) {
      console.log(
        `${C.green}${C.bold}Staging setup complete.${C.reset} You can now reply "done" to the agent or run your dev server.\n`,
      )
    } else {
      console.log(
        `${C.yellow}Some items still need attention above before starting staging verification.${C.reset}\n`,
      )
    }
    console.log(
      `${formatPostStagingChecklist({
        webOrigin: 'http://localhost:3760',
        pm: detectPackageManager(rootDir),
      })}\n`,
    )
  } finally {
    prompter.close()
  }
}

/**
 * Patch `apps/api/wrangler.jsonc` for production parity: WEB_ORIGIN (staging + production),
 * production Hyperdrive ID (create or reuse), and production R2 bucket(s).
 */
async function configureProdWrangler(rootDir, prompter, { accountId, wranglerProfile, dbUri }) {
  const wranglerPath = join(rootDir, 'apps/api/wrangler.jsonc')
  if (!existsSync(wranglerPath)) {
    console.log(
      `${C.yellow}apps/api/wrangler.jsonc not found; skipping wrangler patching.${C.reset}`,
    )
    return
  }
  let content = readFileSync(wranglerPath, 'utf8')

  // WEB_ORIGIN (CORS allow-list for the API) per deployed environment
  for (const env of ['staging', 'production']) {
    const current = readWranglerWebOrigin(content, { env })
    const isLocal = !current || /localhost|127\.0\.0\.1/.test(current)
    const origin = (
      await prompter.text(
        `${env === 'staging' ? 'Staging' : 'Production'} web origin for API WEB_ORIGIN (https://app.example.com; Enter to keep current)`,
        isLocal ? '' : current,
      )
    ).trim()
    if (!origin) continue
    try {
      content = patchWranglerWebOrigin(content, origin, { env })
      writeFileSync(wranglerPath, content, 'utf8')
      console.log(`${C.green}Updated ${env} WEB_ORIGIN in apps/api/wrangler.jsonc.${C.reset}`)
    } catch (err) {
      console.log(`${C.yellow}Skipped ${env} WEB_ORIGIN:${C.reset} ${err.message}`)
    }
  }

  const meta = extractWranglerConfigMeta(content, { env: 'production' })

  // Production Hyperdrive
  const needsHyperdrive = !meta.hyperdriveId || PLACEHOLDER_PATTERN.test(meta.hyperdriveId)
  if (needsHyperdrive) {
    const defaultName = `${meta.workerName.replace(/-api$/, '-db')}`
    const configName = await prompter.text('Production Hyperdrive configuration name', defaultName)
    const listRes = runWrangler(rootDir, ['hyperdrive', 'list'], {
      accountId,
      profile: wranglerProfile,
    })
    let hyperdriveId =
      listRes.status === 0 ? findExistingHyperdriveId(listRes.stdout, configName) : null
    if (hyperdriveId) {
      console.log(
        `${C.green}Found existing Hyperdrive config "${configName}" (${hyperdriveId.slice(0, 8)}...). Reusing it.${C.reset}`,
      )
    } else {
      const createRes = runWrangler(rootDir, buildHyperdriveCreateArgs(configName, dbUri), {
        accountId,
        profile: wranglerProfile,
      })
      if (createRes.status === 0) {
        hyperdriveId = extractHyperdriveId(`${createRes.stdout}\n${createRes.stderr}`)
      } else {
        console.error(
          `${C.red}Failed to create production Hyperdrive:${C.reset} ${(createRes.stderr || createRes.stdout).trim()}`,
        )
      }
    }
    if (hyperdriveId) {
      content = patchWranglerHyperdriveId(content, hyperdriveId, { env: 'production' })
      writeFileSync(wranglerPath, content, 'utf8')
      console.log(
        `${C.green}Updated apps/api/wrangler.jsonc with production Hyperdrive ID ${hyperdriveId.slice(0, 8)}...${C.reset}`,
      )
    } else {
      console.log(
        `${C.yellow}Production Hyperdrive ID not set; paste it manually into apps/api/wrangler.jsonc.${C.reset}`,
      )
    }
  } else {
    console.log(`${C.green}Production Hyperdrive ID already configured.${C.reset}`)
  }

  // Production R2 bucket(s) (top-level only; preview buckets belong to staging)
  const prodScope = scopeWranglerContent(content, 'production').text
  const prodBuckets = [
    ...new Set(
      [...prodScope.matchAll(/"bucket_name"\s*:\s*"([^"]+)"/g)].map((m) => m[1]).filter(Boolean),
    ),
  ]
  for (const bucket of prodBuckets) {
    const r2Res = runWrangler(rootDir, ['r2', 'bucket', 'create', bucket], {
      accountId,
      profile: wranglerProfile,
    })
    if (r2Res.status === 0) {
      console.log(`${C.green}Created production R2 bucket: ${bucket}${C.reset}`)
    } else if (/already exists/i.test(`${r2Res.stdout}${r2Res.stderr}`)) {
      console.log(`${C.green}Production R2 bucket already exists: ${bucket}${C.reset}`)
    } else {
      console.log(
        `${C.yellow}R2 bucket "${bucket}" warning:${C.reset} ${(r2Res.stderr || r2Res.stdout).trim()}`,
      )
    }
  }
}

async function runProdSetup(rootDir) {
  console.log(
    `\n${C.bold}${C.cyan}=== Self-Service Production Setup (Human-Only Gate #2) ===${C.reset}`,
  )
  console.log(
    `${C.dim}Pushes Cloudflare Worker secrets and GitHub Actions secrets via stdin (never printed or logged).${C.reset}\n`,
  )

  const prompter = createPrompter()
  try {
    const prodSupabaseUrl = await prompter.text(
      'Production Supabase URL (https://<prod-ref>.supabase.co)',
    )
    const prodPublishableKey = await prompter.text(
      'Production Supabase Publishable Key (sb_publishable_...)',
    )
    const rawProdPoolerUri = await prompter.text('Production Supabase Session Pooler URI (:5432)')
    const prodDbPassword = await prompter.secret(
      'Production Supabase DB Password (masked; raw password, leave empty if embedded in URI)',
    )
    const alreadyEncoded = await resolvePasswordEncoding(prompter, prodDbPassword)

    const { uri: prodDbUri, portWarning } = buildPostgresPoolerUri({
      rawUri: rawProdPoolerUri,
      password: prodDbPassword,
      alreadyEncoded,
    })
    if (portWarning) {
      console.log(`${C.yellow}Warning:${C.reset} ${portWarning}`)
    }

    const accountId = await prompter.text(
      'Cloudflare Account ID',
      process.env.CLOUDFLARE_ACCOUNT_ID || '',
    )
    const wranglerProfile = await prompter.text(
      'Wrangler auth profile name (optional; press Enter to use default/active profile)',
      '',
    )

    // 0. Production wrangler.jsonc: WEB_ORIGIN (staging + production), Hyperdrive, R2 bucket
    await configureProdWrangler(rootDir, prompter, {
      accountId,
      wranglerProfile,
      dbUri: prodDbUri,
    })

    // 1. Cloudflare Worker runtime secrets (API Auth BFF + JWKS + DB)
    const pushWorkerSecrets = await prompter.confirm(
      '\nPush API Worker secrets (SUPABASE_URL + SUPABASE_PUBLISHABLE_KEY + DATABASE_URL)?',
      true,
    )
    if (pushWorkerSecrets) {
      for (const [name, value] of [
        ['SUPABASE_URL', prodSupabaseUrl],
        ['SUPABASE_PUBLISHABLE_KEY', prodPublishableKey],
        ['DATABASE_URL', prodDbUri],
      ]) {
        if (!value) continue
        const res = runWrangler(rootDir, ['secret', 'put', name, '--cwd', 'apps/api'], {
          accountId,
          profile: wranglerProfile,
          input: `${value}\n`,
        })
        if (res.status === 0) {
          console.log(`${C.green}Set API Worker secret: ${name}${C.reset}`)
        } else {
          reportSecretPutFailure('API Worker', name, res, 'deploy.yml')
        }
      }
    }

    // 2. GitHub Actions Repository Secrets
    const pushGhSecrets = await prompter.confirm(
      '\nPush Production Repository Secrets to GitHub Actions via `gh secret set`?',
      true,
    )
    if (pushGhSecrets) {
      const ghTarget = await ensureGhAccountForSecrets(rootDir, prompter)
      if (!ghTarget) return
      console.log(
        `\n${C.dim}Tip: Create an Account API Token in Cloudflare Dashboard -> Manage Account -> Account API Tokens -> Create Token (template "Edit Cloudflare Workers"). Leave empty to skip updating token.${C.reset}`,
      )
      const cfApiToken = await prompter.secret('CLOUDFLARE_API_TOKEN (masked, optional)')

      const ghSecrets = buildProdGithubSecrets({
        cloudflareApiToken: cfApiToken,
        cloudflareAccountId: accountId,
        supabaseUrl: prodSupabaseUrl,
        publishableKey: prodPublishableKey,
        migrateDatabaseUrl: prodDbUri,
      })

      for (const [name, value] of ghSecrets) {
        const res = runGh(rootDir, ['secret', 'set', name], { input: value })
        if (res.status === 0) {
          console.log(`${C.green}Set GitHub Secret: ${name}${C.reset}`)
        } else {
          console.error(
            `${C.red}Failed to set GitHub Secret ${name}:${C.reset} ${(res.stderr || res.stdout).trim()}`,
          )
        }
      }

      const pushPreview = await prompter.confirm(
        'Also push Staging/Preview GitHub Secret & Variable from local apps/api/.dev.vars?',
        false,
      )
      const apiDevVarsPath = join(rootDir, 'apps/api/.dev.vars')
      if (pushPreview && existsSync(apiDevVarsPath)) {
        const apiDevVars = parseEnvContent(readFileSync(apiDevVarsPath, 'utf8'))
        if (apiDevVars.SUPABASE_PUBLISHABLE_KEY) {
          const r1 = runGh(rootDir, ['secret', 'set', 'PREVIEW_SUPABASE_PUBLISHABLE_KEY'], {
            input: apiDevVars.SUPABASE_PUBLISHABLE_KEY,
          })
          if (r1.status === 0) {
            console.log(`${C.green}Set GitHub Secret: PREVIEW_SUPABASE_PUBLISHABLE_KEY${C.reset}`)
          }
        }
        if (apiDevVars.SUPABASE_URL) {
          const r2 = runGh(rootDir, [
            'variable',
            'set',
            'PREVIEW_SUPABASE_URL',
            '--body',
            apiDevVars.SUPABASE_URL,
          ])
          if (r2.status === 0) {
            console.log(`${C.green}Set GitHub Variable: PREVIEW_SUPABASE_URL${C.reset}`)
          }
        }
      } else if (pushPreview) {
        console.log(
          `${C.yellow}Skipped:${C.reset} apps/api/.dev.vars missing — run setup:staging first.`,
        )
      }
    }

    console.log(
      `\n${C.green}${C.bold}Production secrets setup finished.${C.reset} Remember to verify the initial production owner user in Supabase Auth Dashboard.\n`,
    )
  } finally {
    prompter.close()
  }
}

async function main() {
  const rootDir = resolve(process.cwd())
  const command = (process.argv[2] || 'check').toLowerCase()

  if (command === 'staging') {
    await runStagingSetup(rootDir)
    return
  }
  if (command === 'prod' || command === 'production') {
    await runProdSetup(rootDir)
    return
  }
  if (command === 'check') {
    const ok = printCheckTable(inspectSetupState(rootDir))
    process.exitCode = ok ? 0 : 1
    return
  }

  console.log('Usage: node scripts/setup-infra.mjs <staging|prod|check>')
  process.exitCode = 1
}

const isDirectRun =
  process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href

if (isDirectRun) {
  main().catch((err) => {
    console.error(
      `${C.red}Setup failed:${C.reset} ${err instanceof Error ? err.message : String(err)}`,
    )
    process.exit(1)
  })
}
