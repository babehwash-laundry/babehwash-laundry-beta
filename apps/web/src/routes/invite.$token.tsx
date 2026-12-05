import { useQueryClient } from '@tanstack/react-query'
import {
  createFileRoute,
  Link,
  redirect,
  useNavigate,
  useRouter,
  type ErrorComponentProps,
} from '@tanstack/react-router'
import { LogOutIcon, MailCheckIcon } from 'lucide-react'
import { useLayoutEffect, useState } from 'react'
import { AppLogoMark } from '@/components/layout/app-logo'
import { Button } from '@/components/ui/button'
import { FormErrorAlert } from '@/components/ui/field'
import { Skeleton } from '@/components/ui/skeleton'
import { restoreSession, signOut } from '@/lib/auth-client'
import { SessionExpiredError, meQueryOptions } from '@/lib/me'
import {
  acceptInvitation,
  extractInviteToken,
  refreshActiveSessionProfile,
} from '@/lib/organizations'
import { clearClientSession } from '@/lib/session'
import { profileStore } from '@/stores/profile'
import { toast } from '@/stores/toast'

export const Route = createFileRoute('/invite/$token')({
  ssr: false,
  beforeLoad: async ({ context, params }) => {
    const redirectTarget = `/invite/${params.token}`
    const restored = await restoreSession()
    if (!restored.session || restored.expired) {
      throw redirect({
        to: '/login',
        search: {
          redirect: redirectTarget,
          ...(restored.expired ? { reason: 'session-expired' as const } : {}),
        },
        replace: true,
      })
    }

    try {
      const me = await context.queryClient.ensureQueryData(meQueryOptions())
      return { me }
    } catch (error) {
      if (error instanceof SessionExpiredError) {
        clearClientSession()
        throw redirect({
          to: '/login',
          search: {
            redirect: redirectTarget,
            reason: 'session-expired' as const,
          },
          replace: true,
        })
      }
      throw error
    }
  },
  head: () => ({
    meta: [{ title: 'Undangan Organisasi - Babehwash Laundry Beta' }],
  }),
  pendingComponent: InvitePendingSkeleton,
  errorComponent: InviteLoadError,
  component: InviteAcceptPage,
})

function InvitePendingSkeleton() {
  return (
    <main className="flex min-h-svh items-center justify-center bg-background px-4 py-10">
      <section
        role="status"
        aria-label="Memuat undangan"
        aria-busy="true"
        className="w-full max-w-lg rounded-[28px] border border-border bg-card p-6 text-card-foreground sm:p-8"
      >
        <div className="flex items-center gap-3">
          <Skeleton className="size-10 rounded-xl" />
          <Skeleton className="h-5 w-44 rounded-lg" />
        </div>
        <Skeleton className="mt-6 h-8 w-64 rounded-lg" />
        <Skeleton className="mt-3 h-5 w-full rounded-lg" />
        <Skeleton className="mt-2 h-5 w-4/5 rounded-lg" />
        <div className="mt-6 flex gap-3">
          <Skeleton className="h-11 w-40 rounded-xl" />
          <Skeleton className="h-11 w-32 rounded-xl" />
        </div>
      </section>
    </main>
  )
}

function InviteLoadError({ error }: ErrorComponentProps) {
  const message =
    error instanceof Error ? error.message : 'Tidak bisa memuat detail sesi. Silakan masuk kembali.'

  return (
    <main className="flex min-h-svh items-center justify-center bg-background px-4 py-10">
      <section className="w-full max-w-lg rounded-[28px] border border-border bg-card p-6 text-card-foreground sm:p-8">
        <div className="flex items-center gap-3">
          <AppLogoMark size="lg" />
          <p className="font-display text-base font-bold tracking-tight text-foreground">
            Babehwash Laundry Beta
          </p>
        </div>
        <h1 className="mt-6 font-display text-2xl font-bold tracking-[-0.02em] text-foreground">
          Tidak bisa memuat undangan
        </h1>
        <p className="mt-2 text-sm leading-relaxed text-muted-foreground">{message}</p>
        <div className="mt-6 flex flex-wrap gap-3">
          <Button asChild>
            <Link to="/login">Masuk kembali</Link>
          </Button>
          <Button asChild variant="outline">
            <Link to="/">Ke dasbor</Link>
          </Button>
        </div>
      </section>
    </main>
  )
}

