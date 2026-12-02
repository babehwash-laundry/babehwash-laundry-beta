import { MeResponseDTOSchema } from '@babehwash-laundry-beta/shared/auth'
import { beforeAll, beforeEach, describe, expect, it } from 'vitest'
import {
  clearPrincipalCache,
  createDatabasePrincipalLookup,
  createSupabaseAccessTokenVerifier,
  derivePrincipalCacheScope,
  invalidatePrincipalCache,
  resolveJwksUrl,
  resolveJwtIssuer,
  verifySupabaseJwt,
} from './jwt'

const encoder = new TextEncoder()

function toBase64Url(input: string | Uint8Array): string {
  const bytes = typeof input === 'string' ? encoder.encode(input) : input
  let binary = ''
  for (const byte of bytes) {
    binary += String.fromCharCode(byte)
  }
  return btoa(binary).replaceAll('+', '-').replaceAll('/', '_').replaceAll('=', '')
}

const jwksUrl = 'http://127.0.0.1:54321/auth/v1/.well-known/jwks.json'
const kid = 'test-es256-key-1'
const userId = '10000000-0000-4000-8000-000000000002'
const organizationId = '10000000-0000-4000-8000-000000000001'
const now = 1_760_000_000

let keyPair: CryptoKeyPair
let otherKeyPair: CryptoKeyPair
let jwks: { keys: Record<string, unknown>[] }

beforeAll(async () => {
  keyPair = (await crypto.subtle.generateKey({ name: 'ECDSA', namedCurve: 'P-256' }, true, [
    'sign',
    'verify',
  ])) as CryptoKeyPair
  otherKeyPair = (await crypto.subtle.generateKey({ name: 'ECDSA', namedCurve: 'P-256' }, true, [
    'sign',
    'verify',
  ])) as CryptoKeyPair
  const publicJwk = (await crypto.subtle.exportKey('jwk', keyPair.publicKey)) as unknown as Record<
    string,
    unknown
  >
  jwks = {
    keys: [{ ...publicJwk, alg: 'ES256', kid, use: 'sig' }],
  }
})

async function signEs256Jwt(
  payload: Record<string, unknown>,
  privateKey: CryptoKey = keyPair.privateKey,
  header: Record<string, unknown> = { alg: 'ES256', kid, typ: 'JWT' },
): Promise<string> {
  const encodedHeader = toBase64Url(JSON.stringify(header))
  const encodedPayload = toBase64Url(JSON.stringify(payload))
  const signingInput = `${encodedHeader}.${encodedPayload}`
  const signature = await crypto.subtle.sign(
    { name: 'ECDSA', hash: 'SHA-256' },
    privateKey,
    encoder.encode(signingInput),
  )
  return `${signingInput}.${toBase64Url(new Uint8Array(signature))}`
}

const fetchJwks = async () => jwks

describe('resolveJwtIssuer and resolveJwksUrl', () => {
  it('derives issuer and JWKS URL from SUPABASE_URL and prioritizes SUPABASE_JWT_ISSUER', () => {
    expect(resolveJwtIssuer({ supabaseUrl: 'http://127.0.0.1:54321/' })).toBe(
      'http://127.0.0.1:54321/auth/v1',
    )
    expect(
      resolveJwtIssuer({
        supabaseUrl: 'http://127.0.0.1:54321',
        jwtIssuer: 'https://auth.example.com/auth/v1/',
      }),
    ).toBe('https://auth.example.com/auth/v1')
    expect(resolveJwtIssuer({})).toBeUndefined()

    expect(resolveJwksUrl('http://127.0.0.1:54321/')).toBe(
      'http://127.0.0.1:54321/auth/v1/.well-known/jwks.json',
    )
    expect(resolveJwksUrl(undefined)).toBeUndefined()
  })
})

