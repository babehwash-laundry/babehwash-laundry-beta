import { createFileRoute, Link } from '@tanstack/react-router'
import { CircleAlertIcon, CircleCheckIcon } from 'lucide-react'
import { useLayoutEffect, useState, type FormEvent } from 'react'
import { AppLogoMark } from '@/components/layout/app-logo'
import { Button } from '@/components/ui/button'
import { FormField } from '@/components/ui/field'
import { Input } from '@/components/ui/input'
import { requestPasswordReset } from '@/lib/auth-client'
import { authFieldErrors, authFlowCopy, forgotPasswordSchema } from '@/lib/login'
import { toast } from '@/stores/toast'

export const Route = createFileRoute('/forgot-password')({
  ssr: false,
  head: () => ({
    meta: [{ title: 'Lupa kata sandi - Babehwash Laundry Beta' }],
  }),
  component: ForgotPasswordPage,
})

function ForgotPasswordPage() {
  const [email, setEmail] = useState('')
  const [fieldError, setFieldError] = useState<string | undefined>()
  const [formError, setFormError] = useState<string | null>(null)
  const [sent, setSent] = useState(false)
  const [pending, setPending] = useState(false)

  useLayoutEffect(() => {
    document.title = 'Lupa kata sandi - Babehwash Laundry Beta'
  }, [])

  async function submitForgotForm(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const parsed = forgotPasswordSchema.safeParse({ email })
    if (!parsed.success) {
      setFieldError(authFieldErrors(parsed.error).email)
      setFormError(null)
      return
    }

    setFieldError(undefined)
    setFormError(null)
    setPending(true)
    try {
      await requestPasswordReset(parsed.data.email)
      // Always show the same message so account existence is not revealed.
      setSent(true)
      toast.success(authFlowCopy.forgotSent)
    } catch (error) {
      const message =
        error instanceof Error && error.message.trim().length > 0
          ? error.message
          : authFlowCopy.forgotFailed
      setFormError(message)
      toast.error(message)
    } finally {
      setPending(false)
    }
  }

  return (
    <AuthCard title="Lupa kata sandi">
      {sent ? (
        <div className="mt-6">
          <Alert tone="success" message={authFlowCopy.forgotSent} />
        </div>
      ) : (
        <form noValidate className="mt-6 flex flex-col gap-4" onSubmit={submitForgotForm}>
          <p className="text-sm text-muted-foreground">
            Masukkan email akun Anda. Kami akan mengirim tautan untuk mengatur ulang kata sandi.
          </p>
          {formError ? <Alert tone="destructive" message={formError} /> : null}

          <FormField label="Email" htmlFor="email" required error={fieldError}>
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

          <Button type="submit" size="lg" loading={pending} className="mt-1 w-full">
            {pending ? 'Mengirim tautan...' : 'Kirim tautan'}
          </Button>
        </form>
      )}

      <p className="mt-6 text-center text-sm text-muted-foreground">
        <Link to="/login" className="font-medium text-primary hover:underline">
          Kembali ke halaman masuk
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