function InviteAcceptPage() {
  const { token } = Route.useParams()
  const { me } = Route.useRouteContext()
  const navigate = useNavigate()
  const router = useRouter()
  const queryClient = useQueryClient()

  const [pending, setPending] = useState(false)
  const [signingOut, setSigningOut] = useState(false)
  const [formError, setFormError] = useState<string | null>(null)

  useLayoutEffect(() => {
    document.title = 'Undangan Organisasi - Babehwash Laundry Beta'
  }, [])

  const normalizedToken = extractInviteToken(token)

  const handleAcceptInvite = async () => {
    if (!normalizedToken) {
      setFormError('Token undangan tidak ditemukan pada tautan ini.')
      return
    }

    setFormError(null)
    setPending(true)
    try {
      const accepted = await acceptInvitation({ token: normalizedToken })
      await refreshActiveSessionProfile({
        queryClient,
        router,
        pathname: '/',
      })
      toast.success(`Berhasil bergabung ke ${accepted.invitation.organizationName}.`)
      await navigate({ to: '/', replace: true })
    } catch (error) {
      setFormError(error instanceof Error ? error.message : 'Gagal menerima undangan.')
    } finally {
      setPending(false)
    }
  }

  const handleSwitchAccount = async () => {
    setSigningOut(true)
    try {
      await signOut({ keepProfile: true })
      queryClient.clear()
      await navigate({
        to: '/login',
        search: { redirect: `/invite/${token}` },
        replace: true,
      })
    } finally {
      profileStore.current.set(null)
      setSigningOut(false)
    }
  }

  return (
    <main className="flex min-h-svh items-center justify-center bg-background px-4 py-10">
      <section className="w-full max-w-lg rounded-[28px] border border-border bg-card p-6 text-card-foreground sm:p-8">
        <div className="flex items-center gap-3">
          <AppLogoMark size="lg" />
          <p className="font-display text-base font-bold tracking-tight text-foreground">
            Babehwash Laundry Beta
          </p>
        </div>

        <div className="mt-6 flex size-11 items-center justify-center rounded-full bg-secondary text-secondary-foreground">
          <MailCheckIcon className="size-5" aria-hidden="true" />
        </div>

        <h1 className="mt-4 font-display text-2xl leading-tight font-extrabold tracking-[-0.02em] text-foreground">
          Konfirmasi undangan organisasi
        </h1>
        <p className="mt-2 text-sm leading-relaxed text-muted-foreground">
          Anda masuk sebagai <span className="font-semibold text-foreground">{me.user.email}</span>.
          Terima undangan ini untuk bergabung ke organisasi dan mulai bekerja.
        </p>

        <div className="mt-5 space-y-4">
          <FormErrorAlert message={formError} />

          <div className="flex flex-col gap-2.5 sm:flex-row sm:items-center">
            <Button
              type="button"
              variant="default"
              loading={pending}
              disabled={signingOut}
              className="w-full sm:w-auto"
              onClick={() => void handleAcceptInvite()}
            >
              {pending ? 'Memproses undangan...' : 'Terima undangan'}
            </Button>
            <Button
              asChild
              variant="outline"
              disabled={pending || signingOut}
              className="w-full sm:w-auto"
            >
              <Link to="/">{me.memberships.length > 0 ? 'Kembali ke dasbor' : 'Batal'}</Link>
            </Button>
          </div>
        </div>

        <div className="mt-6 border-t border-border pt-4">
          <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
            <p className="text-sm text-muted-foreground">Ingin memakai email lain?</p>
            <Button
              type="button"
              variant="ghost"
              size="sm"
              loading={signingOut}
              disabled={pending}
              className="min-h-11 justify-start px-3 sm:justify-center"
              onClick={() => void handleSwitchAccount()}
            >
              <LogOutIcon className="size-4" aria-hidden="true" />
              Ganti akun
            </Button>
          </div>
        </div>
      </section>
    </main>
  )
}
