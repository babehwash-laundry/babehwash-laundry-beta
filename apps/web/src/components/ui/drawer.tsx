import { Drawer as DrawerPrimitive } from '@base-ui/react/drawer'
import { XIcon } from 'lucide-react'
import {
  createContext,
  useContext,
  useEffect,
  useId,
  useRef,
  useState,
  useSyncExternalStore,
  type HTMLAttributes,
  type PointerEvent as ReactPointerEvent,
  type ReactNode,
  type Ref,
  type RefObject,
} from 'react'
import { Button } from '@/components/ui/button'
import { useIsMobile } from '@/hooks/use-mobile'
import { cn } from '@/lib/utils'

const emptySubscribe = () => () => {}

function useIsClient(): boolean {
  return useSyncExternalStore(
    emptySubscribe,
    () => true,
    () => false,
  )
}

export type DrawerSide = 'responsive' | 'right' | 'bottom'
export type FormDrawerSize = 'sm' | 'md' | 'lg' | 'xl'

type DrawerContextValue = {
  ssrOpen: boolean
  swipeDirection: 'up' | 'down' | 'left' | 'right'
  nested: boolean
}

const DrawerContext = createContext<DrawerContextValue | null>(null)
const DrawerViewportPresenceContext = createContext(false)

const DRAWER_RIGHT_SIZE_CLASS: Record<FormDrawerSize, string> = {
  sm: 'max-w-sm',
  md: 'max-w-lg',
  lg: 'max-w-xl',
  xl: 'max-w-2xl',
}

const DRAWER_RESPONSIVE_SIZE_CLASS: Record<FormDrawerSize, string> = {
  sm: 'md:max-w-sm',
  md: 'md:max-w-lg',
  lg: 'md:max-w-xl',
  xl: 'md:max-w-2xl',
}

const BACKDROP_BASE_CLASS =
  'fixed inset-0 z-50 bg-black/45 opacity-[max(var(--drawer-overlay-min-opacity,0),calc(1-var(--drawer-swipe-progress,0)))] transition-opacity duration-450 ease-[cubic-bezier(0.32,0.72,0,1)] data-ending-style:pointer-events-none data-ending-style:opacity-0 data-ending-style:duration-[calc(var(--drawer-swipe-strength)*400ms)] data-snap-points:[--drawer-overlay-min-opacity:0.5] data-starting-style:opacity-0 data-swiping:duration-0 dark:bg-black/65'

const VIEWPORT_BASE_CLASS = 'fixed inset-0 z-50 flex'

function getViewportSideClass(side: DrawerSide): string {
  if (side === 'right') return 'items-stretch justify-end'
  if (side === 'bottom') return 'items-end justify-center'
  return 'items-end justify-center md:items-stretch md:justify-end'
}

