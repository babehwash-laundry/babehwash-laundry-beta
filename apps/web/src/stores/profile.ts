import { observable } from '@legendapp/state'
import type { MeResponseDTO, RoleDTO } from '@babehwash-laundry-beta/shared/auth'
import type { RouteAccessDTO } from '@/lib/access'

export type AppProfile = {
  me: MeResponseDTO
  role: RoleDTO | null
  access: RouteAccessDTO
}

export const profileStore = observable<{ current: AppProfile | null }>({
  current: null,
})