describe('verifySupabaseJwt (ES256 JWKS)', () => {
  it('accepts a valid ES256 JWT with full claims', async () => {
    const token = await signEs256Jwt({
      sub: userId,
      email: 'owner@example.com',
      aud: 'authenticated',
      iss: 'http://127.0.0.1:54321/auth/v1',
      iat: now - 10,
      nbf: now - 5,
      exp: now + 3600,
    })

    const claims = await verifySupabaseJwt(token, {
      jwksUrl,
      fetchJwks,
      audience: 'authenticated',
      issuer: 'http://127.0.0.1:54321/auth/v1',
      nowSeconds: () => now,
    })

    expect(claims).toMatchObject({
      sub: userId,
      email: 'owner@example.com',
      aud: 'authenticated',
      iss: 'http://127.0.0.1:54321/auth/v1',
      exp: now + 3600,
    })
  })

  it('accepts an aud array containing authenticated', async () => {
    const token = await signEs256Jwt({
      sub: userId,
      email: 'owner@example.com',
      aud: ['authenticated', 'custom'],
      exp: now + 60,
    })

    const claims = await verifySupabaseJwt(token, {
      jwksUrl,
      fetchJwks,
      nowSeconds: () => now,
    })
    expect(claims?.sub).toBe(userId)
  })

  it('rejects tokens with alg:none, alg:HS256, or alg:RS256', async () => {
    const header = toBase64Url(JSON.stringify({ alg: 'none', typ: 'JWT' }))
    const payload = toBase64Url(
      JSON.stringify({
        sub: userId,
        email: 'owner@example.com',
        aud: 'authenticated',
        exp: now + 3600,
      }),
    )

    await expect(
      verifySupabaseJwt(`${header}.${payload}.`, { jwksUrl, fetchJwks, nowSeconds: () => now }),
    ).resolves.toBeNull()

    for (const alg of ['none', 'HS256', 'RS256']) {
      const badAlgToken = await signEs256Jwt(
        {
          sub: userId,
          email: 'owner@example.com',
          aud: 'authenticated',
          exp: now + 3600,
        },
        keyPair.privateKey,
        { alg, kid, typ: 'JWT' },
      )
      await expect(
        verifySupabaseJwt(badAlgToken, { jwksUrl, fetchJwks, nowSeconds: () => now }),
      ).resolves.toBeNull()
    }
  })

  it('rejects mismatched signature, mismatched kid, and empty jwksUrl', async () => {
    const wrongKeyToken = await signEs256Jwt(
      {
        sub: userId,
        email: 'owner@example.com',
        aud: 'authenticated',
        exp: now + 3600,
      },
      otherKeyPair.privateKey,
    )

    await expect(
      verifySupabaseJwt(wrongKeyToken, { jwksUrl, fetchJwks, nowSeconds: () => now }),
    ).resolves.toBeNull()

    const validToken = await signEs256Jwt({
      sub: userId,
      email: 'owner@example.com',
      aud: 'authenticated',
      exp: now + 3600,
    })

    await expect(
      verifySupabaseJwt(validToken, {
        jwksUrl,
        fetchJwks: async () => ({ keys: [{ ...jwks.keys[0], kid: 'other-kid' }] }),
        nowSeconds: () => now,
      }),
    ).resolves.toBeNull()

    await expect(
      verifySupabaseJwt(validToken, { jwksUrl: '   ', fetchJwks, nowSeconds: () => now }),
    ).resolves.toBeNull()
  })

  it('rejects malformed JWT formats or invalid base64url', async () => {
    const valid = await signEs256Jwt({
      sub: userId,
      aud: 'authenticated',
      exp: now + 3600,
    })
    const [h, p, s] = valid.split('.')

    for (const malformed of [
      '',
      'not-a-jwt',
      `${h}.${p}`,
      `${h}.${p}.${s}.extra`,
      `!!!.${p}.${s}`,
      `${h}.${p}.short`,
    ]) {
      await expect(
        verifySupabaseJwt(malformed, { jwksUrl, fetchJwks, nowSeconds: () => now }),
      ).resolves.toBeNull()
    }
  })

  it('rejects expired tokens (exp <= now) and tokens without exp claim', async () => {
    const expiredAtBoundary = await signEs256Jwt({
      sub: userId,
      aud: 'authenticated',
      exp: now,
    })
    const expiredPast = await signEs256Jwt({
      sub: userId,
      aud: 'authenticated',
      exp: now - 1,
    })
    const missingExp = await signEs256Jwt({
      sub: userId,
      aud: 'authenticated',
    })

    await expect(
      verifySupabaseJwt(expiredAtBoundary, { jwksUrl, fetchJwks, nowSeconds: () => now }),
    ).resolves.toBeNull()
    await expect(
      verifySupabaseJwt(expiredPast, { jwksUrl, fetchJwks, nowSeconds: () => now }),
    ).resolves.toBeNull()
    await expect(
      verifySupabaseJwt(missingExp, { jwksUrl, fetchJwks, nowSeconds: () => now }),
    ).resolves.toBeNull()
  })

  it('rejects tokens with nbf in the future', async () => {
    const futureNbf = await signEs256Jwt({
      sub: userId,
      aud: 'authenticated',
      nbf: now + 10,
      exp: now + 3600,
    })

    await expect(
      verifySupabaseJwt(futureNbf, { jwksUrl, fetchJwks, nowSeconds: () => now }),
    ).resolves.toBeNull()
  })

  it('rejects wrong aud and mismatched iss when configured', async () => {
    const wrongAud = await signEs256Jwt({
      sub: userId,
      aud: 'anon',
      iss: 'http://127.0.0.1:54321/auth/v1',
      exp: now + 3600,
    })
    const wrongIss = await signEs256Jwt({
      sub: userId,
      aud: 'authenticated',
      iss: 'https://other.supabase.co/auth/v1',
      exp: now + 3600,
    })
    const customAudToken = await signEs256Jwt({
      sub: userId,
      aud: 'app-internal',
      exp: now + 3600,
    })

    await expect(
      verifySupabaseJwt(wrongAud, { jwksUrl, fetchJwks, nowSeconds: () => now }),
    ).resolves.toBeNull()
    await expect(
      verifySupabaseJwt(wrongIss, {
        jwksUrl,
        fetchJwks,
        issuer: 'http://127.0.0.1:54321/auth/v1',
        nowSeconds: () => now,
      }),
    ).resolves.toBeNull()
    await expect(
      verifySupabaseJwt(customAudToken, {
        jwksUrl,
        fetchJwks,
        audience: 'app-internal',
        nowSeconds: () => now,
      }),
    ).resolves.toMatchObject({ sub: userId, aud: 'app-internal' })
  })

  it('rejects sub that is not a valid UUID', async () => {
    const badSub = await signEs256Jwt({
      sub: 'not-a-uuid',
      aud: 'authenticated',
      exp: now + 3600,
    })

    await expect(
      verifySupabaseJwt(badSub, { jwksUrl, fetchJwks, nowSeconds: () => now }),
    ).resolves.toBeNull()
  })
})

