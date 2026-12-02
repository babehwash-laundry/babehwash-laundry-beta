import { observable } from '@legendapp/state'

export const SIDEBAR_STORAGE_KEY = 'babehwash-laundry-beta:sidebar-open'
export const SIDEBAR_COOKIE_NAME = 'babehwash_laundry_beta_sidebar_open'

function readInitialSidebarOpen(): boolean {
  if (typeof window === 'undefined') return true
  try {
    const saved = window.localStorage.getItem(SIDEBAR_STORAGE_KEY)
    if (saved === 'true' || saved === 'false') {
      return saved === 'true'
    }
    const match = document.cookie.match(
      new RegExp(`(?:^|;\\s*)${SIDEBAR_COOKIE_NAME}=(true|false)`),
    )
    if (match) return match[1] === 'true'
  } catch {
    // Ignore storage access errors in restricted environments.
  }
  return true
}

export const uiStore = observable({
  sidebarOpen: readInitialSidebarOpen(),
  theme: 'light' as 'light' | 'dark',
})