function getPopupSideClass(side: DrawerSide, size: FormDrawerSize): string {
  if (side === 'right') {
    return cn(
      'inset-y-0 right-0 h-full w-full origin-right border-l border-border',
      DRAWER_RIGHT_SIZE_CLASS[size],
      'shadow-[0_24px_56px_rgba(14,15,12,0.18)]',
      '[--closed-transform:translate3d(calc(100%+var(--drawer-inset,0px)+2px),0,0)]',
      '[--translate-x:calc(var(--drawer-swipe-movement-x,0px)-var(--stack-peek-offset)-(var(--stack-shrink)*100%))]',
      '[--translate-y:0px]',
    )
  }

  if (side === 'bottom') {
    return cn(
      'inset-x-0 bottom-0 max-h-[90svh] w-full origin-bottom rounded-t-2xl border-t border-border',
      'shadow-[0_-12px_36px_rgba(14,15,12,0.14)]',
      '[--closed-transform:translate3d(0,calc(100%+var(--drawer-inset,0px)+2px),0)]',
      '[--translate-x:0px]',
      '[--translate-y:calc(var(--drawer-snap-point-offset,0px)+var(--drawer-swipe-movement-y,0px)-var(--stack-peek-offset)-(var(--stack-shrink)*var(--stack-height)))]',
    )
  }

  return cn(
    'inset-x-0 bottom-0 max-h-[90svh] w-full origin-bottom rounded-t-2xl border-t border-border',
    'md:inset-x-auto md:inset-y-0 md:right-0 md:h-full md:max-h-none md:origin-right md:rounded-none md:border-t-0 md:border-l',
    DRAWER_RESPONSIVE_SIZE_CLASS[size],
    'shadow-[0_-12px_36px_rgba(14,15,12,0.14)] md:shadow-[0_24px_56px_rgba(14,15,12,0.18)]',
    'max-md:[--closed-transform:translate3d(0,calc(100%+var(--drawer-inset,0px)+2px),0)]',
    'max-md:[--translate-x:0px]',
    'max-md:[--translate-y:calc(var(--drawer-snap-point-offset,0px)+var(--drawer-swipe-movement-y,0px)-var(--stack-peek-offset)-(var(--stack-shrink)*var(--stack-height)))]',
    'md:[--closed-transform:translate3d(calc(100%+var(--drawer-inset,0px)+2px),0,0)]',
    'md:[--translate-x:calc(var(--drawer-swipe-movement-x,0px)-var(--stack-peek-offset)-(var(--stack-shrink)*100%))]',
    'md:[--translate-y:0px]',
  )
}

const POPUP_SHARED_CLASS =
  'relative flex flex-col overflow-hidden bg-card text-card-foreground outline-none [--peek:1rem] [--stack-height:var(--drawer-frontmost-height,var(--drawer-height,0px))] [--stack-peek-offset:max(0px,calc((var(--nested-drawers,0)-var(--stack-progress))*var(--peek)))] [--stack-progress:clamp(0,var(--drawer-swipe-progress,0),1)] [--stack-scale-base:max(0,calc(1-(var(--nested-drawers,0)*var(--stack-step))))] [--stack-scale:clamp(0,calc(var(--stack-scale-base)+(var(--stack-step)*var(--stack-progress))),1)] [--stack-shrink:calc(1-var(--stack-scale))] [--stack-step:0.05] transform-[translate3d(var(--translate-x,0px),var(--translate-y,0px),0)_scale(var(--stack-scale))] transition-[transform,height,opacity,filter] duration-450 ease-[cubic-bezier(0.22,1,0.36,1)] will-change-transform data-starting-style:transform-(--closed-transform) data-ending-style:transform-(--closed-transform) data-ending-style:opacity-[0.9999] data-ending-style:duration-[calc(var(--drawer-swipe-strength)*400ms)] data-nested-drawer-swiping:duration-0 data-ending-style:data-nested-drawer-swiping:duration-[calc(var(--drawer-swipe-strength)*400ms)] data-swiping:duration-0 data-ending-style:data-swiping:duration-[calc(var(--drawer-swipe-strength)*400ms)] after:pointer-events-none after:absolute after:inset-0 after:bg-foreground/0 after:transition-colors after:duration-200 data-nested-drawer-open:after:bg-foreground/8'

const NESTED_POPUP_CLASS = 'data-[nested]:shadow-[0_24px_56px_rgba(14,15,12,0.22)]'

export type DrawerProviderProps = DrawerPrimitive.Provider.Props

export function DrawerProvider(props: DrawerProviderProps) {
  return <DrawerPrimitive.Provider {...props} />
}

export type DrawerProps<Payload = unknown> = DrawerPrimitive.Root.Props<Payload>

export function Drawer<Payload = unknown>({
  open,
  defaultOpen = false,
  swipeDirection = 'down',
  children,
  ...props
}: DrawerProps<Payload>) {
  const parentDrawer = useContext(DrawerContext)
  const ssrOpen = open ?? defaultOpen

  return (
    <DrawerContext.Provider
      value={{
        ssrOpen,
        swipeDirection,
        nested: parentDrawer !== null,
      }}
    >
      <DrawerPrimitive.Root
        open={open}
        defaultOpen={defaultOpen}
        swipeDirection={swipeDirection}
        {...props}
      >
        {children}
      </DrawerPrimitive.Root>
    </DrawerContext.Provider>
  )
}