describe('createSupabaseAccessTokenVerifier', () => {
  it('loads profile and memberships from lookupPrincipal when JWT is valid', async () => {
    const token = await signEs256Jwt({
      sub: userId,
      email: 'owner@example.com',
      aud: 'authenticated',
      iss: 'http://127.0.0.1:54321/auth/v1',
      exp: now + 3600,
    })

    const principal = MeResponseDTOSchema.parse({
      user: {
        id: userId,
        email: 'owner@example.com',
        fullName: 'Owner Demo',
      },
      memberships: [
        {
          organizationId,
          organizationName: 'Starter Demo',
          role: 'owner',
        },
      ],
      activeOrganizationId: organizationId,
    })

    const verify = createSupabaseAccessTokenVerifier({
      jwksUrl,
      fetchJwks,
      issuer: 'http://127.0.0.1:54321/auth/v1',
      nowSeconds: () => now,
      lookupPrincipal: async ({ userId: id }) => (id === userId ? principal : null),
    })

    await expect(verify(token)).resolves.toEqual(principal)
  })

  it('returns null when user is not found or token is invalid', async () => {
    const token = await signEs256Jwt({
      sub: userId,
      aud: 'authenticated',
      exp: now + 3600,
    })

    const verify = createSupabaseAccessTokenVerifier({
      jwksUrl,
      fetchJwks,
      nowSeconds: () => now,
      lookupPrincipal: async () => null,
    })

    await expect(verify(token)).resolves.toBeNull()
    await expect(verify('invalid.token.here')).resolves.toBeNull()
  })
})

