import { useSelector } from '@legendapp/state/react'
import { keepPreviousData, useQuery } from '@tanstack/react-query'
import { getAuditLogList, type AuditLogListParamsDTO } from '@/services/audit-logs/get'
import { profileStore } from '@/stores/profile'

export type UseAuditLogListOptions = AuditLogListParamsDTO & {
  enabled?: boolean
}

/** Fetches paginated organization audit logs with filter and pagination caching. */
export function useAuditLogList({
  organizationId: organizationIdOverride,
  enabled,
  ...filters
}: UseAuditLogListOptions = {}) {
  const activeProfile = useSelector(profileStore.current)
  const organizationId = organizationIdOverride ?? activeProfile?.me.activeOrganizationId ?? null

  return useQuery({
    queryKey: ['audit-logs', organizationId, filters] as const,
    enabled: enabled ?? Boolean(organizationId),
    placeholderData: keepPreviousData,
    queryFn: () =>
      getAuditLogList({
        organizationId,
        ...filters,
      }),
  })
}
