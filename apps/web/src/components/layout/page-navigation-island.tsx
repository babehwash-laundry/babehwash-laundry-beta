import { useRouterState } from '@tanstack/react-router'
import { LoaderCircleIcon } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { cn } from '@/lib/utils'

const MIN_VISIBLE_MS = 650

export function PageNavigationIsland() {
  const { isPending: isRouteTransitionPending, pathname: activePathname } = useRouterState({
    select: (state) => ({
      isPending: state.status === 'pending' || state.isLoading,
      pathname: state.location.pathname,
    }),
  })

  const [showIsland, setShowIsland] = useState(false)
  const prevPathnameRef = useRef(activePathname)
  const shownAtRef = useRef<number | null>(null)
  const hideTimerRef = useRef<number | null>(null)

  useEffect(() => {
    const routeChanged = prevPathnameRef.current !== activePathname
    prevPathnameRef.current = activePathname

    if (isRouteTransitionPending || routeChanged) {
      if (hideTimerRef.current !== null) {
        window.clearTimeout(hideTimerRef.current)
        hideTimerRef.current = null
      }
      if (shownAtRef.current === null) {
        shownAtRef.current = Date.now()
      }
      setShowIsland(true)
    }
  }, [isRouteTransitionPending, activePathname])

  useEffect(() => {
    if (!showIsland || isRouteTransitionPending) return

    const elapsed = shownAtRef.current !== null ? Date.now() - shownAtRef.current : 0
    const remaining = Math.max(0, MIN_VISIBLE_MS - elapsed)

    hideTimerRef.current = window.setTimeout(() => {
      hideTimerRef.current = null
      shownAtRef.current = null
      setShowIsland(false)
    }, remaining)

    return () => {
      if (hideTimerRef.current !== null) {
        window.clearTimeout(hideTimerRef.current)
        hideTimerRef.current = null
      }
    }
  }, [showIsland, isRouteTransitionPending, activePathname])

  useEffect(() => {
    return () => {
      if (hideTimerRef.current !== null) {
        window.clearTimeout(hideTimerRef.current)
      }
    }
  }, [])

  return (
    <div
      role="status"
      aria-live="polite"
      aria-hidden={!showIsland}
      className="pointer-events-none fixed top-3.5 left-1/2 z-70 -translate-x-1/2"
    >
      <div
        className={cn(
          'inline-flex items-center overflow-hidden rounded-full border border-[#2F2D2B] bg-[#161514] py-2 text-sm font-medium text-[#FAF9F7] shadow-lg motion-reduce:transition-none',
          showIsland
            ? 'max-w-52 translate-y-0 scale-100 gap-2.5 px-4 opacity-100 motion-safe:[transition:translate_250ms_cubic-bezier(0.22,1,0.36,1)_0ms,scale_250ms_cubic-bezier(0.22,1,0.36,1)_0ms,opacity_150ms_ease-out_0ms,max-width_320ms_cubic-bezier(0.32,1.35,0.45,1)_180ms,padding_320ms_cubic-bezier(0.32,1.35,0.45,1)_180ms,gap_320ms_cubic-bezier(0.32,1.35,0.45,1)_180ms]'
            : 'max-w-9.5 -translate-y-[calc(100%+1.5rem)] scale-75 gap-0 px-2.5 opacity-0 motion-safe:[transition:max-width_260ms_cubic-bezier(0.4,0,0.2,1)_0ms,padding_260ms_cubic-bezier(0.4,0,0.2,1)_0ms,gap_260ms_cubic-bezier(0.4,0,0.2,1)_0ms,translate_260ms_cubic-bezier(0.4,0,1,1)_200ms,scale_260ms_cubic-bezier(0.4,0,1,1)_200ms,opacity_150ms_ease-in_300ms]',
        )}
      >
        <LoaderCircleIcon
          aria-hidden="true"
          className="size-4 shrink-0 animate-spin text-primary motion-reduce:animate-none"
        />
        <span
          className={cn(
            'whitespace-nowrap transition-opacity motion-reduce:transition-none',
            showIsland ? 'opacity-100 delay-220 duration-200' : 'opacity-0 delay-0 duration-120',
          )}
        >
          Memuat halaman...
        </span>
      </div>
    </div>
  )
}