export type DrawerPortalProps = DrawerPrimitive.Portal.Props

export function DrawerPortal({ ...props }: DrawerPortalProps) {
  return <DrawerPrimitive.Portal data-slot="drawer-portal" {...props} />
}

export type DrawerBackdropProps = DrawerPrimitive.Backdrop.Props

export function DrawerBackdrop({ className, ...props }: DrawerBackdropProps) {
  return (
    <DrawerPrimitive.Backdrop
      data-slot="drawer-overlay"
      className={cn(BACKDROP_BASE_CLASS, className)}
      {...props}
    />
  )
}

export const DrawerOverlay = DrawerBackdrop

export type DrawerViewportProps = DrawerPrimitive.Viewport.Props & {
  side?: DrawerSide
}

export function DrawerViewport({
  side = 'responsive',
  className,
  children,
  ...props
}: DrawerViewportProps) {
  return (
    <DrawerViewportPresenceContext.Provider value>
      <DrawerPrimitive.Viewport
        data-slot="drawer-viewport"
        data-side={side}
        className={cn(VIEWPORT_BASE_CLASS, getViewportSideClass(side), className)}
        {...props}
      >
        {children}
      </DrawerPrimitive.Viewport>
    </DrawerViewportPresenceContext.Provider>
  )
}

export type DrawerTriggerProps<Payload = unknown> = DrawerPrimitive.Trigger.Props<Payload> & {
  ref?: Ref<HTMLElement>
}

export function DrawerTrigger<Payload = unknown>({
  className,
  ...props
}: DrawerTriggerProps<Payload>) {
  return (
    <DrawerPrimitive.Trigger
      data-slot="drawer-trigger"
      className={cn('cursor-pointer disabled:cursor-not-allowed disabled:opacity-50', className)}
      {...props}
    />
  )
}

export type DrawerCloseProps = DrawerPrimitive.Close.Props & {
  ref?: Ref<HTMLButtonElement>
}

export function DrawerClose({ className, ...props }: DrawerCloseProps) {
  return (
    <DrawerPrimitive.Close
      data-slot="drawer-close"
      className={cn('cursor-pointer disabled:cursor-not-allowed disabled:opacity-50', className)}
      {...props}
    />
  )
}

export type DrawerSwipeAreaProps = DrawerPrimitive.SwipeArea.Props

export function DrawerSwipeArea({ className, ...props }: DrawerSwipeAreaProps) {
  return (
    <DrawerPrimitive.SwipeArea
      data-slot="drawer-swipe-area"
      className={cn('touch-none', className)}
      {...props}
    />
  )
}

export type DrawerIndentProps = DrawerPrimitive.Indent.Props

export function DrawerIndent({ className, ...props }: DrawerIndentProps) {
  return (
    <DrawerPrimitive.Indent
      data-slot="drawer-indent"
      className={cn(
        'origin-top transition-[transform,scale,border-radius] duration-450 ease-[cubic-bezier(0.22,1,0.36,1)] data-active:scale-[0.98] data-active:rounded-xl',
        className,
      )}
      {...props}
    />
  )
}

export type DrawerIndentBackgroundProps = DrawerPrimitive.IndentBackground.Props

export function DrawerIndentBackground({ className, ...props }: DrawerIndentBackgroundProps) {
  return (
    <DrawerPrimitive.IndentBackground
      data-slot="drawer-indent-background"
      className={cn('bg-foreground/95', className)}
      {...props}
    />
  )
}

export type DrawerSwipeHandleProps = HTMLAttributes<HTMLDivElement> & {
  /** Called when the user taps the handle (without dragging) or activates the sr-only dismiss button. */
  onDismiss?: () => void
  /** Accessible label for keyboard and screen-reader dismissal. */
  dismissLabel?: string
  ref?: Ref<HTMLDivElement>
}

