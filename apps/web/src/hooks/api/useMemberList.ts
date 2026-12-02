import { useSelector } from '@legendapp/state/react'
import { useQuery } from '@tanstack/react-query'
import { getMemberList } from '@/services/members/get'
import { profileStore } from '@/stores/profile'

export type UseMemberListOptions = {
  organizationId?: string | null
  enabled?: boolean
}

/** Fetches members belonging to the active or specified organization. */
export function useMemberList(options: UseMemberListOptions = {}) {
  const activeProfile = useSelector(profileStore.current)
  const organizationId = options.organizationId ?? activeProfile?.me.activeOrganizationId ?? null

  return useQuery({
    queryKey: ['members', organizationId] as const,
    enabled: options.enabled ?? Boolean(organizationId),
    queryFn: async () => {
      const { items: memberList } = await getMemberList({ organizationId })
      return memberList
    },
  })
}
