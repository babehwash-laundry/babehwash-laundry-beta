import { useQueryClient } from '@tanstack/react-query'
import { createFileRoute, Link, redirect, useRouter } from '@tanstack/react-router'
import { CircleAlertIcon } from 'lucide-react'
import { useLayoutEffect, useState, type FormEvent } from 'react'
import { AppLogoMark } from '@/components/layout/app-logo'
import { Button } from '@/components/ui/button'
import { FormField } from '@/components/ui/field'
import { Input } from '@/components/ui/input'
import { PasswordInput } from '@/components/ui/password-input'
import { restoreSession, signIn, signOut } from '@/lib/auth-client'
import { loginCopy, loginFieldErrors, loginSchema } from '@/lib/login'
import { meQueryOptions } from '@/lib/me'
import { safeInternalPath } from '@/lib/session'
import { toast } from '@/stores/toast'

export const Route = createFileRoute('/login')({
  ssr: false,
  validateSearch: (
    search: Record<string, unknown>,
  ): {
    redirect?: string
    reason?: 'session-expired'
    error?: 'rate_limited' | 'config'
  } => {
    const redirectTo =
      typeof search.redirect === 'string' ? safeInternalPath(search.redirect) : null
    const next: {
      redirect?: string
      reason?: 'session-expired'
      error?: 'rate_limited' | 'config'
    } = {}
    if (redirectTo) next.redirect = redirectTo
    if (search.reason === 'session-expired') next.reason = 'session-expired'
    if (search.error === 'rate_limited' || search.error === 'config') {
      next.error = search.error
    }
    return next
  },
  beforeLoad: async ({ search }) => {
    if (search.reason === 'session-expired') {
      await signOut()
      return
    }
    const restored = await restoreSession()
    if (restored.session && !restored.expired) {
      throw redirect({
        href: safeInternalPath(search.redirect) ?? '/',
        replace: true,
      })
    }
    if (restored.expired && search.reason !== 'session-expired') {
      const searchNext: { redirect?: string; reason: 'session-expired' } = {
        reason: 'session-expired',
      }
      if (search.redirect) searchNext.redirect = search.redirect
      throw redirect({
        to: '/login',
        search: searchNext,
        replace: true,
      })
    }
  },
  head: () => ({
    meta: [{ title: 'Masuk - Babehwash Laundry Beta' }],
  }),
  component: LoginPage,
})

function LoginPage() {
  const search = Route.useSearch()
  const router = useRouter()
  const navigate = Route.useNavigate()
  const queryClient = useQueryClient()
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [fieldError, setFieldError] = useState<{ email?: string; password?: string }>({})
  const [formError, setFormError] = useState<string | null>(null)
  const [pending, setPending] = useState(false)
  const expired = search.reason === 'session-expired'
  const queryError =
    search.error === 'rate_limited'
      ? loginCopy.rateLimit
      : search.error === 'config'
        ? loginCopy.config
        : null

  useLayoutEffect(() => {
    document.title = 'Masuk - Babehwash Laundry Beta'
  }, [])

  async function submitLoginForm(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const parsed = loginSchema.safeParse({ email, password })
    if (!parsed.success) {
      setFieldError(loginFieldErrors(parsed.error))
      setFormError(null)
      return
    }

    setFieldError({})
    setFormError(null)
    setPending(true)
    try {
      const result = await signIn(parsed.data.email, parsed.data.password)
      queryClient.setQueryData(meQueryOptions().queryKey, result.me)
      toast.success('Berhasil masuk.')
      await router.invalidate()
      await navigate({ href: safeInternalPath(search.redirect) ?? '/' })
    } catch (error) {
      const message = error instanceof Error ? error.message : loginCopy.unknown
      setFormError(message)
      toast.error(message)
    } finally {
      setPending(false)
    }
  }

  const expiredBanner = expired ? (
    <div
      role="status"
      className="flex items-start gap-2.5 rounded-2xl border border-warning/25 bg-warning-soft px-4 py-3 text-sm font-medium text-warning"
    >
      <CircleAlertIcon className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
      <p>{loginCopy.expired}</p>
    </div>
  ) : null

  const queryErrorBanner = queryError ? (
    <div
      role="alert"
      className="flex items-start gap-2.5 rounded-2xl border border-destructive/30 bg-destructive-soft px-4 py-3 text-sm font-medium text-destructive"
    >
      <CircleAlertIcon className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
      <p>{queryError}</p>
    </div>
  ) : null

  const formErrorAlert = formError ? (
    <div
      role="alert"
      className="flex items-start gap-2.5 rounded-2xl border border-destructive/30 bg-destructive-soft px-4 py-3 text-sm font-medium text-destructive"
    >
      <CircleAlertIcon className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
      <p>{formError}</p>
    </div>
  ) : null

  const submitLabel = pending ? 'Memeriksa akun...' : 'Masuk'

  return (
    <main className="flex min-h-svh items-center justify-center bg-background px-4 py-10">
      <section className="w-full max-w-105 rounded-4xl border border-border bg-card p-6 text-card-foreground sm:p-8">
        <div className="flex items-center gap-3">
          <AppLogoMark size="lg" />
          <p className="font-display text-base font-bold tracking-tight text-foreground">
            Babehwash Laundry Beta
          </p>
        </div>

        <h1 className="mt-6 font-display text-2xl leading-tight font-extrabold tracking-[-0.03em] text-foreground sm:text-3xl">
          Masuk
        </h1>

        <form noValidate className="mt-6 flex flex-col gap-4" onSubmit={submitLoginForm}>
          {expiredBanner}
          {queryErrorBanner}
          {formErrorAlert}

          <FormField label="Email" htmlFor="email" required error={fieldError.email}>
            <Input
              id="email"
              name="email"
              type="email"
              value={email}
              autoComplete="username"
              required
              disabled={pending}
              onChange={(event) => setEmail(event.target.value)}
            />
          </FormField>

          <FormField label="Kata sandi" htmlFor="password" required error={fieldError.password}>
            <PasswordInput
              id="password"
              name="password"
              value={password}
              autoComplete="current-password"
              required
              disabled={pending}
              onChange={(event) => setPassword(event.target.value)}
            />
          </FormField>

          <Button type="submit" size="lg" loading={pending} className="mt-1 w-full">
            {submitLabel}
          </Button>
        </form>
        <p className="mt-6 flex flex-col items-center gap-2 text-center text-sm text-muted-foreground">
          <Link to="/forgot-password" className="font-medium text-primary hover:underline">
            Lupa kata sandi?
          </Link>
          <span>
            Belum punya akun?{' '}
            <Link
              to="/signup"
              search={search.redirect ? { redirect: search.redirect } : undefined}
              className="font-medium text-primary hover:underline"
            >
              Daftar
            </Link>
          </span>
        </p>
      </section>
    </main>
  )
}
