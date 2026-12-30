import {
  MeResponseDTOSchema,
  RoleDTOSchema,
  type MeResponseDTO,
} from '@babehwash-laundry-beta/shared/auth'
import { eq } from 'drizzle-orm'
import { z } from 'zod/v4-mini'
import { createDatabase, type Database } from '../db/client'
import { memberships, users } from '../db/schema'
import { buildAvatarFields } from '../db/types'

const encoder = new TextEncoder()
const decoder = new TextDecoder()

export const SupabaseJwtClaimsDTOSchema = z.object({
  sub: z.uuid(),
  email: z.optional(z.nullable(z.string())),
  aud: z.optional(z.union([z.string(), z.array(z.string())])),
  iss: z.optional(z.string()),
  exp: z.number(),
  nbf: z.optional(z.number()),
  iat: z.optional(z.number()),
})

export type SupabaseJwtClaims = z.infer<typeof SupabaseJwtClaimsDTOSchema>

export type VerifySupabaseJwtOptions = {
  jwksUrl: string
  fetchJwks?: ((url: string) => Promise<{ keys: Record<string, unknown>[] } | null>) | undefined
  audience?: string | undefined
  issuer?: string | undefined
  nowSeconds?: (() => number) | undefined
}

const jwksCache = new Map<string, { fetchedAt: number; keys: Record<string, unknown>[] }>()
const jwksCacheTtlMs = 10 * 60 * 1000

export function resolveJwksUrl(supabaseUrl?: string | undefined): string | undefined {
  const url = supabaseUrl?.trim()
  if (!url) return undefined
  return `${url.replace(/\/+$/, '')}/auth/v1/.well-known/jwks.json`
}

async function defaultFetchJwks(url: string): Promise<{ keys: Record<string, unknown>[] } | null> {
  try {
    const response = await fetch(url, { headers: { Accept: 'application/json' } })
    if (!response.ok) return null
    const body = (await response.json()) as unknown
    if (!isRecord(body) || !Array.isArray(body.keys)) return null
    return {
      keys: body.keys.filter((entry): entry is Record<string, unknown> => isRecord(entry)),
    }
  } catch {
    return null
  }
}

async function loadJwksKeys(
  jwksUrl: string,
  options: {
    forceRefresh?: boolean
    fetchJwks?: VerifySupabaseJwtOptions['fetchJwks']
  },
): Promise<Record<string, unknown>[]> {
  if (!options.fetchJwks && !options.forceRefresh) {
    const cached = jwksCache.get(jwksUrl)
    if (cached && Date.now() - cached.fetchedAt < jwksCacheTtlMs) {
      return cached.keys
    }
  }

  const fetcher = options.fetchJwks ?? defaultFetchJwks
  const payload = await fetcher(jwksUrl)
  if (!payload || !Array.isArray(payload.keys)) return []

  if (!options.fetchJwks) {
    jwksCache.set(jwksUrl, { fetchedAt: Date.now(), keys: payload.keys })
  }
  return payload.keys
}

async function verifyEs256Signature(input: {
  jwksUrl: string
  kid?: string | undefined
  signature: Uint8Array<ArrayBuffer>
  signingInput: BufferSource
  fetchJwks?: VerifySupabaseJwtOptions['fetchJwks']
}): Promise<boolean> {
  if (input.signature.length !== 64) return false

  const selectCandidates = (keys: Record<string, unknown>[]) =>
    keys.filter((key) => {
      if (key.kty !== 'EC' || key.crv !== 'P-256') return false
      if (key.alg !== undefined && key.alg !== 'ES256') return false
      if (input.kid !== undefined) return key.kid === input.kid
      return true
    })

  let keys = await loadJwksKeys(input.jwksUrl, { fetchJwks: input.fetchJwks })
  let candidates = selectCandidates(keys)

  if (candidates.length === 0 && input.kid !== undefined && !input.fetchJwks) {
    keys = await loadJwksKeys(input.jwksUrl, { forceRefresh: true })
    candidates = selectCandidates(keys)
  }

  for (const jwk of candidates) {
    try {
      const cryptoKey = await crypto.subtle.importKey(
        'jwk',
        jwk as unknown as JsonWebKey,
        { name: 'ECDSA', namedCurve: 'P-256' },
        false,
        ['verify'],
      )
      const verified = await crypto.subtle.verify(
        { name: 'ECDSA', hash: 'SHA-256' },
        cryptoKey,
        input.signature,
        input.signingInput,
      )
      if (verified) return true
    } catch {
      continue
    }
  }

  return false
}