/**
 * Tactile 44px-tall grab strip for bottom drawers.
 * Kept as a non-button wrapper so Base UI's swipe-to-dismiss gesture works when dragging
 * directly on the handle pill (Base UI ignores native `<button>` and `[role="button"]` starts).
 */
export function DrawerSwipeHandle({
  className,
  onDismiss,
  dismissLabel = 'Tutup panel',
  onPointerDown,
  onClick,
  ref,
  ...props
}: DrawerSwipeHandleProps) {
  const drawerContext = useContext(DrawerContext)
  const pointerStartRef = useRef<{ x: number; y: number; pointerId: number } | null>(null)
  const cleanupPointerRef = useRef<(() => void) | null>(null)
  const closeButtonRef = useRef<HTMLButtonElement>(null)

  useEffect(() => {
    return () => {
      cleanupPointerRef.current?.()
    }
  }, [])

  const triggerDismiss = () => {
    if (onDismiss) {
      onDismiss()
    } else {
      closeButtonRef.current?.click()
    }
  }

  const handlePointerDown = (event: ReactPointerEvent<HTMLDivElement>) => {
    onPointerDown?.(event)
    if (event.defaultPrevented) return
    if (event.pointerType === 'mouse' && event.button !== 0) return
    if (event.target instanceof Element && event.target.closest('button')) return

    cleanupPointerRef.current?.()

    const start = { x: event.clientX, y: event.clientY, pointerId: event.pointerId }
    pointerStartRef.current = start

    const ownerWin = event.currentTarget.ownerDocument.defaultView
    if (!ownerWin) return

    const cleanup = () => {
      ownerWin.removeEventListener('pointerup', onPointerUp, true)
      ownerWin.removeEventListener('pointercancel', onPointerCancel, true)
      cleanupPointerRef.current = null
    }

    const onPointerCancel = (cancelEvent: PointerEvent) => {
      if (cancelEvent.pointerId !== start.pointerId) return
      pointerStartRef.current = null
      cleanup()
    }

    // Listen in capture phase on window because Base UI's swipe hook calls setPointerCapture
    // on Drawer.Viewport, which redirects pointerup and synthesized click away from this handle.
    const onPointerUp = (upEvent: PointerEvent) => {
      if (upEvent.pointerId !== start.pointerId) return
      cleanup()
      if (!pointerStartRef.current) return
      pointerStartRef.current = null
      if (upEvent.defaultPrevented) return
      const moved = Math.hypot(upEvent.clientX - start.x, upEvent.clientY - start.y)
      if (moved <= 8) {
        triggerDismiss()
      }
    }

    ownerWin.addEventListener('pointerup', onPointerUp, true)
    ownerWin.addEventListener('pointercancel', onPointerCancel, true)
    cleanupPointerRef.current = cleanup
  }

  const handleClick = (event: React.MouseEvent<HTMLDivElement>) => {
    onClick?.(event)
    if (event.defaultPrevented) return

    // Keyboard activation or environments where pointerup was not dispatched before click.
    if (event.detail === 0) {
      triggerDismiss()
      return
    }

    const start = pointerStartRef.current
    if (!start) return
    pointerStartRef.current = null
    cleanupPointerRef.current?.()
    const moved = Math.hypot(event.clientX - start.x, event.clientY - start.y)
    if (moved <= 8) {
      triggerDismiss()
    }
  }

  return (
    <div
      ref={ref}
      data-slot="drawer-swipe-handle"
      onPointerDown={handlePointerDown}
      onClick={handleClick}
      className={cn(
        'group relative flex min-h-11 w-full shrink-0 cursor-grab touch-none items-center justify-center pt-2 pb-1 active:cursor-grabbing',
        className,
      )}
      {...props}
    >
      <span
        aria-hidden="true"
        className="h-1.5 w-9 rounded-full bg-muted-foreground/30 ring-1 ring-border/60 transition-opacity duration-200 group-hover:bg-muted-foreground/45 group-active:bg-muted-foreground/55 dark:bg-muted-foreground/40 dark:ring-border"
      />
      {onDismiss ? (
        <button
          ref={closeButtonRef}
          type="button"
          onClick={(event) => {
            event.stopPropagation()
            onDismiss()
          }}
          className="sr-only focus:not-sr-only focus:absolute focus:top-2 focus:right-3 focus:rounded-tactile focus:border focus:border-border focus:bg-card focus:px-3 focus:py-1.5 focus:text-sm focus:font-medium focus:text-foreground focus:ring-2 focus:ring-ring focus:outline-none"
        >
          {dismissLabel}
        </button>
      ) : drawerContext ? (
        <DrawerPrimitive.Close
          ref={closeButtonRef}
          onClick={(event) => event.stopPropagation()}
          className="sr-only focus:not-sr-only focus:absolute focus:top-2 focus:right-3 focus:rounded-tactile focus:border focus:border-border focus:bg-card focus:px-3 focus:py-1.5 focus:text-sm focus:font-medium focus:text-foreground focus:ring-2 focus:ring-ring focus:outline-none"
        >
          {dismissLabel}
        </DrawerPrimitive.Close>
      ) : null}
    </div>
  )
}

