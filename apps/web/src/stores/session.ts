import { observable } from '@legendapp/state'
import type { ClientSession } from '@/lib/session'

export const sessionStore = observable<{ current: ClientSession | null }>({
  current: null,
})
