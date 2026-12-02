import { useEffect, useState } from 'react'

const MOBILE_BREAKPOINT = 768

export function useIsMobile(): boolean {
  const [isMobile, setIsMobile] = useState(false)

  useEffect(() => {
    if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return

    const mql = window.matchMedia(`(max-width: ${MOBILE_BREAKPOINT - 1}px)`)
    const syncMobileMatch = () => {
      setIsMobile(mql.matches)
    }

    syncMobileMatch()
    mql.addEventListener('change', syncMobileMatch)
    return () => mql.removeEventListener('change', syncMobileMatch)
  }, [])

  return isMobile
}
