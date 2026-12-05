import type { AuthServerEnv } from './env'

export type AuthTokenSuccess = {
  access_token: string
  refresh_token: string
  expires_in?: number
  expires_at?: number
  token_type?: string
  user?: {
    id?: string
    email?: string
  }
}

export type AuthRestError = {
  status: number
  message: string
  code?: string
}

export type AuthRestResult<T> = { ok: true; data: T } | { ok: false; error: AuthRestError }

type AuthRestClientOptions = {
  fetchImpl?: typeof fetch
}

function authHeaders(publishableKey: string, accessToken?: string): Headers {
  const headers = new Headers({
    apikey: publishableKey,
    'Content-Type': 'application/json',
  })
  if (accessToken) {
    headers.set('Authorization', `Bearer ${accessToken}`)
  }
  return headers
}

async function readAuthError(response: Response): Promise<AuthRestError> {
  let message = response.statusText || 'Auth request failed'
  let code: string | undefined
  try {
    const body = (await response.json()) as Record<string, unknown>
    if (typeof body.msg === 'string' && body.msg) message = body.msg
    else if (typeof body.message === 'string' && body.message) message = body.message
    else if (typeof body.error_description === 'string' && body.error_description) {
      message = body.error_description
    } else if (typeof body.error === 'string' && body.error) {
      message = body.error
    }
    if (typeof body.error_code === 'string') code = body.error_code
    else if (typeof body.code === 'string') code = body.code
  } catch {
    // Keep status text
  }
  return { status: response.status, message, code }
}

function isTokenSuccess(data: unknown): data is AuthTokenSuccess {
  if (!data || typeof data !== 'object') return false
  const record = data as Record<string, unknown>
  return (
    typeof record.access_token === 'string' &&
    record.access_token.length > 0 &&
    typeof record.refresh_token === 'string' &&
    record.refresh_token.length > 0
  )
}

export function createAuthRestClient(env: AuthServerEnv, options: AuthRestClientOptions = {}) {
  const fetchImpl = options.fetchImpl ?? fetch
  const base = `${env.supabaseUrl}/auth/v1`

  async function postJson<T>(
    pathWithQuery: string,
    body: unknown,
    accessToken?: string,
  ): Promise<AuthRestResult<T>> {
    try {
      const response = await fetchImpl(`${base}${pathWithQuery}`, {
        method: 'POST',
        headers: authHeaders(env.publishableKey, accessToken),
        body: JSON.stringify(body ?? {}),
      })
      if (!response.ok) {
        return { ok: false, error: await readAuthError(response) }
      }
      if (response.status === 204) {
        return { ok: true, data: undefined as T }
      }
      const data = (await response.json()) as T
      return { ok: true, data }
    } catch {
      return {
        ok: false,
        error: { status: 0, message: 'Failed to reach authentication service', code: 'network' },
      }
    }
  }

  async function putJson<T>(
    pathWithQuery: string,
    body: unknown,
    accessToken: string,
  ): Promise<AuthRestResult<T>> {
    try {
      const response = await fetchImpl(`${base}${pathWithQuery}`, {
        method: 'PUT',
        headers: authHeaders(env.publishableKey, accessToken),
        body: JSON.stringify(body ?? {}),
      })
      if (!response.ok) {
        return { ok: false, error: await readAuthError(response) }
      }
      const data = (await response.json()) as T
      return { ok: true, data }
    } catch {
      return {
        ok: false,
        error: { status: 0, message: 'Failed to reach authentication service', code: 'network' },
      }
    }
  }

  return {
    async passwordGrant(
      email: string,
      password: string,
    ): Promise<AuthRestResult<AuthTokenSuccess>> {
      const result = await postJson<AuthTokenSuccess>('/token?grant_type=password', {
        email,
        password,
      })
      if (!result.ok) return result
      if (!isTokenSuccess(result.data)) {
        return {
          ok: false,
          error: { status: 500, message: 'Invalid token response', code: 'invalid_token_response' },
        }
      }
      return result
    },

    async refreshGrant(refreshToken: string): Promise<AuthRestResult<AuthTokenSuccess>> {
      const result = await postJson<AuthTokenSuccess>('/token?grant_type=refresh_token', {
        refresh_token: refreshToken,
      })
      if (!result.ok) return result
      if (!isTokenSuccess(result.data)) {
        return {
          ok: false,
          error: { status: 500, message: 'Invalid token response', code: 'invalid_token_response' },
        }
      }
      return result
    },

    async exchangePkce(
      authCode: string,
      codeVerifier: string,
    ): Promise<AuthRestResult<AuthTokenSuccess>> {
      const result = await postJson<AuthTokenSuccess>('/token?grant_type=pkce', {
        auth_code: authCode,
        code_verifier: codeVerifier,
      })
      if (!result.ok) return result
      if (!isTokenSuccess(result.data)) {
        return {
          ok: false,
          error: { status: 500, message: 'Invalid token response', code: 'invalid_token_response' },
        }
      }
      return result
    },

    async signup(input: {
      email: string
      password: string
      emailRedirectTo?: string
      codeChallenge?: string
      codeChallengeMethod?: 's256'
    }): Promise<
      AuthRestResult<
        AuthTokenSuccess | { id?: string; email?: string; confirmation_sent_at?: string }
      >
    > {
      const params = new URLSearchParams()
      if (input.emailRedirectTo) params.set('redirect_to', input.emailRedirectTo)
      const query = params.size > 0 ? `?${params.toString()}` : ''
      const body: Record<string, unknown> = {
        email: input.email,
        password: input.password,
      }
      if (input.codeChallenge) {
        body.code_challenge = input.codeChallenge
        body.code_challenge_method = input.codeChallengeMethod ?? 's256'
      }
      return postJson(`/signup${query}`, body)
    },

    async recover(input: {
      email: string
      redirectTo?: string
      codeChallenge?: string
      codeChallengeMethod?: 's256'
    }): Promise<AuthRestResult<Record<string, never>>> {
      const params = new URLSearchParams()
      if (input.redirectTo) params.set('redirect_to', input.redirectTo)
      const query = params.size > 0 ? `?${params.toString()}` : ''
      const body: Record<string, unknown> = { email: input.email }
      if (input.codeChallenge) {
        body.code_challenge = input.codeChallenge
        body.code_challenge_method = input.codeChallengeMethod ?? 's256'
      }
      return postJson(`/recover${query}`, body)
    },

    async logout(accessToken: string, scope: 'global' | 'local' | 'others' = 'global') {
      return postJson<undefined>(`/logout?scope=${scope}`, {}, accessToken)
    },

    async updateUser(
      accessToken: string,
      patch: { email?: string; password?: string },
    ): Promise<AuthRestResult<{ id?: string; email?: string; new_email?: string }>> {
      return putJson('/user', patch, accessToken)
    },
  }
}

export type AuthRestClient = ReturnType<typeof createAuthRestClient>