export type DrawerContentProps = DrawerPrimitive.Popup.Props & {
  side?: DrawerSide
  size?: FormDrawerSize
  nested?: boolean
  showSwipeHandle?: boolean
  forceOverlay?: boolean
  overlayClassName?: string
  viewportClassName?: string
  ref?: Ref<HTMLDivElement>
}

export function DrawerContent({
  side = 'responsive',
  size = 'md',
  nested,
  showSwipeHandle,
  forceOverlay = false,
  overlayClassName,
  viewportClassName,
  className,
  children,
  ref,
  ...props
}: DrawerContentProps) {
  const mounted = useIsClient()
  const drawerContext = useContext(DrawerContext)
  const inViewport = useContext(DrawerViewportPresenceContext)
  const isNested = nested ?? drawerContext?.nested ?? false
  const resolvedShowHandle = showSwipeHandle ?? side !== 'right'
  const handleClassName = side === 'responsive' ? 'md:hidden' : undefined

  const popupClassName = cn(
    POPUP_SHARED_CLASS,
    getPopupSideClass(side, size),
    isNested && NESTED_POPUP_CLASS,
    className,
  )

  const handleNode = resolvedShowHandle ? <DrawerSwipeHandle className={handleClassName} /> : null

  if (!mounted) {
    if (!drawerContext?.ssrOpen) return null
    return (
      <div
        data-slot="drawer-viewport"
        data-side={side}
        data-nested={isNested ? '' : undefined}
        className={cn(VIEWPORT_BASE_CLASS, getViewportSideClass(side), viewportClassName)}
      >
        {!isNested || forceOverlay ? (
          <div
            data-slot="drawer-overlay"
            aria-hidden="true"
            className={cn(BACKDROP_BASE_CLASS, overlayClassName)}
          />
        ) : null}
        <div
          ref={ref}
          data-slot="drawer-content"
          data-side={side}
          data-nested={isNested ? '' : undefined}
          role="dialog"
          aria-modal="true"
          tabIndex={-1}
          className={cn('z-10', popupClassName)}
        >
          {handleNode}
          {children}
        </div>
      </div>
    )
  }

  const popupNode = (
    <DrawerPrimitive.Popup
      ref={ref}
      data-slot="drawer-content"
      data-side={side}
      data-nested={isNested ? '' : undefined}
      className={popupClassName}
      {...props}
    >
      {handleNode}
      {children}
    </DrawerPrimitive.Popup>
  )

  if (inViewport) return popupNode

  return (
    <DrawerPortal>
      <DrawerBackdrop forceRender={forceOverlay} className={overlayClassName} />
      <DrawerViewport side={side} className={viewportClassName}>
        {popupNode}
      </DrawerViewport>
    </DrawerPortal>
  )
}

