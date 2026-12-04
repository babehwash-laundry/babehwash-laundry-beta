import { useQueryClient } from '@tanstack/react-query'
import { useNavigate, useRouterState } from '@tanstack/react-router'
import { useEffect } from 'react'
import {
  applyPublicSession,
  isLogoutInProgress,
  refreshAuthSession,
  signOut,
} from '@/lib/auth-client'
import { isSessionExpired, isSessionNearExpiry } from '@/lib/session'
import { profileStore } from '@/stores/profile'
import { sessionStore } from '@/stores/session'

const KEEPALIVE_INTERVAL_MS = 15_000

export function SessionWatch() {
  const navigate = useNavigate()
  const queryClient = useQueryClient()
  const activePathname = useRouterState({ select: (state) => state.location.pathname })

  useEffect(() => {
    let cancelled = false
    let refreshing = false

    const navigateToExpiredLogin = () => {
      if (isLogoutInProgress()) return
      queryClient.clear()
      void signOut({ keepProfile: true }).finally(() => {
        if (cancelled) return
        void navigate({
          to: '/login',
          search: { reason: 'session-expired', redirect: activePathname },
          replace: true,
        }).finally(() => {
          profileStore.current.set(null)
        })
      })
    }

    const keepalive = () => {
      if (cancelled || refreshing || isLogoutInProgress()) return
      const currentSession = sessionStore.current.peek()
      if (!currentSession) return

      if (isSessionExpired(currentSession, Date.now())) {
        navigateToExpiredLogin()
        return
      }

      if (!isSessionNearExpiry(currentSession, Date.now())) return

      refreshing = true
      void refreshAuthSession()
        .then((refreshed) => {
          if (cancelled) return
          if (!refreshed) {
            navigateToExpiredLogin()
            return
          }
          const next = applyPublicSession(refreshed)
          if (!next) {
            navigateToExpiredLogin()
            return
          }
          void queryClient.invalidateQueries({ queryKey: ['me'] })
        })
        .catch(() => {
          if (!cancelled) navigateToExpiredLogin()
        })
        .finally(() => {
          refreshing = false
        })
    }

    const timer = window.setInterval(keepalive, KEEPALIVE_INTERVAL_MS)
    keepalive()

    return () => {
      cancelled = true
      window.clearInterval(timer)
    }
  }, [activePathname, navigate, queryClient])

  return null
}