export type PrincipalLookupInput = {
  userId: string
  email?: string | null | undefined
}

export type PrincipalLookup = (input: PrincipalLookupInput) => Promise<MeResponseDTO | null>

function decodeBase64UrlToBytes(input: string): Uint8Array<ArrayBuffer> | null {
  if (!/^[A-Za-z0-9_-]+$/.test(input)) return null

  const padLength = (4 - (input.length % 4)) % 4
  if (padLength === 3) return null

  const base64 = input.replaceAll('-', '+').replaceAll('_', '/') + '='.repeat(padLength)

  let binary: string
  try {
    binary = atob(base64)
  } catch {
    return null
  }

  const buffer = new ArrayBuffer(binary.length)
  const bytes = new Uint8Array(buffer)
  for (let i = 0; i < binary.length; i += 1) {
    bytes[i] = binary.charCodeAt(i)
  }
  return bytes
}

function decodeBase64UrlJson(input: string): unknown {
  const bytes = decodeBase64UrlToBytes(input)
  if (!bytes) return null

  try {
    return JSON.parse(decoder.decode(bytes)) as unknown
  } catch {
    return null
  }
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

function audienceMatches(claim: unknown, expected: string): boolean {
  if (typeof claim === 'string') return claim === expected
  if (Array.isArray(claim)) return claim.some((audEntry) => audEntry === expected)
  return false
}

export function resolveJwtIssuer(input: {
  supabaseUrl?: string | undefined
  jwtIssuer?: string | undefined
}): string | undefined {
  const explicit = input.jwtIssuer?.trim()
  if (explicit) return explicit.replace(/\/+$/, '')

  const url = input.supabaseUrl?.trim()
  if (!url) return undefined

  return `${url.replace(/\/+$/, '')}/auth/v1`
}

type ParsedJwtInput = {
  kid: string | undefined
  signature: Uint8Array<ArrayBuffer>
  signingInput: BufferSource
  payloadPart: string
}

function parseJwtForVerification(token: string): ParsedJwtInput | null {
  const parts = token.split('.')
  if (parts.length !== 3) return null

  const [headerPart, payloadPart, signaturePart] = parts
  if (!headerPart || !payloadPart || !signaturePart) return null

  const header = decodeBase64UrlJson(headerPart)
  if (!isRecord(header)) return null
  if (header.alg !== 'ES256') return null
  if (header.typ !== undefined && header.typ !== 'JWT') return null

  const signature = decodeBase64UrlToBytes(signaturePart)
  if (!signature) return null

  return {
    kid: typeof header.kid === 'string' ? header.kid : undefined,
    signature,
    signingInput: encoder.encode(`${headerPart}.${payloadPart}`),
    payloadPart,
  }
}

function isValidOptionalNumericClaim(value: unknown): boolean {
  return value === undefined || (typeof value === 'number' && Number.isFinite(value))
}

function hasValidJwtTimestamps(
  payload: Record<string, unknown>,
  nowSeconds: number,
): payload is Record<string, unknown> & { exp: number } {
  if (typeof payload.exp !== 'number' || !Number.isFinite(payload.exp)) return false
  if (payload.exp <= nowSeconds) return false

  if (payload.nbf !== undefined) {
    if (typeof payload.nbf !== 'number' || !Number.isFinite(payload.nbf)) return false
    if (payload.nbf > nowSeconds) return false
  }

  return isValidOptionalNumericClaim(payload.iat)
}

function issuerMatches(claim: unknown, expectedIssuer?: string): boolean {
  const expected = expectedIssuer?.trim()
  if (!expected) return true
  if (typeof claim !== 'string') return false
  return claim.replace(/\/+$/, '') === expected.replace(/\/+$/, '')
}

function parseOptionalEmailClaim(
  claim: unknown,
): { ok: true; value: string | null | undefined } | { ok: false } {
  if (claim === undefined) return { ok: true, value: undefined }
  if (claim === null) return { ok: true, value: null }
  if (typeof claim === 'string') return { ok: true, value: claim }
  return { ok: false }
}

function parseAndValidateJwtClaims(
  payloadPart: string,
  options: VerifySupabaseJwtOptions,
): SupabaseJwtClaims | null {
  const payload = decodeBase64UrlJson(payloadPart)
  if (!isRecord(payload)) return null

  const sub = z.uuid().safeParse(payload.sub)
  if (!sub.success) return null

  const nowSeconds = options.nowSeconds ? options.nowSeconds() : Math.floor(Date.now() / 1000)
  if (!hasValidJwtTimestamps(payload, nowSeconds)) return null

  const expectedAudience = options.audience?.trim() || 'authenticated'
  if (!audienceMatches(payload.aud, expectedAudience)) return null
  if (!issuerMatches(payload.iss, options.issuer)) return null

  const email = parseOptionalEmailClaim(payload.email)
  if (!email.ok) return null

  return {
    sub: sub.data,
    ...(email.value !== undefined ? { email: email.value } : {}),
    ...(typeof payload.aud === 'string' || Array.isArray(payload.aud)
      ? { aud: payload.aud as string | string[] }
      : {}),
    ...(typeof payload.iss === 'string' ? { iss: payload.iss } : {}),
    exp: payload.exp,
    ...(typeof payload.nbf === 'number' ? { nbf: payload.nbf } : {}),
    ...(typeof payload.iat === 'number' ? { iat: payload.iat } : {}),
  }
}

export async function verifySupabaseJwt(
  token: string,
  options: VerifySupabaseJwtOptions,
): Promise<SupabaseJwtClaims | null> {
  const jwksUrl = options.jwksUrl.trim()
  if (!jwksUrl) return null

  const parsed = parseJwtForVerification(token)
  if (!parsed) return null

  const verified = await verifyEs256Signature({
    jwksUrl,
    kid: parsed.kid,
    signature: parsed.signature,
    signingInput: parsed.signingInput,
    fetchJwks: options.fetchJwks,
  })
  if (!verified) return null

  return parseAndValidateJwtClaims(parsed.payloadPart, options)
}

export type PrincipalCacheOptions = {
  cacheScope?: string | undefined
  cacheTtlMs?: number | undefined
  bypassCache?: boolean | undefined
  nowMs?: (() => number) | undefined
}

const principalCache = new Map<string, { expiresAt: number; principal: MeResponseDTO }>()
const defaultPrincipalCacheTtlMs = 30 * 1000
const maxPrincipalCacheEntries = 500

export function clearPrincipalCache(): void {
  principalCache.clear()
}

export function invalidatePrincipalCache(userId: string): void {
  const suffix = `:${userId}`
  for (const key of principalCache.keys()) {
    if (key.endsWith(suffix)) {
      principalCache.delete(key)
    }
  }
}

export function derivePrincipalCacheScope(input: {
  jwksUrl?: string | undefined
  databaseUrl?: string | undefined
}): string {
  const jwksPart = input.jwksUrl?.trim() || 'jwks:default'
  const rawDb = input.databaseUrl?.trim()
  if (!rawDb) return `${jwksPart}|db:default`
  try {
    const parsed = new URL(rawDb)
    return `${jwksPart}|db:${parsed.host}${parsed.pathname}`
  } catch {
    return `${jwksPart}|db:custom`
  }
}

function resolvePrincipalCacheKey(userId: string, options?: PrincipalCacheOptions): string | null {
  const scope = options?.cacheScope?.trim()
  if (!scope) return null
  return `${scope}:${userId}`
}

export function readPrincipalCache(
  userId: string,
  options?: PrincipalCacheOptions,
): MeResponseDTO | null {
  if (options?.bypassCache) return null
  const ttlMs = options?.cacheTtlMs ?? defaultPrincipalCacheTtlMs
  if (ttlMs <= 0) return null
  const key = resolvePrincipalCacheKey(userId, options)
  if (!key) return null

  const entry = principalCache.get(key)
  if (!entry) return null

  const now = options?.nowMs ? options.nowMs() : Date.now()
  if (now >= entry.expiresAt) {
    principalCache.delete(key)
    return null
  }
  return entry.principal
}

function writePrincipalCache(
  userId: string,
  principal: MeResponseDTO,
  options?: PrincipalCacheOptions,
): void {
  const ttlMs = options?.cacheTtlMs ?? defaultPrincipalCacheTtlMs
  if (ttlMs <= 0) return
  const key = resolvePrincipalCacheKey(userId, options)
  if (!key) return

  const now = options?.nowMs ? options.nowMs() : Date.now()
  if (!principalCache.has(key) && principalCache.size >= maxPrincipalCacheEntries) {
    for (const [k, v] of principalCache) {
      if (now >= v.expiresAt) {
        principalCache.delete(k)
      }
    }
    if (principalCache.size >= maxPrincipalCacheEntries) {
      const oldestKey = principalCache.keys().next().value
      if (oldestKey !== undefined) {
        principalCache.delete(oldestKey)
      }
    }
  }
  principalCache.set(key, { expiresAt: now + ttlMs, principal })
}

function deletePrincipalCache(userId: string, options?: PrincipalCacheOptions): void {
  const key = resolvePrincipalCacheKey(userId, options)
  if (key) {
    principalCache.delete(key)
  }
}

export function createDatabasePrincipalLookup(
  db: Database,
  options?: PrincipalCacheOptions,
): PrincipalLookup {
  return async ({ userId, email }) => {
    const cached = readPrincipalCache(userId, options)
    if (cached) return cached

    const [userRow, membershipRowList] = await Promise.all([
      db.query.users.findFirst({
        where: eq(users.id, userId),
        columns: {
          id: true,
          email: true,
          fullName: true,
          avatarPreset: true,
          avatarObjectKey: true,
          activeOrganizationId: true,
        },
      }),
      db.query.memberships.findMany({
        where: eq(memberships.userId, userId),
        columns: {
          organizationId: true,
          role: true,
          createdAt: true,
        },
        with: {
          organization: {
            columns: {
              id: true,
              name: true,
            },
          },
        },
      }),
    ])

    if (!userRow) {
      deletePrincipalCache(userId, options)
      return null
    }

    const resolvedEmail = userRow.email.trim() || email?.trim() || ''
    if (!resolvedEmail) {
      deletePrincipalCache(userId, options)
      return null
    }

    const membershipList = [...membershipRowList]
      .filter(
        (
          membershipRow,
        ): membershipRow is typeof membershipRow & {
          organization: { id: string; name: string }
        } => membershipRow.organization !== null,
      )
      .sort((left, right) => {
        const nameOrder = left.organization.name.localeCompare(right.organization.name)
        if (nameOrder !== 0) return nameOrder
        const leftTime = left.createdAt instanceof Date ? left.createdAt.getTime() : 0
        const rightTime = right.createdAt instanceof Date ? right.createdAt.getTime() : 0
        return leftTime - rightTime
      })
      .map((membershipRow) => ({
        organizationId: membershipRow.organizationId,
        organizationName: membershipRow.organization.name,
        role: RoleDTOSchema.parse(membershipRow.role),
      }))

    const avatarFields = buildAvatarFields({
      avatarPreset: userRow.avatarPreset,
      avatarObjectKey: userRow.avatarObjectKey,
    })

    const parsed = MeResponseDTOSchema.safeParse({
      user: {
        id: userRow.id,
        email: resolvedEmail,
        fullName: userRow.fullName,
        ...avatarFields,
      },
      memberships: membershipList,
      activeOrganizationId: userRow.activeOrganizationId,
    })

    if (!parsed.success) {
      deletePrincipalCache(userId, options)
      return null
    }

    writePrincipalCache(userId, parsed.data, options)
    return parsed.data
  }
}

export function createSupabaseAccessTokenVerifier(options: {
  jwksUrl: string
  fetchJwks?: VerifySupabaseJwtOptions['fetchJwks']
  databaseUrl?: string | undefined
  audience?: string | undefined
  issuer?: string | undefined
  lookupPrincipal?: PrincipalLookup | undefined
  nowSeconds?: (() => number) | undefined
  cacheScope?: string | undefined
  cacheTtlMs?: number | undefined
  bypassCache?: boolean | undefined
}): (token: string) => Promise<MeResponseDTO | null> {
  return async (token: string) => {
    const claims = await verifySupabaseJwt(token, {
      jwksUrl: options.jwksUrl,
      fetchJwks: options.fetchJwks,
      audience: options.audience,
      issuer: options.issuer,
      nowSeconds: options.nowSeconds,
    })
    if (!claims) return null

    if (options.lookupPrincipal) {
      return options.lookupPrincipal({ userId: claims.sub, email: claims.email })
    }

    const databaseUrl = options.databaseUrl?.trim()
    if (!databaseUrl) return null

    const cacheOptions: PrincipalCacheOptions = {
      cacheScope:
        options.cacheScope ?? derivePrincipalCacheScope({ jwksUrl: options.jwksUrl, databaseUrl }),
      cacheTtlMs: options.cacheTtlMs,
      bypassCache: options.bypassCache,
      nowMs: options.nowSeconds ? () => options.nowSeconds!() * 1000 : undefined,
    }

    const cached = readPrincipalCache(claims.sub, cacheOptions)
    if (cached) return cached

    const database = createDatabase(databaseUrl)
    try {
      const lookup = createDatabasePrincipalLookup(database.db, cacheOptions)
      return await lookup({ userId: claims.sub, email: claims.email })
    } finally {
      await database.client.end({ timeout: 1 })
    }
  }
}
