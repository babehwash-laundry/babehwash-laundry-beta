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

function alignAxis(
  align: TooltipAlign,
  start: number,
  end: number,
  triggerSize: number,
  contentSize: number,
): number {
  if (align === 'start') return start
  if (align === 'end') return end - contentSize
  return start + triggerSize / 2 - contentSize / 2
}

function resolveTooltipSide(
  triggerRect: DOMRect,
  contentWidth: number,
  contentHeight: number,
  preferredSide: TooltipSide,
  sideOffset: number,
  vw: number,
  vh: number,
): TooltipSide {
  if (
    preferredSide === 'top' &&
    triggerRect.top - sideOffset - contentHeight < VIEWPORT_PADDING &&
    triggerRect.bottom + sideOffset + contentHeight <= vh - VIEWPORT_PADDING
  ) {
    return 'bottom'
  }
  if (
    preferredSide === 'bottom' &&
    triggerRect.bottom + sideOffset + contentHeight > vh - VIEWPORT_PADDING &&
    triggerRect.top - sideOffset - contentHeight >= VIEWPORT_PADDING
  ) {
    return 'top'
  }
  if (
    preferredSide === 'right' &&
    triggerRect.right + sideOffset + contentWidth > vw - VIEWPORT_PADDING &&
    triggerRect.left - sideOffset - contentWidth >= VIEWPORT_PADDING
  ) {
    return 'left'
  }
  if (
    preferredSide === 'left' &&
    triggerRect.left - sideOffset - contentWidth < VIEWPORT_PADDING &&
    triggerRect.right + sideOffset + contentWidth <= vw - VIEWPORT_PADDING
  ) {
    return 'right'
  }
  return preferredSide
}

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

  const resolvedSide =
    lockedSide ??
    resolveTooltipSide(triggerRect, contentWidth, contentHeight, preferredSide, sideOffset, vw, vh)

  let top: number
  let left: number
  if (resolvedSide === 'top' || resolvedSide === 'bottom') {
    top =
      resolvedSide === 'top'
        ? triggerRect.top - contentHeight - sideOffset
        : triggerRect.bottom + sideOffset
    left = alignAxis(align, triggerRect.left, triggerRect.right, triggerRect.width, contentWidth)
  } else {
    left =
      resolvedSide === 'right'
        ? triggerRect.right + sideOffset
        : triggerRect.left - contentWidth - sideOffset
    top = alignAxis(align, triggerRect.top, triggerRect.bottom, triggerRect.height, contentHeight)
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

type TriggerHandlers = {
  onMouseEnter: (event: MouseEvent<HTMLElement>) => void
  onMouseLeave: () => void
  onPointerDown: () => void
  onClick: () => void
  onFocus: (event: FocusEvent<HTMLElement>) => void
  onBlur: () => void
}

function TooltipTrigger({
  children,
  open,
  tooltipId,
  ref,
  handlers,
}: {
  children: ReactNode
  open: boolean
  tooltipId: string
  ref: Ref<HTMLElement>
  handlers: TriggerHandlers
}): ReactNode {
  const triggerClassName = 'inline-flex max-w-full min-w-0 cursor-pointer items-center'
  if (isValidElement<TriggerChildProps>(children) && children.type !== Fragment) {
    const childProps = children.props
    const mergedDescribedBy = open
      ? [childProps['aria-describedby'], tooltipId].filter(Boolean).join(' ')
      : childProps['aria-describedby']

    return (
      <span ref={ref} className={triggerClassName} {...handlers}>
        {cloneElement(children as ReactElement<TriggerChildProps>, {
          'aria-describedby': mergedDescribedBy,
        })}
      </span>
    )
  }
  return (
    <span
      ref={ref}
      tabIndex={0}
      aria-describedby={open ? tooltipId : undefined}
      className={triggerClassName}
      {...handlers}
    >
      {children}
    </span>
  )
}

function isRenderableContent(content: ReactNode): boolean {
  return content !== null && content !== undefined && content !== false && content !== ''
}

function useCloseOnEscape(
  open: boolean,
  clearHoverTimer: () => void,
  setOpen: (o: boolean) => void,
) {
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

type TooltipCoords = { top: number; left: number; resolvedSide: TooltipSide }

function useTooltipPosition({
  open,
  mounted,
  side,
  align,
  sideOffset,
}: {
  open: boolean
  mounted: boolean
  side: TooltipSide
  align: TooltipAlign
  sideOffset: number
}) {
  const triggerRef = useRef<HTMLElement | null>(null)
  const positionRef = useRef<HTMLDivElement | null>(null)
  const lockedSideRef = useRef<TooltipSide | null>(null)
  const [coords, setCoords] = useState<TooltipCoords | null>(null)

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

  return { coords, positionRef, triggerRef }
}

function prefersReducedMotion(): boolean {
  return (
    typeof window !== 'undefined' &&
    typeof window.matchMedia === 'function' &&
    window.matchMedia('(prefers-reduced-motion: reduce)').matches
  )
}

function TooltipLayer({
  ref,
  id,
  mounted,
  coords,
  side,
  align,
  closing,
  onAnimationEnd,
  className,
  children,
}: {
  ref: Ref<HTMLDivElement>
  id: string
  mounted: boolean
  coords: TooltipCoords | null
  side: TooltipSide
  align: TooltipAlign
  closing: boolean
  onAnimationEnd: () => void
  className?: string
  children: ReactNode
}) {
  const style = mounted
    ? {
        position: 'fixed' as const,
        top: coords?.top ?? -9999,
        left: coords?.left ?? -9999,
        visibility: (coords ? 'visible' : 'hidden') as 'visible' | 'hidden',
      }
    : undefined
  const state = closing ? 'closed' : 'open'

  const layer = (
    <div
      ref={ref}
      data-slot="tooltip-positioner"
      className={cn('pointer-events-none z-70', !mounted && 'sr-only')}
      style={style}
    >
      <div
        id={id}
        role="tooltip"
        data-slot="tooltip-content"
        data-side={coords?.resolvedSide ?? side}
        data-align={align}
        data-state={state}
        data-open={state === 'open' ? '' : undefined}
        data-closed={state === 'closed' ? '' : undefined}
        onAnimationEnd={(event) => {
          if (event.target !== event.currentTarget) return
          if (closing) onAnimationEnd()
        }}
        className={cn(
          'max-w-xs origin-(--transform-origin) rounded-xl border border-border bg-popover px-3 py-1.5 text-sm leading-5 font-medium break-words text-popover-foreground shadow-md duration-100 data-[side=bottom]:slide-in-from-top-2 data-[side=inline-end]:slide-in-from-left-2 data-[side=inline-start]:slide-in-from-right-2 data-[side=left]:slide-in-from-right-2 data-[side=right]:slide-in-from-left-2 data-[side=top]:slide-in-from-bottom-2 data-open:animate-in data-open:fade-in-0 data-open:zoom-in-95 data-closed:animate-out data-closed:fade-out-0 data-closed:zoom-out-95',
          className,
        )}
      >
        {children}
      </div>
    </div>
  )

  return mounted && typeof document !== 'undefined' ? createPortal(layer, document.body) : layer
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

  const hoverTimerRef = useRef<number | null>(null)
  const pointerDownRef = useRef(false)

  const hasContent = !disabled && isRenderableContent(content)
  const isControlled = controlledOpen !== undefined
  const open = hasContent && (isControlled ? controlledOpen : uncontrolledOpen)
  const [closing, setClosing] = useState(false)
  const [prevOpen, setPrevOpen] = useState(open)

  if (open !== prevOpen) {
    setPrevOpen(open)
    if (open) {
      setClosing(false)
    } else if (mounted && hasContent && !prefersReducedMotion()) {
      setClosing(true)
    } else {
      setClosing(false)
    }
  }

  const finishClosing = useCallback(() => {
    setClosing(false)
  }, [])

  useEffect(() => {
    if (!closing || typeof window === 'undefined') return
    const timer = window.setTimeout(() => {
      setClosing(false)
    }, 100)
    return () => window.clearTimeout(timer)
  }, [closing])

  const shouldRenderTooltip = open || (mounted && closing)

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

  const { coords, positionRef, triggerRef } = useTooltipPosition({
    open: shouldRenderTooltip,
    mounted,
    side,
    align,
    sideOffset,
  })

  useCloseOnEscape(open, clearHoverTimer, setOpen)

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

  const triggerNode = (
    <TooltipTrigger
      open={open}
      tooltipId={tooltipId}
      ref={triggerRef}
      handlers={{
        onMouseEnter: openTooltipOnMouseEnter,
        onMouseLeave: closeTooltipOnMouseLeave,
        onPointerDown: closeTooltipOnPointerDown,
        onClick: closeTooltipOnClick,
        onFocus: openTooltipOnFocus,
        onBlur: closeTooltipOnBlur,
      }}
    >
      {children}
    </TooltipTrigger>
  )

  const renderedTooltip = shouldRenderTooltip ? (
    <TooltipLayer
      ref={positionRef}
      id={tooltipId}
      mounted={mounted}
      coords={coords}
      side={side}
      align={align}
      closing={closing}
      onAnimationEnd={finishClosing}
      className={className}
    >
      {content}
    </TooltipLayer>
  ) : null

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
