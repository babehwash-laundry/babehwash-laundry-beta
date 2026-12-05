export type AuthLocale = 'id' | 'en'

export const DEFAULT_AUTH_LOCALE: AuthLocale = 'id'

/** Resolves `APP_LOCALE` (including regional tags like `id-ID`) to `'id' | 'en'`. */
export function resolveAuthLocale(value?: string | null): AuthLocale {
  const base = value?.trim().toLowerCase().split(/[-_]/)[0]
  return base === 'en' ? 'en' : DEFAULT_AUTH_LOCALE
}

const id = {
  auth: {
    rateLimited: 'Terlalu banyak percobaan. Coba lagi nanti.',
    config: 'Konfigurasi autentikasi belum lengkap.',
    credentials: 'Email atau kata sandi salah.',
    pkceMissing: 'Sesi masuk tidak valid atau kedaluwarsa. Silakan ulangi.',
    oauthFailed: 'Masuk dengan penyedia eksternal gagal.',
    otpExpired: 'Kode verifikasi kedaluwarsa atau tidak valid.',
    validation: 'Data yang dikirim tidak valid.',
  },
  api: {
    unauthorized: 'Autentikasi diperlukan.',
    forbidden: 'Anda tidak memiliki akses untuk tindakan ini.',
  },
}

export type AuthMessages = typeof id

const en: AuthMessages = {
  auth: {
    rateLimited: 'Too many attempts. Please try again shortly.',
    config: 'Authentication is not fully configured.',
    credentials: 'Invalid email or password.',
    pkceMissing: 'Sign-in session is invalid or expired. Please retry.',
    oauthFailed: 'Sign-in with the external provider failed.',
    otpExpired: 'Verification code is expired or invalid.',
    validation: 'The submitted data is invalid.',
  },
  api: {
    unauthorized: 'Authentication is required.',
    forbidden: 'You do not have access to perform this action.',
  },
}

const catalog: Record<AuthLocale, AuthMessages> = { id, en }

export function getAuthMessages(locale?: AuthLocale | string | null): AuthMessages {
  return catalog[resolveAuthLocale(locale)]
}
