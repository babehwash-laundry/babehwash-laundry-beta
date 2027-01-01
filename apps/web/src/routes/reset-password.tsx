import { createFileRoute, Link, useNavigate } from '@tanstack/react-router'
import { CircleAlertIcon, CircleCheckIcon } from 'lucide-react'
import { useLayoutEffect, useState, type FormEvent } from 'react'
import { AppLogoMark } from '@/components/layout/app-logo'
import { Button } from '@/components/ui/button'
import { FormField } from '@/components/ui/field'
import { PasswordInput } from '@/components/ui/password-input'
import { signOut, updatePassword } from '@/lib/auth-client'
import {
  authFieldErrors,
  authFlowCopy,
  LoginError,
  resetPasswordSchema,
  type AuthFieldErrors,
} from '@/lib/login'
import { toast } from '@/stores/toast'

export const Route = createFileRoute('/reset-password')({
  ssr: false,
  head: () => ({
    meta: [{ title: 'Atur ulang kata sandi - Babehwash Laundry Beta' }],
  }),
  component: ResetPasswordPage,
})

function ResetPasswordPage() {
  const navigate = useNavigate()
  const [password, setPassword] = useState('')
  const [confirmPassword, setConfirmPassword] = useState('')
  const [fieldError, setFieldError] = useState<AuthFieldErrors>({})
  const [formError, setFormError] = useState<string | null>(null)
  const [done, setDone] = useState(false)
  const [pending, setPending] = useState(false)

  useLayoutEffect(() => {
    document.title = 'Atur ulang kata sandi - Babehwash Laundry Beta'
  }, [])

  async function submitResetForm(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const parsed = resetPasswordSchema.safeParse({ password, confirmPassword })
    if (!parsed.success) {
      setFieldError(authFieldErrors(parsed.error))
      setFormError(null)
      return
    }

    setFieldError({})
    setFormError(null)
    setPending(true)
    try {
      await updatePassword(parsed.data.password)
      await signOut()
      setDone(true)
      toast.success(authFlowCopy.resetSuccess)
    } catch (error) {
      const kind = error instanceof LoginError ? error.kind : 'unknown'
      const message =
        kind === 'network' || kind === 'config'
          ? (error as Error).message
          : authFlowCopy.resetInvalid
      setFormError(message)
      toast.error(message)
    } finally {
      setPending(false)
    }
  }

  return (
    <AuthCard title="Atur ulang kata sandi">
      {done ? (
        <div className="mt-6 flex flex-col gap-4">
          <Alert tone="success" message={authFlowCopy.resetSuccess} />
          <Button size="lg" className="w-full" onClick={() => void navigate({ to: '/login' })}>
            Masuk
          </Button>
        </div>
      ) : (
        <form noValidate className="mt-6 flex flex-col gap-4" onSubmit={submitResetForm}>
          {formError ? <Alert tone="destructive" message={formError} /> : null}

          <FormField
            label="Kata sandi baru"
            htmlFor="password"
            required
            error={fieldError.password}
          >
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
            {pending ? 'Menyimpan...' : 'Simpan kata sandi'}
          </Button>
        </form>
      )}

      <p className="mt-6 text-center text-sm text-muted-foreground">
        <Link to="/forgot-password" className="font-medium text-primary hover:underline">
          Minta tautan baru
        </Link>
      </p>
    </AuthCard>
  )
}

function Alert({ tone, message }: { tone: 'success' | 'destructive'; message: string }) {
  const Icon = tone === 'success' ? CircleCheckIcon : CircleAlertIcon
  const className =
    tone === 'success'
      ? 'border-success/25 bg-success-soft text-success'
      : 'border-destructive/30 bg-destructive-soft text-destructive'
  return (
    <div
      role={tone === 'success' ? 'status' : 'alert'}
      className={`${className} flex items-start gap-2.5 rounded-2xl border px-4 py-3 text-sm font-medium`}
    >
      <Icon className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
      <p>{message}</p>
    </div>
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
