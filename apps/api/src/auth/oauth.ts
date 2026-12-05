export type OAuthProvider = 'google'

export type BuildOAuthAuthorizeUrlInput = {
  supabaseUrl: string
  provider: OAuthProvider
  redirectTo: string
  codeChallenge: string
  codeChallengeMethod?: 's256'
  state: string
  scopes?: string
}

/**
 * Build Supabase Auth `/auth/v1/authorize` URL for a browser redirect (PKCE).
 * Publishable key is NOT included — authorize is a top-level navigation, not a secret-bearing call.
 * @see https://supabase.com/docs/guides/auth/social-sign-in/auth-google
 * @see https://supabase.com/docs/guides/auth/sessions/pkce-flow
 */
export function buildOAuthAuthorizeUrl(input: BuildOAuthAuthorizeUrlInput): string {
  const base = input.supabaseUrl.replace(/\/+$/, '')
  const params = new URLSearchParams({
    provider: input.provider,
    redirect_to: input.redirectTo,
    code_challenge: input.codeChallenge,
    code_challenge_method: input.codeChallengeMethod ?? 's256',
    state: input.state,
  })
  if (input.scopes?.trim()) {
    params.set('scopes', input.scopes.trim())
  }
  return `${base}/auth/v1/authorize?${params.toString()}`
}
