import { useQueryClient } from '@tanstack/react-query'
import {
  createFileRoute,
  redirect,
  useNavigate,
  type ErrorComponentProps,
} from '@tanstack/react-router'
import { useEffect, useLayoutEffect, useState } from 'react'
import { SessionWatch } from '@/components/auth/session-watch'
import { ERROR_ACTIONS, ErrorPage, resolveErrorStatus } from '@/components/layout/error-page'
import {
  WorkspaceSetupLoader,
  usePrefersReducedMotion,
} from '@/components/setup/WorkspaceSetupLoader'
import { Skeleton } from '@/components/ui/skeleton'
import { useWorkspaceSetupRunner } from '@/hooks/domain/useWorkspaceSetupRunner'
import { activeMembership, activeRole } from '@/lib/access'
import { restoreSession, signOut } from '@/lib/auth-client'
import { SessionExpiredError, meQueryOptions, writeCachedMeSnapshot } from '@/lib/me'
import { clearClientSession } from '@/lib/session'
import { workspaceSetupQueryOptions } from '@/lib/setup'
import { profileStore } from '@/stores/profile'

const SETUP_TITLE = 'Menyiapkan ruang kerja - Babehwash Laundry Beta'
const COMPLETE_HOLD_MS = 650

export const Route = createFileRoute('/setup')({
  ssr: false,
  beforeLoad: async ({ context }) => {
    const restored = await restoreSession()
    if (!restored.session || restored.expired) {
      throw redirect({
        to: '/login',
        search: {
          redirect: '/setup',
          ...(restored.expired ? { reason: 'session-expired' as const } : {}),
        },
        replace: true,
      })
    }

    let me
    try {
      // Always fetch fresh /me so /setup never evaluates a stale sessionStorage snapshot.
      me = await context.queryClient.fetchQuery(meQueryOptions())
    } catch (error) {
      if (error instanceof SessionExpiredError) {
        clearClientSession()
        throw redirect({
          to: '/login',
          search: { redirect: '/setup', reason: 'session-expired' as const },
          replace: true,
        })
      }
      throw error
    }

    const role = activeRole(me)
    if (role === null || !me.activeOrganizationId) {
      throw redirect({ to: '/onboarding', replace: true })
    }

    if (role !== 'owner' && role !== 'admin') {
      throw redirect({ to: '/', replace: true })
    }

    const setupStatus = await context.queryClient.fetchQuery(
      workspaceSetupQueryOptions(me.activeOrganizationId),
    )

    if (!setupStatus.needsSetup) {
      if (me.setupPending) {
        const clearedMe = {
          ...me,
          setupPending: false,
        }
        context.queryClient.setQueryData(meQueryOptions().queryKey, clearedMe)
        writeCachedMeSnapshot(clearedMe)
        void context.queryClient.invalidateQueries({ queryKey: ['me'] })
      }
      throw redirect({ to: '/', replace: true })
    }

    return { me, organizationId: me.activeOrganizationId, initialSetup: setupStatus }
  },
  head: () => ({
    meta: [{ title: SETUP_TITLE }, { name: 'robots', content: 'noindex, nofollow' }],
  }),
  pendingComponent: SetupPendingSkeleton,
  errorComponent: SetupLoadError,
  component: SetupPage,
})

function SetupPendingSkeleton() {
  return (
    <main
      className="flex min-h-svh flex-col items-center justify-center bg-background px-5 py-10"
      role="status"
      aria-label="Memuat penyiapan ruang kerja"
      aria-busy="true"
    >
      <div className="w-full max-w-lg space-y-6">
        <div className="flex flex-col items-center gap-3">
          <Skeleton className="size-11 rounded-2xl" />
          <Skeleton className="h-7 w-60 rounded-tactile" />
          <Skeleton className="h-5 w-72 rounded-tactile" />
        </div>
        <Skeleton className="h-44 w-full rounded-tactile" />
      </div>
    </main>
  )
}

function SetupLoadError({ error }: ErrorComponentProps) {
  const status = resolveErrorStatus(error, 500)
  const detail = import.meta.env.DEV && error instanceof Error ? error.message : null

  return (
    <ErrorPage
      status={status}
      primaryAction={{
        label: ERROR_ACTIONS.reloadPage,
        onClick: () => {
          if (typeof window !== 'undefined') window.location.reload()
        },
        variant: 'primary',
      }}
      secondaryAction={{ label: ERROR_ACTIONS.backToLogin, to: '/login', variant: 'secondary' }}
      detail={detail}
    />
  )
}

function SetupPage() {
  const { me, organizationId, initialSetup } = Route.useRouteContext()
  const navigate = useNavigate()
  const queryClient = useQueryClient()
  const prefersReducedMotion = usePrefersReducedMotion()
  const [signingOut, setSigningOut] = useState(false)

  const membership = activeMembership(me)
  const runner = useWorkspaceSetupRunner({
    organizationId,
    initialSetup,
    completionPathname: '/',
  })

  useLayoutEffect(() => {
    document.title = SETUP_TITLE
  }, [])

  useEffect(() => {
    if (!runner.isComplete) return

    if (prefersReducedMotion) {
      void navigate({ to: '/', replace: true })
      return
    }

    const timer = window.setTimeout(() => {
      void navigate({ to: '/', replace: true })
    }, COMPLETE_HOLD_MS)

    return () => {
      window.clearTimeout(timer)
    }
  }, [navigate, prefersReducedMotion, runner.isComplete])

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
    <>
      <SessionWatch />
      <WorkspaceSetupLoader
        organizationName={membership?.organizationName}
        userEmail={me.user.email}
        steps={runner.steps}
        progressPercent={runner.progressPercent}
        phase={runner.phase}
        errorMessage={runner.errorMessage}
        onRetry={runner.retry}
        onSignOut={() => void handleSignOut()}
        signingOut={signingOut}
      />
    </>
  )
}
