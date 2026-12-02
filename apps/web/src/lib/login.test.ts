import { describe, expect, it } from 'vitest'
import {
  classifyLoginError,
  classifyThrown,
  loginCopy,
  loginFailureMessage,
  loginFieldErrors,
  loginSchema,
  LoginError,
  authFieldErrors,
  authFlowCopy,
  forgotPasswordSchema,
  resetPasswordSchema,
  signupSchema,
} from './login'

describe('loginSchema', () => {
  it('requires a valid email and password of at least 8 characters', () => {
    expect(
      loginSchema.safeParse({ email: 'sari@example.com', password: 'password12' }).success,
    ).toBe(true)

    const invalid = loginSchema.safeParse({ email: 'not-an-email', password: 'short' })
    expect(invalid.success).toBe(false)
    if (!invalid.success) {
      expect(loginFieldErrors(invalid.error)).toEqual({
        email: 'Masukkan email yang valid',
        password: 'Kata sandi minimal 8 karakter',
      })
    }
  })
})

describe('login messages and classification', () => {
  it('uses expected copy for credentials, network, and expiration', () => {
    expect(loginFailureMessage('credentials')).toBe(loginCopy.credentials)
    expect(loginCopy.credentials).toBe('Email atau kata sandi tidak cocok.')
    expect(loginCopy.network).toBe('Tidak bisa menghubungi server. Coba lagi.')
    expect(loginCopy.expired).toBe('Sesi Anda sudah berakhir. Masuk kembali.')
  })

  it('recognizes Supabase errors for credentials and network', () => {
    expect(classifyLoginError({ message: 'Invalid login credentials', status: 400 })).toBe(
      'credentials',
    )
    expect(classifyLoginError({ message: 'Failed to fetch', status: 0 })).toBe('network')
    expect(classifyLoginError({ message: 'Email not confirmed', status: 400 })).toBe('unknown')
    expect(classifyThrown(new TypeError('Failed to fetch'))).toBe('network')
    expect(classifyThrown(new LoginError('config'))).toBe('config')
  })
})

describe('auth flow schemas', () => {
  it('validates signup with matching passwords', () => {
    expect(
      signupSchema.safeParse({
        email: 'sari@example.com',
        password: 'password12',
        confirmPassword: 'password12',
      }).success,
    ).toBe(true)

    const invalid = signupSchema.safeParse({
      email: 'bad',
      password: 'short',
      confirmPassword: 'other',
    })
    expect(invalid.success).toBe(false)
    if (!invalid.success) {
      const errors = authFieldErrors(invalid.error)
      expect(errors.email).toBe('Masukkan email yang valid')
      expect(errors.password).toBe('Kata sandi minimal 8 karakter')
    }

    const mismatch = signupSchema.safeParse({
      email: 'sari@example.com',
      password: 'password12',
      confirmPassword: 'password13',
    })
    expect(mismatch.success).toBe(false)
    if (!mismatch.success) {
      expect(authFieldErrors(mismatch.error)).toEqual({
        confirmPassword: 'Konfirmasi kata sandi tidak cocok',
      })
    }
  })

  it('validates forgot password email', () => {
    expect(forgotPasswordSchema.safeParse({ email: ' sari@example.com ' }).success).toBe(true)
    const invalid = forgotPasswordSchema.safeParse({ email: 'nope' })
    expect(invalid.success).toBe(false)
    if (!invalid.success) {
      expect(authFieldErrors(invalid.error)).toEqual({ email: 'Masukkan email yang valid' })
    }
  })

  it('validates reset password', () => {
    expect(
      resetPasswordSchema.safeParse({ password: 'password12', confirmPassword: 'password12' })
        .success,
    ).toBe(true)
    const invalid = resetPasswordSchema.safeParse({ password: 'password12', confirmPassword: 'x' })
    expect(invalid.success).toBe(false)
    if (!invalid.success) {
      expect(authFieldErrors(invalid.error)).toEqual({
        confirmPassword: 'Konfirmasi kata sandi tidak cocok',
      })
    }
  })

  it('forgot password copy does not reveal account existence', () => {
    expect(authFlowCopy.forgotSent).toContain('Jika email tersebut terdaftar')
  })
})