describe('createDatabasePrincipalLookup', () => {
  beforeEach(() => {
    clearPrincipalCache()
  })

  function makePrincipalMockDb(options?: {
    fullName?: string
    avatarPreset?: string
    avatarObjectKey?: string | null
    onQuery?: () => void
  }) {
    return {
      query: {
        users: {
          findFirst: async () => {
            options?.onQuery?.()
            return {
              id: userId,
              email: 'owner@example.com',
              fullName: options?.fullName ?? 'Owner Demo',
              ...(options?.avatarPreset !== undefined
                ? { avatarPreset: options.avatarPreset }
                : {}),
              ...(options?.avatarObjectKey !== undefined
                ? { avatarObjectKey: options.avatarObjectKey }
                : {}),
              activeOrganizationId: organizationId,
            }
          },
        },
        memberships: {
          findMany: async () => {
            options?.onQuery?.()
            return [
              {
                organizationId,
                role: 'owner',
                createdAt: new Date(0),
                organization: {
                  id: organizationId,
                  name: 'Starter Demo',
                },
              },
            ]
          },
        },
      },
    } as unknown as Parameters<typeof createDatabasePrincipalLookup>[0]
  }

  it('loads user profile with organization membership list', async () => {
    const mockDb = makePrincipalMockDb()

    const lookup = createDatabasePrincipalLookup(mockDb)
    await expect(lookup({ userId })).resolves.toEqual({
      user: {
        id: userId,
        email: 'owner@example.com',
        fullName: 'Owner Demo',
        avatarPreset: 'preset-01',
        hasCustomAvatar: false,
        avatarUrl: '/avatars/preset-01.webp',
      },
      memberships: [
        {
          organizationId,
          organizationName: 'Starter Demo',
          role: 'owner',
        },
      ],
      activeOrganizationId: organizationId,
    })
  })

  it('populates custom avatarUrl when avatarObjectKey is set and preset path otherwise', async () => {
    const presetDb = makePrincipalMockDb({ avatarPreset: 'preset-08', avatarObjectKey: null })
    const presetLookup = createDatabasePrincipalLookup(presetDb)
    const presetPrincipal = await presetLookup({ userId })
    expect(presetPrincipal?.user).toMatchObject({
      avatarPreset: 'preset-08',
      hasCustomAvatar: false,
      avatarUrl: '/avatars/preset-08.webp',
    })

    const customDb = makePrincipalMockDb({
      avatarPreset: 'preset-08',
      avatarObjectKey: 'avatars/user-1/img 1.webp',
    })
    const customLookup = createDatabasePrincipalLookup(customDb)
    const customPrincipal = await customLookup({ userId })
    expect(customPrincipal?.user).toMatchObject({
      avatarPreset: 'preset-08',
      hasCustomAvatar: true,
      avatarUrl: '/me/avatar?v=avatars%2Fuser-1%2Fimg%201.webp',
    })
  })

  it('caches principal by cacheScope:userId, expires after TTL, and supports bypassCache', async () => {
    let selectCalls = 0
    let currentTimeMs = 1_000_000
    const cacheScope = derivePrincipalCacheScope({
      jwksUrl,
      databaseUrl: 'postgresql://postgres.user:super-secret-pass@db.example.com:5432/postgres',
    })
    expect(cacheScope).not.toContain('super-secret-pass')
    expect(cacheScope).not.toContain('postgres.user')
    expect(cacheScope).toContain('db.example.com:5432/postgres')

    const mockDb = makePrincipalMockDb({
      onQuery: () => {
        selectCalls += 1
      },
    })

    const lookup = createDatabasePrincipalLookup(mockDb, {
      cacheScope,
      cacheTtlMs: 30_000,
      nowMs: () => currentTimeMs,
    })

    // First call misses cache -> 2 select queries (users + memberships)
    const first = await lookup({ userId })
    expect(first?.user.fullName).toBe('Owner Demo')
    expect(selectCalls).toBe(2)

    // Second call within 30s TTL hits cache -> 0 new select queries
    currentTimeMs += 15_000
    const second = await lookup({ userId })
    expect(second).toEqual(first)
    expect(selectCalls).toBe(2)

    // After 30s TTL expires -> queries DB again
    currentTimeMs += 16_000
    const third = await lookup({ userId })
    expect(third).toEqual(first)
    expect(selectCalls).toBe(4)

    // Explicit bypassCache (like GET /me) always hits DB and refreshes cache
    const updatedDb = makePrincipalMockDb({
      fullName: 'Owner Updated',
      onQuery: () => {
        selectCalls += 1
      },
    })
    const bypassLookup = createDatabasePrincipalLookup(updatedDb, {
      cacheScope,
      cacheTtlMs: 30_000,
      bypassCache: true,
      nowMs: () => currentTimeMs,
    })
    const refreshed = await bypassLookup({ userId })
    expect(refreshed?.user.fullName).toBe('Owner Updated')
    expect(selectCalls).toBe(6)

    // Subsequent normal lookup reads the refreshed cache entry without hitting DB
    const afterRefresh = await lookup({ userId })
    expect(afterRefresh?.user.fullName).toBe('Owner Updated')
    expect(selectCalls).toBe(6)
  })

  it('isolates cache across different userId and cacheScope values', async () => {
    let selectCalls = 0
    const otherUserId = '10000000-0000-4000-8000-000000000099'
    const mockDb = makePrincipalMockDb({
      onQuery: () => {
        selectCalls += 1
      },
    })

    const scopeA = createDatabasePrincipalLookup(mockDb, { cacheScope: 'scope-a' })
    const scopeB = createDatabasePrincipalLookup(mockDb, { cacheScope: 'scope-b' })

    await scopeA({ userId })
    expect(selectCalls).toBe(2)

    // Different user in same scope -> cache miss
    await scopeA({ userId: otherUserId })
    expect(selectCalls).toBe(4)

    // Same user in different scope -> cache miss
    await scopeB({ userId })
    expect(selectCalls).toBe(6)

    // Repeated call in scopeB for same user -> cache hit
    await scopeB({ userId })
    expect(selectCalls).toBe(6)

    // invalidatePrincipalCache removes all scopes for userId, leaving otherUserId cached
    invalidatePrincipalCache(userId)
    await scopeA({ userId: otherUserId })
    expect(selectCalls).toBe(6)

    await scopeA({ userId })
    expect(selectCalls).toBe(8)
    await scopeB({ userId })
    expect(selectCalls).toBe(10)
  })
})
