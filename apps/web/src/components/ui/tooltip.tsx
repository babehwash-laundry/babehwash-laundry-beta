import {
  cloneElement,
  Fragment,
  isValidElement,
  useCallback,
  useEffect,
  useId,
  useLayoutEffect,
  useRef,
  useState,
  useSyncExternalStore,
  type FocusEvent,
  type HTMLAttributes,
  type MouseEvent,
  type PointerEvent,
  type ReactElement,
  type ReactNode,
  type Ref,
} from 'react'
import { createPortal } from 'react-dom'
import { cn } from '@/lib/utils'

export type TooltipSide = 'top' | 'bottom' | 'left' | 'right'
export type TooltipAlign = 'start' | 'center' | 'end'

const useIsomorphicLayoutEffect = typeof window !== 'undefined' ? useLayoutEffect : useEffect
const emptySubscribe = () => () => {}

function useIsClient(): boolean {
  return useSyncExternalStore(
    emptySubscribe,
    () => true,
    () => false,
  )
}

const VIEWPORT_PADDING = 8

function computeTooltipPosition(
  triggerRect: DOMRect,
  contentWidth: number,
  contentHeight: number,
  preferredSide: TooltipSide,
  align: TooltipAlign,
  sideOffset: number,
  lockedSide: TooltipSide | null,
): { top: number; left: number; resolvedSide: TooltipSide } {
  const vw = window.innerWidth
  const vh = window.innerHeight

  let resolvedSide = lockedSide ?? preferredSide
  if (!lockedSide) {
    if (
      preferredSide === 'top' &&
      triggerRect.top - sideOffset - contentHeight < VIEWPORT_PADDING &&
      triggerRect.bottom + sideOffset + contentHeight <= vh - VIEWPORT_PADDING
    ) {
      resolvedSide = 'bottom'
    } else if (
      preferredSide === 'bottom' &&
      triggerRect.bottom + sideOffset + contentHeight > vh - VIEWPORT_PADDING &&
      triggerRect.top - sideOffset - contentHeight >= VIEWPORT_PADDING
    ) {
      resolvedSide = 'top'
    } else if (
      preferredSide === 'right' &&
      triggerRect.right + sideOffset + contentWidth > vw - VIEWPORT_PADDING &&
      triggerRect.left - sideOffset - contentWidth >= VIEWPORT_PADDING
    ) {
      resolvedSide = 'left'
    } else if (
      preferredSide === 'left' &&
      triggerRect.left - sideOffset - contentWidth < VIEWPORT_PADDING &&
      triggerRect.right + sideOffset + contentWidth <= vw - VIEWPORT_PADDING
    ) {
      resolvedSide = 'right'
    }
  }

  let top = 0
  let left = 0

  if (resolvedSide === 'top' || resolvedSide === 'bottom') {
    top =
      resolvedSide === 'top'
        ? triggerRect.top - contentHeight - sideOffset
        : triggerRect.bottom + sideOffset

    if (align === 'start') {
      left = triggerRect.left
    } else if (align === 'end') {
      left = triggerRect.right - contentWidth
    } else {
      left = triggerRect.left + triggerRect.width / 2 - contentWidth / 2
    }
  } else {
    left =
      resolvedSide === 'right'
        ? triggerRect.right + sideOffset
        : triggerRect.left - contentWidth - sideOffset

    if (align === 'start') {
      top = triggerRect.top
    } else if (align === 'end') {
      top = triggerRect.bottom - contentHeight
    } else {
      top = triggerRect.top + triggerRect.height / 2 - contentHeight / 2
    }
  }

  const maxLeft = Math.max(VIEWPORT_PADDING, vw - contentWidth - VIEWPORT_PADDING)
  const maxTop = Math.max(VIEWPORT_PADDING, vh - contentHeight - VIEWPORT_PADDING)

  left = Math.min(Math.max(VIEWPORT_PADDING, left), maxLeft)
  top = Math.min(Math.max(VIEWPORT_PADDING, top), maxTop)

  return { top, left, resolvedSide }
}

