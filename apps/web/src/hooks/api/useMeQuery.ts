import { useQuery } from '@tanstack/react-query'
import { meQueryOptions } from '@/lib/me'

export type UseMeQueryOptions = {
  enabled?: boolean
}

/** Fetches and caches the authenticated user profile and active organization. */
export function useMeQuery(options: UseMeQueryOptions = {}) {
  const baseOptions = meQueryOptions()
  return useQuery({
    ...baseOptions,
    enabled: options.enabled ?? true,
  })
}
