import type { MeResponseDTO } from '@babehwash-laundry-beta/shared/auth'
import type { QueryClient } from '@tanstack/react-query'
import { createFileRoute, redirect, type ErrorComponentProps } from '@tanstack/react-router'
import { AppLayout } from '@/components/layout/app-layout'
import { AppShellSkeleton } from '@/components/layout/app-shell-skeleton'
import { ERROR_ACTIONS, ErrorPage, resolveErrorStatus } from '@/components/layout/error-page'
import { activeRole, routeAccess } from '@/lib/access'
import { restoreSession, signOut } from '@/lib/auth-client'
import { SessionExpiredError, meQueryOptions, writeCachedMeSnapshot } from '@/lib/me'
import { currentInternalPath, sessionGate } from '@/lib/session'
import { getSsrBootstrap, getSsrSidebarOpen } from '@/lib/ssr-data'
import { profileStore } from '@/stores/profile'

function resolveAuthorizedAccess(me: MeResponseDTO, pathname: string) {
  const role = activeRole(me)
  if (role === null) {
    throw redirect({ to: '/onboarding', replace: true })
  }
  if (me.setupPending && (role === 'owner' || role === 'admin')) {
    throw redirect({ to: '/setup', replace: true })
  }
  return { role, access: routeAccess(role, pathname) }
}

async function loadSsrAppSession(queryClient: QueryClient, pathname: string) {
  const [bootstrap, ssrSidebarOpen] = await Promise.all([getSsrBootstrap(), getSsrSidebarOpen()])
  if (!bootstrap?.me) {
    return {
      me: null as MeResponseDTO | null,
      role: null,
      access: null,
      ssrAuthenticated: false,
      ssrSidebarOpen,
    }
  }

  const { role, access } = resolveAuthorizedAccess(bootstrap.me, pathname)
  queryClient.setQueryData(['me'], bootstrap.me)

  return { me: bootstrap.me, role, access, ssrAuthenticated: true, ssrSidebarOpen }
}

function buildLoginRedirectSearch(
  gate: Extract<ReturnType<typeof sessionGate>, { action: 'redirect-login' }>,
  redirectTo: string | undefined,
): { redirect?: string; reason?: 'session-expired' } {
  const reason =
    'reason' in gate
      ? (gate as { reason?: 'session-expired' }).reason
      : gate.alasan === 'sesi-habis'
        ? ('session-expired' as const)
        : undefined
  const search: { redirect?: string; reason?: 'session-expired' } = {}
  if (redirectTo) search.redirect = redirectTo
  if (reason) search.reason = reason
  return search
}

function refreshMeInBackground(
  queryClient: QueryClient,
  options: ReturnType<typeof meQueryOptions>,
  pathname: string,
  redirectTo: string | undefined,
) {
  void queryClient
    .fetchQuery(options)
    .then((freshMe) => {
      const freshRole = activeRole(freshMe)
      if (freshMe.setupPending && (freshRole === 'owner' || freshRole === 'admin')) {
        if (typeof window !== 'undefined' && typeof window.location?.replace === 'function') {
          window.location.replace('/setup')
        }
        return
      }
      const currentPath = currentInternalPath(pathname) ?? pathname
      const freshAccess = routeAccess(freshRole, currentPath)
      profileStore.current.set({ me: freshMe, role: freshRole, access: freshAccess })
    })
    .catch(async (bgError) => {
      if (bgError instanceof SessionExpiredError) {
        await signOut()
        queryClient.clear()
        if (typeof window !== 'undefined' && typeof window.location?.replace === 'function') {
          const target = redirectTo
            ? `/login?reason=session-expired&redirect=${encodeURIComponent(redirectTo)}`
            : '/login?reason=session-expired'
          window.location.replace(target)
        }
      }
    })
}

async function handleSessionExpired(
  queryClient: QueryClient,
  redirectTo: string | undefined,
): Promise<never> {
  await signOut()
  queryClient.clear()
  const search: { redirect?: string; reason: 'session-expired' } = {
    reason: 'session-expired',
  }
  if (redirectTo) search.redirect = redirectTo
  throw redirect({
    to: '/login',
    search,
    replace: true,
  })
}

export const Route = createFileRoute('/_app')({
  head: () => ({
    meta: [{ name: 'robots', content: 'noindex, nofollow' }],
  }),
  beforeLoad: async ({ context, location }) => {
    if (typeof window === 'undefined') {
      return loadSsrAppSession(context.queryClient, location.pathname)
    }

    const restored = await restoreSession()
    const gate = sessionGate(restored)
    const redirectTo = currentInternalPath(location.pathname) ?? undefined
    if (gate.action === 'redirect-login') {
      throw redirect({
        to: '/login',
        search: buildLoginRedirectSearch(gate, redirectTo),
        replace: true,
      })
    }

    try {
      const options = meQueryOptions()
      const existingMe = context.queryClient.getQueryData<MeResponseDTO>(options.queryKey)
      const existingState = context.queryClient.getQueryState(options.queryKey)
      if (existingMe && existingState && existingState.dataUpdatedAt > 0) {
        const { role, access } = resolveAuthorizedAccess(existingMe, location.pathname)
        profileStore.current.set({ me: existingMe, role, access })
        writeCachedMeSnapshot(existingMe, gate.session)
        return { me: existingMe, role, access, ssrAuthenticated: true }
      }

      const me = await context.queryClient.ensureQueryData(options)
      const { role, access } = resolveAuthorizedAccess(me, location.pathname)
      profileStore.current.set({ me, role, access })

      const queryState = context.queryClient.getQueryState(options.queryKey)
      if (queryState?.dataUpdatedAt === 0) {
        refreshMeInBackground(context.queryClient, options, location.pathname, redirectTo)
      }

      return { me, role, access, ssrAuthenticated: false }
    } catch (error) {
      if (error instanceof SessionExpiredError) {
        await handleSessionExpired(context.queryClient, redirectTo)
      }
      throw error
    }
  },
  pendingComponent: () => <AppShellSkeleton />,
  errorComponent: SessionError,
  component: AppLayout,
})

function SessionError({ error }: ErrorComponentProps) {
  const status = resolveErrorStatus(error, 500)
  const detail = import.meta.env.DEV && error instanceof Error ? error.message : null

  return (
    <ErrorPage
      status={status}
      primaryAction={{ label: ERROR_ACTIONS.backToLogin, to: '/login', variant: 'primary' }}
      secondaryAction={{
        label: ERROR_ACTIONS.reloadPage,
        onClick: () => {
          if (typeof window !== 'undefined') window.location.reload()
        },
        variant: 'secondary',
      }}
      detail={detail}
    />
  )
}
