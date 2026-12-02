import { Popover as PopoverPrimitive } from '@base-ui/react/popover'
import {
  createContext,
  isValidElement,
  useContext,
  useSyncExternalStore,
  type ButtonHTMLAttributes,
  type HTMLAttributes,
  type ReactElement,
  type ReactNode,
  type Ref,
} from 'react'
import { cn } from '@/lib/utils'

export type PopoverSide = 'top' | 'bottom' | 'left' | 'right'
export type PopoverAlign = 'start' | 'center' | 'end'

const emptySubscribe = () => () => {}

function useIsClient(): boolean {
  return useSyncExternalStore(
    emptySubscribe,
    () => true,
    () => false,
  )
}

type PopoverSsrContextValue = {
  ssrOpen: boolean
}

const PopoverSsrContext = createContext<PopoverSsrContextValue>({ ssrOpen: false })

export type PopoverProps = {
  open?: boolean
  defaultOpen?: boolean
  onOpenChange?: (open: boolean) => void
  children: ReactNode
}

export function Popover({ open, defaultOpen = false, onOpenChange, children }: PopoverProps) {
  const ssrOpen = open ?? defaultOpen

  return (
    <PopoverSsrContext.Provider value={{ ssrOpen }}>
      <PopoverPrimitive.Root
        open={open}
        defaultOpen={defaultOpen}
        onOpenChange={(nextOpen) => onOpenChange?.(nextOpen)}
      >
        {children}
      </PopoverPrimitive.Root>
    </PopoverSsrContext.Provider>
  )
}

export type PopoverTriggerProps = ButtonHTMLAttributes<HTMLButtonElement> & {
  asChild?: boolean
  ref?: Ref<HTMLButtonElement>
}

export function PopoverTrigger({
  asChild = false,
  className,
  disabled,
  children,
  ref,
  ...props
}: PopoverTriggerProps) {
  const mounted = useIsClient()
  const { ssrOpen } = useContext(PopoverSsrContext)
  const ssrAriaExpanded = !mounted ? ssrOpen : undefined

  if (asChild && isValidElement(children)) {
    return (
      <PopoverPrimitive.Trigger
        ref={ref}
        data-slot="popover-trigger"
        disabled={disabled}
        aria-expanded={ssrAriaExpanded}
        render={children as ReactElement}
        className={className}
        {...props}
      />
    )
  }

  return (
    <PopoverPrimitive.Trigger
      ref={ref}
      data-slot="popover-trigger"
      disabled={disabled}
      aria-expanded={ssrAriaExpanded}
      className={cn('cursor-pointer disabled:cursor-not-allowed disabled:opacity-50', className)}
      {...props}
    >
      {children}
    </PopoverPrimitive.Trigger>
  )
}

const POPOVER_CONTENT_CLASS =
  'w-72 origin-(--transform-origin) rounded-2xl border border-border bg-popover p-2 text-popover-foreground shadow-[0_16px_40px_rgba(14,15,12,0.16)] duration-100 outline-none data-closed:animate-out data-closed:fade-out-0 data-closed:zoom-out-95 data-open:animate-in data-open:fade-in-0 data-open:zoom-in-95 data-[side=bottom]:slide-in-from-top-2 data-[side=left]:slide-in-from-right-2 data-[side=right]:slide-in-from-left-2 data-[side=top]:slide-in-from-bottom-2 motion-reduce:animate-none'

export type PopoverContentProps = HTMLAttributes<HTMLDivElement> & {
  side?: PopoverSide
  align?: PopoverAlign
  sideOffset?: number
  alignOffset?: number
  ref?: Ref<HTMLDivElement>
}

export function PopoverContent({
  side = 'bottom',
  align = 'center',
  sideOffset = 6,
  alignOffset = 0,
  className,
  role = 'dialog',
  children,
  ref,
  ...props
}: PopoverContentProps) {
  const mounted = useIsClient()
  const { ssrOpen } = useContext(PopoverSsrContext)

  if (!mounted) {
    if (!ssrOpen) return null
    return (
      <div data-slot="popover-positioner" className="absolute z-60">
        <div
          ref={ref}
          role={role}
          data-slot="popover-content"
          data-side={side}
          data-align={align}
          data-open=""
          className={cn(POPOVER_CONTENT_CLASS, className)}
          {...props}
        >
          {children}
        </div>
      </div>
    )
  }

  return (
    <PopoverPrimitive.Portal>
      <PopoverPrimitive.Positioner
        data-slot="popover-positioner"
        side={side}
        align={align}
        sideOffset={sideOffset}
        alignOffset={alignOffset}
        className="isolate z-60"
      >
        <PopoverPrimitive.Popup
          ref={ref}
          role={role}
          data-slot="popover-content"
          className={cn(POPOVER_CONTENT_CLASS, className)}
          {...props}
        >
          {children}
        </PopoverPrimitive.Popup>
      </PopoverPrimitive.Positioner>
    </PopoverPrimitive.Portal>
  )
}

export type PopoverHeaderProps = HTMLAttributes<HTMLDivElement>

export function PopoverHeader({ className, ...props }: PopoverHeaderProps) {
  return (
    <div
      data-slot="popover-header"
      className={cn('flex flex-col gap-1 px-2 py-1.5', className)}
      {...props}
    />
  )
}

export type PopoverTitleProps = HTMLAttributes<HTMLHeadingElement>

export function PopoverTitle({ className, ...props }: PopoverTitleProps) {
  return (
    <PopoverPrimitive.Title
      data-slot="popover-title"
      className={cn('font-display text-sm leading-5 font-semibold text-foreground', className)}
      {...props}
    />
  )
}

export type PopoverDescriptionProps = HTMLAttributes<HTMLParagraphElement>

export function PopoverDescription({ className, ...props }: PopoverDescriptionProps) {
  return (
    <PopoverPrimitive.Description
      data-slot="popover-description"
      className={cn('text-sm leading-5 text-muted-foreground', className)}
      {...props}
    />
  )
}