type TriggerChildProps = {
  ref?: Ref<HTMLElement>
  onMouseEnter?: (event: MouseEvent<HTMLElement>) => void
  onMouseLeave?: (event: MouseEvent<HTMLElement>) => void
  onFocus?: (event: FocusEvent<HTMLElement>) => void
  onBlur?: (event: FocusEvent<HTMLElement>) => void
  onPointerDown?: (event: PointerEvent<HTMLElement>) => void
  onClick?: (event: MouseEvent<HTMLElement>) => void
  'aria-describedby'?: string
}

export type TooltipProps = {
  content: ReactNode
  children: ReactNode
  side?: TooltipSide
  align?: TooltipAlign
  sideOffset?: number
  delayDuration?: number
  disabled?: boolean
  open?: boolean
  defaultOpen?: boolean
  onOpenChange?: (open: boolean) => void
  className?: string
}

export function Tooltip({
  content,
  children,
  side = 'top',
  align = 'center',
  sideOffset = 8,
  delayDuration = 100,
  disabled = false,
  open: controlledOpen,
  defaultOpen = false,
  onOpenChange,
  className,
}: TooltipProps) {
  const [uncontrolledOpen, setUncontrolledOpen] = useState(defaultOpen)
  const mounted = useIsClient()
  const tooltipId = useId()

  const triggerRef = useRef<HTMLElement | null>(null)
  const positionRef = useRef<HTMLDivElement | null>(null)
  const hoverTimerRef = useRef<number | null>(null)
  const pointerDownRef = useRef(false)
  const lockedSideRef = useRef<TooltipSide | null>(null)

  const [coords, setCoords] = useState<{
    top: number
    left: number
    resolvedSide: TooltipSide
  } | null>(null)

  const hasContent =
    !disabled && content !== null && content !== undefined && content !== false && content !== ''
  const isControlled = controlledOpen !== undefined
  const open = hasContent && (isControlled ? controlledOpen : uncontrolledOpen)

  const setOpen = useCallback(
    (nextOpen: boolean) => {
      if (!isControlled) {
        setUncontrolledOpen(nextOpen)
      }
      onOpenChange?.(nextOpen)
    },
    [isControlled, onOpenChange],
  )

  const clearHoverTimer = useCallback(() => {
    if (hoverTimerRef.current !== null && typeof window !== 'undefined') {
      window.clearTimeout(hoverTimerRef.current)
      hoverTimerRef.current = null
    }
  }, [])

  useEffect(() => clearHoverTimer, [clearHoverTimer])

  const updatePosition = useCallback(() => {
    if (typeof window === 'undefined') return
    const triggerEl = triggerRef.current
    const positionEl = positionRef.current
    if (!triggerEl || !positionEl) return

    const triggerRect = triggerEl.getBoundingClientRect()
    const contentWidth = positionEl.offsetWidth
    const contentHeight = positionEl.offsetHeight

    const next = computeTooltipPosition(
      triggerRect,
      contentWidth,
      contentHeight,
      side,
      align,
      sideOffset,
      lockedSideRef.current,
    )
    if (!lockedSideRef.current) {
      lockedSideRef.current = next.resolvedSide
    }

    setCoords((prev) =>
      prev &&
      prev.top === next.top &&
      prev.left === next.left &&
      prev.resolvedSide === next.resolvedSide
        ? prev
        : next,
    )
  }, [align, side, sideOffset])

  useIsomorphicLayoutEffect(() => {
    if (!open || !mounted) {
      lockedSideRef.current = null
      setCoords(null)
      return
    }

    lockedSideRef.current = null
    updatePosition()

    const resizeObserver =
      typeof ResizeObserver !== 'undefined' ? new ResizeObserver(() => updatePosition()) : null
    if (resizeObserver) {
      if (triggerRef.current) resizeObserver.observe(triggerRef.current)
      if (positionRef.current) resizeObserver.observe(positionRef.current)
    }

    window.addEventListener('resize', updatePosition)
    window.addEventListener('scroll', updatePosition, true)
    return () => {
      resizeObserver?.disconnect()
      window.removeEventListener('resize', updatePosition)
      window.removeEventListener('scroll', updatePosition, true)
    }
  }, [open, mounted, updatePosition])

  useEffect(() => {
    if (!open || typeof document === 'undefined') return

    const closeTooltipOnEscape = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.stopPropagation()
        clearHoverTimer()
        setOpen(false)
      }
    }

    document.addEventListener('keydown', closeTooltipOnEscape, true)
    return () => {
      document.removeEventListener('keydown', closeTooltipOnEscape, true)
    }
  }, [clearHoverTimer, open, setOpen])

  if (!hasContent) {
    return <>{children}</>
  }

  const openTooltipOnMouseEnter = (event: MouseEvent<HTMLElement>) => {
    if (!triggerRef.current && event.currentTarget instanceof HTMLElement) {
      triggerRef.current = event.currentTarget
    }
    clearHoverTimer()
    if (delayDuration <= 0 || typeof window === 'undefined') {
      setOpen(true)
      return
    }
    hoverTimerRef.current = window.setTimeout(() => {
      hoverTimerRef.current = null
      setOpen(true)
    }, delayDuration)
  }

  const closeTooltipOnMouseLeave = () => {
    clearHoverTimer()
    setOpen(false)
  }

  const closeTooltipOnPointerDown = () => {
    pointerDownRef.current = true
    clearHoverTimer()
    setOpen(false)
    if (typeof window !== 'undefined') {
      window.setTimeout(() => {
        pointerDownRef.current = false
      }, 0)
    }
  }

  const closeTooltipOnClick = () => {
    clearHoverTimer()
    setOpen(false)
  }

  const openTooltipOnFocus = (event: FocusEvent<HTMLElement>) => {
    if (!triggerRef.current && event.currentTarget instanceof HTMLElement) {
      triggerRef.current = event.currentTarget
    }
    if (pointerDownRef.current) {
      pointerDownRef.current = false
      return
    }
    clearHoverTimer()
    setOpen(true)
  }

  const closeTooltipOnBlur = () => {
    pointerDownRef.current = false
    clearHoverTimer()
    setOpen(false)
  }

  let triggerNode: ReactNode
  if (isValidElement<TriggerChildProps>(children) && children.type !== Fragment) {
    const childProps = children.props
    const mergedDescribedBy = open
      ? [childProps['aria-describedby'], tooltipId].filter(Boolean).join(' ')
      : childProps['aria-describedby']

    triggerNode = (
      <span
        ref={triggerRef}
        className="inline-flex max-w-full min-w-0 cursor-pointer items-center"
        onMouseEnter={openTooltipOnMouseEnter}
        onMouseLeave={closeTooltipOnMouseLeave}
        onPointerDown={closeTooltipOnPointerDown}
        onClick={closeTooltipOnClick}
        onFocus={openTooltipOnFocus}
        onBlur={closeTooltipOnBlur}
      >
        {cloneElement(children as ReactElement<TriggerChildProps>, {
          'aria-describedby': mergedDescribedBy,
        })}
      </span>
    )
  } else {
    triggerNode = (
      <span
        ref={triggerRef}
        tabIndex={0}
        aria-describedby={open ? tooltipId : undefined}
        className="inline-flex max-w-full min-w-0 cursor-pointer items-center"
        onMouseEnter={openTooltipOnMouseEnter}
        onMouseLeave={closeTooltipOnMouseLeave}
        onPointerDown={closeTooltipOnPointerDown}
        onClick={closeTooltipOnClick}
        onFocus={openTooltipOnFocus}
        onBlur={closeTooltipOnBlur}
      >
        {children}
      </span>
    )
  }

  const resolvedSide = coords?.resolvedSide ?? side
  const tooltipLayerStyle = mounted
    ? {
        position: 'fixed' as const,
        top: coords?.top ?? -9999,
        left: coords?.left ?? -9999,
        visibility: (coords ? 'visible' : 'hidden') as 'visible' | 'hidden',
      }
    : undefined

  const tooltipLayer = open ? (
    <div
      ref={positionRef}
      data-slot="tooltip-positioner"
      className={cn('pointer-events-none z-70', !mounted && 'sr-only')}
      style={tooltipLayerStyle}
    >
      <div
        id={tooltipId}
        role="tooltip"
        data-slot="tooltip-content"
        data-side={resolvedSide}
        data-align={align}
        data-state="open"
        className={cn(
          'max-w-xs animate-in rounded-xl border border-border bg-popover px-3 py-1.5 text-sm leading-5 font-medium break-words text-popover-foreground shadow-md duration-150 fade-in-0 motion-reduce:animate-none',
          className,
        )}
      >
        {content}
      </div>
    </div>
  ) : null

  const renderedTooltip =
    mounted && typeof document !== 'undefined' && tooltipLayer
      ? createPortal(tooltipLayer, document.body)
      : tooltipLayer

  return (
    <>
      {triggerNode}
      {renderedTooltip}
    </>
  )
}