export type DrawerHeaderProps = HTMLAttributes<HTMLDivElement> & {
  ref?: Ref<HTMLDivElement>
}

export function DrawerHeader({ className, ref, ...props }: DrawerHeaderProps) {
  return (
    <div
      ref={ref}
      data-slot="drawer-header"
      className={cn(
        'flex shrink-0 items-start justify-between gap-4 border-b border-border/60 px-5 pt-4 pb-4 sm:px-6 sm:pt-5',
        className,
      )}
      {...props}
    />
  )
}

export type DrawerBodyProps = HTMLAttributes<HTMLDivElement> & {
  ref?: Ref<HTMLDivElement>
}

export function DrawerBody({ className, ref, ...props }: DrawerBodyProps) {
  return (
    <div
      ref={ref}
      data-slot="drawer-body"
      data-drawer-content=""
      className={cn('min-h-0 flex-1 overflow-y-auto px-5 py-4 sm:px-6 sm:py-5', className)}
      {...props}
    />
  )
}

export type DrawerFooterProps = HTMLAttributes<HTMLDivElement> & {
  ref?: Ref<HTMLDivElement>
}

export function DrawerFooter({ className, ref, ...props }: DrawerFooterProps) {
  return (
    <div
      ref={ref}
      data-slot="drawer-footer"
      className={cn(
        'flex shrink-0 flex-col-reverse gap-2 border-t border-border/60 bg-card px-5 py-4 pb-[max(1rem,env(safe-area-inset-bottom))] sm:flex-row sm:justify-end sm:px-6',
        className,
      )}
      {...props}
    />
  )
}

export type DrawerTitleProps = DrawerPrimitive.Title.Props & {
  ref?: Ref<HTMLHeadingElement>
}

export function DrawerTitle({ className, ...props }: DrawerTitleProps) {
  return (
    <DrawerPrimitive.Title
      data-slot="drawer-title"
      className={cn(
        'font-display text-lg leading-7 font-bold tracking-tight text-foreground sm:text-xl',
        className,
      )}
      {...props}
    />
  )
}

export type DrawerDescriptionProps = DrawerPrimitive.Description.Props & {
  ref?: Ref<HTMLParagraphElement>
}

export function DrawerDescription({ className, ...props }: DrawerDescriptionProps) {
  return (
    <DrawerPrimitive.Description
      data-slot="drawer-description"
      className={cn('text-sm leading-5 text-muted-foreground', className)}
      {...props}
    />
  )
}

export type FormDrawerProps = {
  open: boolean
  onOpenChange: (open: boolean) => void
  title: string
  description?: string
  children?: ReactNode
  footer?: ReactNode
  className?: string
  size?: FormDrawerSize
  initialFocusRef?: RefObject<HTMLElement | null>
  disablePointerDismissal?: boolean
  nested?: boolean
  showSwipeHandle?: boolean
  side?: DrawerSide
}

type CachedFormDrawerContent = {
  title: string
  description?: string
  children?: ReactNode
  footer?: ReactNode
}

