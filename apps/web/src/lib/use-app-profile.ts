import { useSelector } from '@legendapp/state/react'
import { useRouterState } from '@tanstack/react-router'
import { profileStore, type AppProfile } from '@/stores/profile'

type MaybeProfileContext = {
  me?: AppProfile['me'] | null
  role?: AppProfile['role']
  access?: AppProfile['access'] | null
}

function extractRouteProfile(
  matches: ReadonlyArray<{ context?: unknown }> | undefined,
): AppProfile | null {
  if (!matches) return null
  for (let i = matches.length - 1; i >= 0; i -= 1) {
    const ctx = matches[i]?.context as MaybeProfileContext | undefined
    if (ctx && ctx.me && ctx.access) {
      return {
        me: ctx.me,
        role: ctx.role ?? null,
        access: ctx.access,
      }
    }
  }
  return null
}

export function useOptionalAppProfile(): AppProfile | null {
  const storeProfile = useSelector(profileStore.current)
  const routeProfile = useRouterState({
    select: (state) =>
      extractRouteProfile((state as { matches?: ReadonlyArray<{ context?: unknown }> }).matches),
  })

  if (typeof window === 'undefined') {
    return routeProfile ?? storeProfile
  }
  return storeProfile ?? routeProfile
}

export function useAppProfile(): AppProfile {
  const current = useOptionalAppProfile()
  if (!current) {
    throw new Error('Profil sesi belum tersedia.')
  }
  return current
}
