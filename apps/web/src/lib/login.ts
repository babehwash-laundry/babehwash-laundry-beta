import { z } from 'zod/v4-mini'

export const loginSchema = z.object({
  email: z.string().check(z.trim(), z.email('Masukkan email yang valid')),
  password: z.string().check(z.minLength(8, 'Kata sandi minimal 8 karakter')),
})

export type LoginCredentialsDTO = z.infer<typeof loginSchema>

export const loginCopy = {
  credentials: 'Email atau kata sandi tidak cocok.',
  network: 'Tidak bisa menghubungi server. Coba lagi.',
  expired: 'Sesi Anda sudah berakhir. Masuk kembali.',
  config: 'Layanan masuk belum terkonfigurasi. Hubungi administrator.',
  unknown: 'Tidak bisa masuk. Coba lagi.',
  profile: 'Tidak bisa memuat profil. Coba lagi.',
  profileUnavailable: 'Profil pengguna belum tersedia saat ini. Coba lagi nanti.',
  forbidden: 'Anda tidak punya akses untuk sumber daya ini.',
} as const

export const LOGIN_FAILURE_KIND_LIST = ['credentials', 'network', 'config', 'unknown'] as const

export const LoginFailureKindDTOSchema = z.union([
  z.literal('credentials'),
  z.literal('network'),
  z.literal('config'),
  z.literal('unknown'),
])

export type LoginFailureKind = z.infer<typeof LoginFailureKindDTOSchema>

export function loginFailureMessage(kind: LoginFailureKind) {
  if (kind === 'credentials') return loginCopy.credentials
  if (kind === 'network') return loginCopy.network
  if (kind === 'config') return loginCopy.config
  return loginCopy.unknown
}

export class LoginError extends Error {
  readonly kind: LoginFailureKind

  constructor(kind: LoginFailureKind) {
    super(loginFailureMessage(kind))
    this.name = 'LoginError'
    this.kind = kind
  }
}

export function classifyLoginError(
  error: { message?: string; status?: number } | null | undefined,
) {
  if (!error) return 'unknown' satisfies LoginFailureKind
  const message = (error.message ?? '').toLowerCase()
  if (
    message.includes('failed to fetch') ||
    message.includes('network') ||
    message.includes('fetch failed') ||
    error.status === 0
  ) {
    return 'network' satisfies LoginFailureKind
  }
  if (
    message.includes('invalid login') ||
    message.includes('invalid credentials') ||
    message.includes('email or password')
  ) {
    return 'credentials' satisfies LoginFailureKind
  }
  return 'unknown' satisfies LoginFailureKind
}

export function classifyThrown(error: unknown): LoginFailureKind {
  if (error instanceof LoginError) return error.kind
  if (error instanceof Error) {
    const message = error.message.toLowerCase()
    if (
      message.includes('failed to fetch') ||
      message.includes('network') ||
      message.includes('fetch failed')
    ) {
      return 'network'
    }
  }
  return 'unknown'
}

export function loginFieldErrors(error: z.core.$ZodError) {
  const fields: { email?: string; password?: string } = {}
  for (const issue of error.issues) {
    const key = issue.path[0]
    if ((key === 'email' || key === 'password') && !fields[key]) {
      fields[key] = issue.message
    }
  }
  return fields
}

const emailField = z.string().check(z.trim(), z.email('Masukkan email yang valid'))
const newPasswordField = z.string().check(z.minLength(8, 'Kata sandi minimal 8 karakter'))

export const signupSchema = z
  .object({
    email: emailField,
    password: newPasswordField,
    confirmPassword: z.string(),
  })
  .check(
    z.refine((value) => value.password === value.confirmPassword, {
      message: 'Konfirmasi kata sandi tidak cocok',
      path: ['confirmPassword'],
    }),
  )

export const forgotPasswordSchema = z.object({ email: emailField })

export const resetPasswordSchema = z
  .object({
    password: newPasswordField,
    confirmPassword: z.string(),
  })
  .check(
    z.refine((value) => value.password === value.confirmPassword, {
      message: 'Konfirmasi kata sandi tidak cocok',
      path: ['confirmPassword'],
    }),
  )

export type AuthFieldErrors = {
  email?: string
  password?: string
  confirmPassword?: string
}

export function authFieldErrors(error: z.core.$ZodError): AuthFieldErrors {
  const fields: AuthFieldErrors = {}
  for (const issue of error.issues) {
    const key = issue.path[0]
    if ((key === 'email' || key === 'password' || key === 'confirmPassword') && !fields[key]) {
      fields[key] = issue.message
    }
  }
  return fields
}

export const authFlowCopy = {
  signupSuccess: 'Akun dibuat. Periksa email Anda untuk konfirmasi sebelum masuk.',
  forgotSent:
    'Jika email tersebut terdaftar, kami telah mengirim tautan untuk mengatur ulang kata sandi.',
  resetSuccess: 'Kata sandi berhasil diperbarui. Silakan masuk kembali.',
  resetInvalid: 'Tautan atur ulang tidak valid atau sudah kedaluwarsa. Minta tautan baru.',
} as const