function FormDrawerInnerContent({
  titleId,
  descriptionId,
  display,
  side,
  showSwipeHandle,
  onClose,
  usePrimitiveHeadings,
}: {
  titleId: string
  descriptionId: string
  display: CachedFormDrawerContent
  side: DrawerSide
  showSwipeHandle: boolean
  onClose: () => void
  usePrimitiveHeadings: boolean
}) {
  const handleVisibilityClass = side === 'responsive' ? 'md:hidden' : undefined
  const closeButtonVisibilityClass =
    side === 'responsive'
      ? 'hidden md:inline-flex'
      : side === 'bottom'
        ? 'hidden sm:inline-flex'
        : 'inline-flex'

  return (
    <>
      {showSwipeHandle ? (
        <DrawerSwipeHandle className={handleVisibilityClass} onDismiss={onClose} />
      ) : null}
      <DrawerHeader
        className={cn(
          !display.children && 'border-b-0 pb-2',
          showSwipeHandle && side === 'responsive' && 'pt-1 md:pt-5',
          showSwipeHandle && side === 'bottom' && 'pt-1',
        )}
      >
        <div className="min-w-0 space-y-1">
          {usePrimitiveHeadings ? (
            <DrawerPrimitive.Title
              id={titleId}
              data-slot="drawer-title"
              className="font-display text-lg leading-7 font-bold tracking-tight text-foreground sm:text-xl"
            >
              {display.title}
            </DrawerPrimitive.Title>
          ) : (
            <h2
              id={titleId}
              data-slot="drawer-title"
              className="font-display text-lg leading-7 font-bold tracking-tight text-foreground sm:text-xl"
            >
              {display.title}
            </h2>
          )}
          {display.description ? (
            usePrimitiveHeadings ? (
              <DrawerPrimitive.Description
                id={descriptionId}
                data-slot="drawer-description"
                className="text-sm leading-5 text-muted-foreground"
              >
                {display.description}
              </DrawerPrimitive.Description>
            ) : (
              <p
                id={descriptionId}
                data-slot="drawer-description"
                className="text-sm leading-5 text-muted-foreground"
              >
                {display.description}
              </p>
            )
          ) : null}
        </div>
        <Button
          type="button"
          variant="outline"
          size="icon"
          aria-label="Tutup panel"
          className={cn('size-10 shrink-0', closeButtonVisibilityClass)}
          onClick={onClose}
        >
          <XIcon className="size-4" aria-hidden="true" />
        </Button>
      </DrawerHeader>
      {display.children ? <DrawerBody>{display.children}</DrawerBody> : null}
      {display.footer ? (
        <DrawerFooter className={cn(!display.children && 'border-t-0')}>
          {display.footer}
        </DrawerFooter>
      ) : null}
    </>
  )
}

/**
 * Responsive form drawer matching `Dialog` ergonomics.
 * Docks on the right on desktop/tablet (`>= 768px`) and opens as a bottom sheet with
 * a tactile swipe handle on mobile (`< 768px`) when `side="responsive"` (default).
 */
