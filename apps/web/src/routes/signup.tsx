import { createFileRoute, Link, useNavigate } from '@tanstack/react-router'
import { CircleAlertIcon, CircleCheckIcon } from 'lucide-react'
import { useLayoutEffect, useState, type FormEvent } from 'react'
import { AppLogoMark } from '@/components/layout/app-logo'
import { Button } from '@/components/ui/button'
import { FormField } from '@/components/ui/field'
import { Input } from '@/components/ui/input'
import { PasswordInput } from '@/components/ui/password-input'
import { signUp } from '@/lib/auth-client'
import { authFieldErrors, authFlowCopy, signupSchema, type AuthFieldErrors } from '@/lib/login'
import { safeInternalPath } from '@/lib/session'
import { toast } from '@/stores/toast'

export const Route = createFileRoute('/signup')({
  ssr: false,
  validateSearch: (search: Record<string, unknown>): { redirect?: string } => {
    const redirectTo =
      typeof search.redirect === 'string' ? safeInternalPath(search.redirect) : null
    return redirectTo ? { redirect: redirectTo } : {}
  },
  head: () => ({
    meta: [{ title: 'Daftar - Babehwash Laundry Beta' }],
  }),
  component: SignupPage,
})

function SignupPage() {
  const search = Route.useSearch()
  const navigate = useNavigate()
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [confirmPassword, setConfirmPassword] = useState('')
  const [fieldError, setFieldError] = useState<AuthFieldErrors>({})
  const [formError, setFormError] = useState<string | null>(null)
  const [success, setSuccess] = useState(false)
  const [pending, setPending] = useState(false)

  useLayoutEffect(() => {
    document.title = 'Daftar - Babehwash Laundry Beta'
  }, [])

  async function submitSignupForm(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const parsed = signupSchema.safeParse({ email, password, confirmPassword })
    if (!parsed.success) {
      setFieldError(authFieldErrors(parsed.error))
      setFormError(null)
      return
    }

    setFieldError({})
    setFormError(null)
    setPending(true)
    try {
      const result = await signUp(parsed.data.email, parsed.data.password)
      if (result.requiresConfirmation) {
        setSuccess(true)
        toast.success(authFlowCopy.signupSuccess)
      } else {
        toast.success('Akun berhasil dibuat.')
        await navigate({ href: safeInternalPath(search.redirect) ?? '/' })
      }
    } catch (error) {
      const message =
        error instanceof Error && error.message.trim().length > 0
          ? error.message
          : authFlowCopy.signupFailed
      setFormError(message)
      toast.error(message)
    } finally {
      setPending(false)
    }
  }

  return (
    <AuthCard title="Daftar">
      {success ? (
        <div
          role="status"
          className="mt-6 flex items-start gap-2.5 rounded-2xl border border-success/25 bg-success-soft px-4 py-3 text-sm font-medium text-success"
        >
          <CircleCheckIcon className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
          <p>{authFlowCopy.signupSuccess}</p>
        </div>
      ) : (
        <form noValidate className="mt-6 flex flex-col gap-4" onSubmit={submitSignupForm}>
          {formError ? (
            <div
              role="alert"
              className="flex items-start gap-2.5 rounded-2xl border border-destructive/30 bg-destructive-soft px-4 py-3 text-sm font-medium text-destructive"
            >
              <CircleAlertIcon className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
              <p>{formError}</p>
            </div>
          ) : null}

          <FormField label="Email" htmlFor="email" required error={fieldError.email}>
            <Input
              id="email"
              name="email"
              type="email"
              value={email}
              autoComplete="email"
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
              autoComplete="new-password"
              required
              disabled={pending}
              onChange={(event) => setPassword(event.target.value)}
            />
          </FormField>

          <FormField
            label="Konfirmasi kata sandi"
            htmlFor="confirmPassword"
            required
            error={fieldError.confirmPassword}
          >
            <PasswordInput
              id="confirmPassword"
              name="confirmPassword"
              value={confirmPassword}
              autoComplete="new-password"
              required
              disabled={pending}
              onChange={(event) => setConfirmPassword(event.target.value)}
            />
          </FormField>

          <Button type="submit" size="lg" loading={pending} className="mt-1 w-full">
            {pending ? 'Membuat akun...' : 'Daftar'}
          </Button>
        </form>
      )}

      <p className="mt-6 text-center text-sm text-muted-foreground">
        Sudah punya akun?{' '}
        <Link
          to="/login"
          search={search.redirect ? { redirect: search.redirect } : undefined}
          className="font-medium text-primary hover:underline"
        >
          Masuk
        </Link>
      </p>
    </AuthCard>
  )
}

function AuthCard({ title, children }: { title: string; children: React.ReactNode }) {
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
          {title}
        </h1>
        {children}
      </section>
    </main>
  )
}
