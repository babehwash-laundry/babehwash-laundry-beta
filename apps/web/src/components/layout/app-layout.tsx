import { useQueryClient } from '@tanstack/react-query'
import { Outlet, useNavigate, useRouterState } from '@tanstack/react-router'
import { useEffect } from 'react'
import { Forbidden } from '@/components/auth/access'
import { SessionWatch } from '@/components/auth/session-watch'
import { AppShell } from '@/components/layout/app-shell'
import { AppShellSkeleton } from '@/components/layout/app-shell-skeleton'
import { activeRole, routeAccess } from '@/lib/access'
import { isLogoutInProgress, restoreSession } from '@/lib/auth-client'
import { SessionExpiredError, meQueryOptions } from '@/lib/me'
import { clearClientSession, currentInternalPath } from '@/lib/session'
import { useOptionalAppProfile } from '@/lib/use-app-profile'
import { profileStore } from '@/stores/profile'

export function AppLayout() {
  const profile = useOptionalAppProfile()
  const navigate = useNavigate()
  const queryClient = useQueryClient()
  const activePathname = useRouterState({ select: (state) => state.location.pathname })

  useEffect(() => {
    if (!profile) return
    const currentProfile = profileStore.current.peek()
    if (
      !currentProfile ||
      currentProfile.me.user.id !== profile.me.user.id ||
      currentProfile.me.activeOrganizationId !== profile.me.activeOrganizationId ||
      currentProfile.role !== profile.role ||
      currentProfile.access !== profile.access
    ) {
      profileStore.current.set(profile)
    }
  }, [profile])

  useEffect(() => {
    if (profile || isLogoutInProgress()) return
    let cancelled = false

    void (async () => {
      const restored = await restoreSession()
      if (cancelled || isLogoutInProgress()) return

      const redirectTo = currentInternalPath(activePathname) ?? undefined
      if (restored.session && !restored.expired) {
        try {
          const me = await queryClient.ensureQueryData(meQueryOptions())
          if (cancelled || isLogoutInProgress()) return
          const role = activeRole(me)
          const targetPath = redirectTo ?? activePathname
          profileStore.current.set({
            me,
            role,
            access: routeAccess(role, targetPath),
          })
        } catch (error) {
          if (cancelled || isLogoutInProgress()) return
          if (!(error instanceof SessionExpiredError)) return
          clearClientSession()
          await navigate({
            to: '/login',
            search: {
              ...(redirectTo ? { redirect: redirectTo } : {}),
              reason: 'session-expired' as const,
            },
            replace: true,
          })
        }
        return
      }

      await navigate({
        to: '/login',
        search: {
          ...(redirectTo ? { redirect: redirectTo } : {}),
          ...(restored.expired ? { reason: 'session-expired' as const } : {}),
        },
        replace: true,
      })
    })()

    return () => {
      cancelled = true
    }
  }, [activePathname, navigate, profile, queryClient])

  const needsOnboarding = profile
    ? routeAccess(profile.role, activePathname) === 'no-organization'
    : false

  useEffect(() => {
    if (!needsOnboarding) return
    void navigate({ to: '/onboarding', replace: true })
  }, [needsOnboarding, navigate])

  if (!profile || needsOnboarding) {
    return <AppShellSkeleton />
  }

  const { me, role } = profile
  const access = routeAccess(role, activePathname)

  let routeContent = <Outlet />
  if (access === 'forbidden') {
    routeContent = <Forbidden />
  }

  return (
    <>
      <SessionWatch />
      <AppShell me={me} role={role}>
        {routeContent}
      </AppShell>
    </>
  )
}