export function FormDrawer({
  open,
  onOpenChange,
  title,
  description,
  children,
  footer,
  className,
  size = 'md',
  initialFocusRef,
  disablePointerDismissal = false,
  nested,
  showSwipeHandle,
  side = 'responsive',
}: FormDrawerProps) {
  const titleId = useId()
  const descriptionId = useId()
  const mounted = useIsClient()
  const isMobile = useIsMobile()
  const parentDrawer = useContext(DrawerContext)
  const isNested = nested ?? parentDrawer !== null
  const [cachedContent, setCachedContent] = useState<CachedFormDrawerContent | null>(null)

  useEffect(() => {
    if (!open) return
    let cancelled = false
    queueMicrotask(() => {
      if (!cancelled) {
        setCachedContent({ title, description, children, footer })
      }
    })
    return () => {
      cancelled = true
    }
  }, [open, title, description, children, footer])

  const display: CachedFormDrawerContent = open
    ? { title, description, children, footer }
    : (cachedContent ?? { title, description, children, footer })

  const effectiveSwipeDirection =
    side === 'bottom' ? 'down' : side === 'right' ? 'right' : isMobile ? 'down' : 'right'
  const resolvedShowSwipeHandle = showSwipeHandle ?? side !== 'right'

  const popupClassName = cn(
    POPUP_SHARED_CLASS,
    getPopupSideClass(side, size),
    isNested && NESTED_POPUP_CLASS,
    className,
  )

  if (!mounted) {
    if (!open) return null
    return (
      <DrawerContext.Provider
        value={{
          ssrOpen: true,
          swipeDirection: effectiveSwipeDirection,
          nested: isNested,
        }}
      >
        <div
          data-slot="drawer-viewport"
          data-side={side}
          data-nested={isNested ? '' : undefined}
          className={cn(VIEWPORT_BASE_CLASS, getViewportSideClass(side))}
        >
          {!isNested ? (
            <div data-slot="drawer-overlay" aria-hidden="true" className={BACKDROP_BASE_CLASS} />
          ) : null}
          <div
            data-slot="drawer-content"
            data-side={side}
            data-nested={isNested ? '' : undefined}
            role="dialog"
            aria-modal="true"
            aria-labelledby={titleId}
            aria-describedby={display.description ? descriptionId : undefined}
            tabIndex={-1}
            className={cn('z-10', popupClassName)}
          >
            <FormDrawerInnerContent
              titleId={titleId}
              descriptionId={descriptionId}
              display={display}
              side={side}
              showSwipeHandle={resolvedShowSwipeHandle}
              onClose={() => onOpenChange(false)}
              usePrimitiveHeadings={false}
            />
          </div>
        </div>
      </DrawerContext.Provider>
    )
  }

  return (
    <DrawerContext.Provider
      value={{
        ssrOpen: open,
        swipeDirection: effectiveSwipeDirection,
        nested: isNested,
      }}
    >
      <DrawerPrimitive.Root
        open={open}
        swipeDirection={effectiveSwipeDirection}
        disablePointerDismissal={disablePointerDismissal}
        onOpenChange={(nextOpen) => onOpenChange(nextOpen)}
        onOpenChangeComplete={(nextOpen) => {
          if (!nextOpen) setCachedContent(null)
        }}
      >
        <DrawerPrimitive.Portal data-slot="drawer-portal">
          <DrawerPrimitive.Backdrop data-slot="drawer-overlay" className={BACKDROP_BASE_CLASS} />
          <DrawerPrimitive.Viewport
            data-slot="drawer-viewport"
            data-side={side}
            className={cn(VIEWPORT_BASE_CLASS, getViewportSideClass(side))}
          >
            <DrawerPrimitive.Popup
              data-slot="drawer-content"
              data-side={side}
              data-nested={isNested ? '' : undefined}
              aria-labelledby={titleId}
              aria-describedby={display.description ? descriptionId : undefined}
              initialFocus={initialFocusRef}
              className={popupClassName}
            >
              <FormDrawerInnerContent
                titleId={titleId}
                descriptionId={descriptionId}
                display={display}
                side={side}
                showSwipeHandle={resolvedShowSwipeHandle}
                onClose={() => onOpenChange(false)}
                usePrimitiveHeadings
              />
            </DrawerPrimitive.Popup>
          </DrawerPrimitive.Viewport>
        </DrawerPrimitive.Portal>
      </DrawerPrimitive.Root>
    </DrawerContext.Provider>
  )
}

export type NestedFormDrawerProps = Omit<FormDrawerProps, 'nested'>

/**
 * Convenience wrapper for secondary form drawers opened inside a parent `FormDrawer` or `Drawer`.
 */
export function NestedFormDrawer(props: NestedFormDrawerProps) {
  return <FormDrawer {...props} nested />
}

export type FormDrawerFooterProps = {
  formId: string
  submitLabel: string
  cancelLabel?: string
  loading?: boolean
  disabled?: boolean
  onCancel: () => void
}

/**
 * Standard cancel and submit button pair for form drawers.
 * Stacks full-width with 44px touch targets on mobile (submit on top) and aligns right on tablet/desktop.
 */
export function FormDrawerFooter({
  formId,
  submitLabel,
  cancelLabel = 'Batal',
  loading = false,
  disabled = false,
  onCancel,
}: FormDrawerFooterProps) {
  return (
    <div
      data-slot="form-drawer-footer"
      className="flex w-full flex-col-reverse gap-2 sm:flex-row sm:justify-end"
    >
      <Button
        type="button"
        variant="outline"
        disabled={Boolean(loading || disabled)}
        className="min-h-11 w-full sm:w-auto"
        onClick={onCancel}
      >
        {cancelLabel}
      </Button>
      <Button
        type="submit"
        form={formId}
        loading={loading}
        disabled={disabled}
        className="min-h-11 w-full sm:w-auto"
      >
        {submitLabel}
      </Button>
    </div>
  )
}
