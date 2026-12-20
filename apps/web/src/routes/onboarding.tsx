import { useQueryClient } from '@tanstack/react-query'
import {
  createFileRoute,
  Link,
  redirect,
  useNavigate,
  type ErrorComponentProps,
} from '@tanstack/react-router'
import { LogOutIcon } from 'lucide-react'
import { useLayoutEffect, useState } from 'react'
import { NoOrganizationAccess } from '@/components/auth/access'
import { SessionWatch } from '@/components/auth/session-watch'
import { AppLogoMark } from '@/components/layout/app-logo'
import { Button } from '@/components/ui/button'
import { Skeleton } from '@/components/ui/skeleton'
import { activeRole } from '@/lib/access'
import { restoreSession, signOut } from '@/lib/auth-client'
import { SessionExpiredError, meQueryOptions } from '@/lib/me'
import { clearClientSession } from '@/lib/session'
import { profileStore } from '@/stores/profile'

const ONBOARDING_TITLE = 'Mulai dengan organisasi - Babehwash Laundry Beta'

export const Route = createFileRoute('/onboarding')({
  ssr: false,
  beforeLoad: async ({ context }) => {
    const restored = await restoreSession()
    if (!restored.session || restored.expired) {
      throw redirect({
        to: '/login',
        search: {
          redirect: '/onboarding',
          ...(restored.expired ? { reason: 'session-expired' as const } : {}),
        },
        replace: true,
      })
    }

    let me
    try {
      me = await context.queryClient.ensureQueryData(meQueryOptions())
    } catch (error) {
      if (error instanceof SessionExpiredError) {
        clearClientSession()
        throw redirect({
          to: '/login',
          search: { redirect: '/onboarding', reason: 'session-expired' as const },
          replace: true,
        })
      }
      throw error
    }

    if (activeRole(me) !== null) {
      throw redirect({ to: '/', replace: true })
    }
    return { me }
  },
  head: () => ({
    meta: [{ title: ONBOARDING_TITLE }, { name: 'robots', content: 'noindex, nofollow' }],
  }),
  pendingComponent: OnboardingPendingSkeleton,
  errorComponent: OnboardingLoadError,
  component: OnboardingPage,
})

function OnboardingPendingSkeleton() {
  return (
    <main className="min-h-svh bg-background" role="status" aria-label="Memuat" aria-busy="true">
      <div className="border-b border-border bg-card/80 backdrop-blur-sm">
        <div className="mx-auto flex h-14 w-full max-w-4xl items-center justify-between px-4 sm:px-6">
          <Skeleton className="h-6 w-44 rounded-lg" />
          <Skeleton className="h-9 w-24 rounded-xl" />
        </div>
      </div>
      <div className="mx-auto w-full max-w-4xl space-y-6 px-4 py-8 sm:px-6 sm:py-12">
        <Skeleton className="h-8 w-64 rounded-lg" />
        <Skeleton className="h-5 w-full max-w-md rounded-lg" />
        <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
          <Skeleton className="h-72 rounded-[28px]" />
          <Skeleton className="h-72 rounded-[28px]" />
        </div>
      </div>
    </main>
  )
}

function OnboardingLoadError({ error }: ErrorComponentProps) {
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
          Tidak bisa memuat halaman
        </h1>
        <p className="mt-2 text-sm leading-relaxed text-muted-foreground">{message}</p>
        <div className="mt-6 flex flex-wrap gap-3">
          <Button asChild>
            <Link to="/login">Masuk kembali</Link>
          </Button>
        </div>
      </section>
    </main>
  )
}

function OnboardingPage() {
  const { me } = Route.useRouteContext()
  const navigate = useNavigate()
  const queryClient = useQueryClient()
  const [signingOut, setSigningOut] = useState(false)

  useLayoutEffect(() => {
    document.title = ONBOARDING_TITLE
  }, [])

  const handleSignOut = async () => {
    setSigningOut(true)
    try {
      await signOut({ keepProfile: true })
      queryClient.clear()
      await navigate({ to: '/login', replace: true })
    } finally {
      profileStore.current.set(null)
      setSigningOut(false)
    }
  }

  return (
    <div className="min-h-svh bg-background">
      <SessionWatch />
      <header className="border-b border-border bg-card/80 backdrop-blur-sm">
        <div className="mx-auto flex min-h-14 w-full max-w-4xl items-center justify-between gap-3 px-4 py-2 sm:px-6">
          <div className="flex min-w-0 items-center gap-2.5">
            <AppLogoMark size="md" />
            <span className="truncate font-display text-base font-bold tracking-tight text-foreground">
              Babehwash Laundry
            </span>
          </div>
          <div className="flex min-w-0 items-center gap-3">
            <span className="hidden max-w-[16rem] truncate text-sm text-muted-foreground sm:inline">
              {me.user.email}
            </span>
            <Button
              type="button"
              variant="outline"
              size="sm"
              loading={signingOut}
              className="min-h-11 shrink-0 sm:min-h-9"
              onClick={() => void handleSignOut()}
            >
              <LogOutIcon className="size-4" aria-hidden="true" />
              Keluar
            </Button>
          </div>
        </div>
      </header>
      <main className="mx-auto w-full max-w-4xl px-4 py-8 sm:px-6 sm:py-12">
        <NoOrganizationAccess me={me} standalone />
      </main>
    </div>
  )
}