const lineClampClasses = {
  1: 'line-clamp-1',
  2: 'line-clamp-2',
  3: 'line-clamp-3',
} as const

export type TruncatedTextProps = Omit<HTMLAttributes<HTMLElement>, 'children'> & {
  text?: string
  children?: ReactNode
  lines?: 1 | 2 | 3
  tooltipContent?: ReactNode
  alwaysShowTooltip?: boolean
  side?: TooltipSide
  align?: TooltipAlign
  as?: 'span' | 'p' | 'div'
}

export function TruncatedText({
  text,
  children,
  lines = 2,
  tooltipContent,
  alwaysShowTooltip = false,
  side = 'top',
  align = 'center',
  as: Component = 'span',
  className,
  tabIndex,
  onMouseEnter,
  onFocus,
  ...props
}: TruncatedTextProps) {
  const textRef = useRef<HTMLElement | null>(null)
  const [isOverflowing, setIsOverflowing] = useState(false)

  const displayContent = text ?? children
  const resolvedTooltip =
    tooltipContent ??
    (text !== undefined
      ? text
      : typeof children === 'string' || typeof children === 'number'
        ? String(children)
        : undefined)

  const checkOverflow = useCallback(() => {
    const el = textRef.current
    if (!el) return
    const nextOverflowing =
      el.scrollHeight > el.clientHeight + 1 || el.scrollWidth > el.clientWidth + 1
    setIsOverflowing((prev) => (prev === nextOverflowing ? prev : nextOverflowing))
  }, [])

  useIsomorphicLayoutEffect(() => {
    checkOverflow()
    const el = textRef.current
    if (!el || typeof ResizeObserver === 'undefined') return

    const observer = new ResizeObserver(() => checkOverflow())
    observer.observe(el)
    return () => observer.disconnect()
  }, [checkOverflow, displayContent, lines, className])

  const tooltipEnabled = Boolean(resolvedTooltip) && (alwaysShowTooltip || isOverflowing)

  const node = (
    <Component
      ref={textRef as Ref<never>}
      data-slot="truncated-text"
      tabIndex={tabIndex ?? (tooltipEnabled ? 0 : undefined)}
      className={cn(
        'min-w-0 break-words',
        lineClampClasses[lines],
        tooltipEnabled &&
          'focus-visible:rounded-sm focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none',
        className,
      )}
      onMouseEnter={(event: MouseEvent<HTMLElement>) => {
        checkOverflow()
        onMouseEnter?.(event)
      }}
      onFocus={(event: FocusEvent<HTMLElement>) => {
        checkOverflow()
        onFocus?.(event)
      }}
      {...props}
    >
      {displayContent}
    </Component>
  )

  return (
    <Tooltip content={resolvedTooltip} disabled={!tooltipEnabled} side={side} align={align}>
      {node}
    </Tooltip>
  )
}
