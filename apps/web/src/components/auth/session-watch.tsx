import { useQueryClient } from '@tanstack/react-query'
import { useNavigate, useRouterState } from '@tanstack/react-router'
import { useEffect } from 'react'
import { applySupabaseSession, isLogoutInProgress } from '@/lib/auth-client'
import { clearClientSession, isSessionExpired } from '@/lib/session'
import { getSupabase } from '@/lib/supabase'
import { profileStore } from '@/stores/profile'
import { sessionStore } from '@/stores/session'

export function SessionWatch() {
  const navigate = useNavigate()
  const queryClient = useQueryClient()
  const activePathname = useRouterState({ select: (state) => state.location.pathname })

  useEffect(() => {
    let cancelled = false

    const navigateToExpiredLogin = () => {
      if (isLogoutInProgress()) return
      clearClientSession({ keepProfile: true })
      queryClient.clear()
      void navigate({
        to: '/login',
        search: { reason: 'session-expired', redirect: activePathname },
        replace: true,
      }).finally(() => {
        profileStore.current.set(null)
      })
    }

    const timer = window.setInterval(() => {
      const currentSession = sessionStore.current.peek()
      if (currentSession && isSessionExpired(currentSession, Date.now())) {
        navigateToExpiredLogin()
      }
    }, 15_000)

    let unsubscribe = () => {}
    let cancelIdle: (() => void) | null = null

    const attachSupabaseListener = () => {
      void getSupabase()
        .then((supabase) => {
          if (cancelled || !supabase) return
          const { data: authListener } = supabase.auth.onAuthStateChange((event, session) => {
            if (event === 'SIGNED_OUT') {
              navigateToExpiredLogin()
              return
            }
            if ((event === 'TOKEN_REFRESHED' || event === 'SIGNED_IN') && session) {
              const nextSession = applySupabaseSession(session)
              if (!nextSession) {
                navigateToExpiredLogin()
                return
              }
              void queryClient.invalidateQueries({ queryKey: ['me'] })
            }
          })
          unsubscribe = () => authListener.subscription.unsubscribe()
        })
        .catch(() => {
          // Keep polling fallback active if dynamic Supabase import fails
        })
    }

    const timeoutId = window.setTimeout(attachSupabaseListener, 3000)
    cancelIdle = () => window.clearTimeout(timeoutId)

    return () => {
      cancelled = true
      window.clearInterval(timer)
      cancelIdle?.()
      unsubscribe()
    }
  }, [activePathname, navigate, queryClient])

  return null
}
