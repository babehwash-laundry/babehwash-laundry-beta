import { Dialog as DialogPrimitive } from '@base-ui/react/dialog'
import { mergeProps } from '@base-ui/react/merge-props'
import { useRender } from '@base-ui/react/use-render'
import { useSelector } from '@legendapp/state/react'
import { cva, type VariantProps } from 'class-variance-authority'
import { ArrowDownIcon, PanelLeftIcon, XIcon } from 'lucide-react'
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
  type ComponentProps,
  type CSSProperties,
  type Ref,
  type RefObject,
} from 'react'
import { Button } from '@/components/ui/button'
import { Separator } from '@/components/ui/separator'
import { useIsMobile } from '@/hooks/use-mobile'
import { Tooltip } from '@/components/ui/tooltip'
import { cn } from '@/lib/utils'
import { SIDEBAR_COOKIE_NAME, SIDEBAR_STORAGE_KEY, uiStore } from '@/stores/ui'

const SIDEBAR_WIDTH = '16rem'
const SIDEBAR_WIDTH_MOBILE = '18rem'
const SIDEBAR_WIDTH_ICON = '4rem'
const SIDEBAR_KEYBOARD_SHORTCUT = 'b'

type SidebarContextValue = {
  state: 'expanded' | 'collapsed'
  open: boolean
  setOpen: (open: boolean | ((prev: boolean) => boolean)) => void
  openMobile: boolean
  setOpenMobile: (open: boolean | ((prev: boolean) => boolean)) => void
  isMobile: boolean
  toggleSidebar: () => void
  triggerRef: RefObject<HTMLButtonElement | null>
}

const SidebarContext = createContext<SidebarContextValue | null>(null)

export function useSidebar(): SidebarContextValue {
  const context = useContext(SidebarContext)
  if (!context) {
    throw new Error('useSidebar must be used within a SidebarProvider.')
  }
  return context
}

export type SidebarProviderProps = ComponentProps<'div'> & {
  defaultOpen?: boolean
  open?: boolean
  ssrOpen?: boolean
  onOpenChange?: (open: boolean) => void
}

const emptySubscribe = () => () => {}

export function SidebarProvider({
  defaultOpen,
  open: openProp,
  ssrOpen,
  onOpenChange: setOpenProp,
  className,
  style,
  children,
  ...props
}: SidebarProviderProps) {
  const isMobile = useIsMobile()
  const [openMobile, setOpenMobile] = useState(false)
  const hasHydrated = useSyncExternalStore(
    emptySubscribe,
    () => true,
    () => false,
  )
  const storeOpen = useSelector(uiStore.sidebarOpen)
  const triggerRef = useRef<HTMLButtonElement | null>(null)

  const open =
    openProp ??
    (defaultOpen !== undefined
      ? defaultOpen
      : !hasHydrated && ssrOpen !== undefined
        ? ssrOpen
        : storeOpen)

  useEffect(() => {
    if (openProp !== undefined || defaultOpen !== undefined) return
    if (typeof window === 'undefined') return
    try {
      const saved = window.localStorage.getItem(SIDEBAR_STORAGE_KEY)
      if (saved === 'true' || saved === 'false') {
        uiStore.sidebarOpen.set(saved === 'true')
        document.cookie = `${SIDEBAR_COOKIE_NAME}=${saved}; Path=/; Max-Age=31536000; SameSite=Lax`
      }
    } catch {
      // Ignore storage access errors in restricted environments.
    }
  }, [defaultOpen, openProp])

  const setOpen = useCallback(
    (value: boolean | ((prev: boolean) => boolean)) => {
      const nextOpen = typeof value === 'function' ? value(open) : value
      if (setOpenProp) {
        setOpenProp(nextOpen)
      } else {
        uiStore.sidebarOpen.set(nextOpen)
      }
      if (typeof window !== 'undefined') {
        try {
          window.localStorage.setItem(SIDEBAR_STORAGE_KEY, String(nextOpen))
          document.cookie = `${SIDEBAR_COOKIE_NAME}=${String(nextOpen)}; Path=/; Max-Age=31536000; SameSite=Lax`
        } catch {
          // Ignore storage write errors.
        }
      }
    },
    [open, setOpenProp],
  )

  const toggleSidebar = useCallback(() => {
    if (isMobile) {
      setOpenMobile((prev) => !prev)
    } else {
      setOpen((prev) => !prev)
    }
  }, [isMobile, setOpen])

  useEffect(() => {
    const toggleSidebarOnShortcut = (event: KeyboardEvent) => {
      if (
        event.key.toLowerCase() === SIDEBAR_KEYBOARD_SHORTCUT &&
        (event.metaKey || event.ctrlKey)
      ) {
        const target = event.target as HTMLElement | null
        const tag = target?.tagName
        if (tag === 'INPUT' || tag === 'TEXTAREA' || target?.isContentEditable) return
        event.preventDefault()
        toggleSidebar()
      }
    }
    window.addEventListener('keydown', toggleSidebarOnShortcut)
    return () => window.removeEventListener('keydown', toggleSidebarOnShortcut)
  }, [toggleSidebar])

  const effectiveOpenMobile = isMobile ? openMobile : false
  const state: 'expanded' | 'collapsed' = open ? 'expanded' : 'collapsed'

  const contextValue = useMemo<SidebarContextValue>(
    () => ({
      state,
      open,
      setOpen,
      isMobile,
      openMobile: effectiveOpenMobile,
      setOpenMobile,
      toggleSidebar,
      triggerRef,
    }),
    [state, open, setOpen, isMobile, effectiveOpenMobile, setOpenMobile, toggleSidebar],
  )

  return (
    <SidebarContext.Provider value={contextValue}>
      <div
        data-slot="sidebar-wrapper"
        className={cn(
          'group/sidebar-wrapper flex min-h-svh w-full bg-background text-foreground',
          className,
        )}
        style={
          {
            '--sidebar-width': SIDEBAR_WIDTH,
            '--sidebar-width-icon': SIDEBAR_WIDTH_ICON,
            ...style,
          } as CSSProperties
        }
        {...props}
      >
        {children}
      </div>
    </SidebarContext.Provider>
  )
}

export type SidebarProps = ComponentProps<'div'> & {
  side?: 'left' | 'right'
  collapsible?: 'offcanvas' | 'icon' | 'none'
}

export function Sidebar({
  side = 'left',
  collapsible = 'icon',
  className,
  children,
  ...props
}: SidebarProps) {
  const { isMobile, state, openMobile, setOpenMobile, triggerRef } = useSidebar()
  const hasHydrated = useSyncExternalStore(
    emptySubscribe,
    () => true,
    () => false,
  )
  const mobileSheetRef = useRef<HTMLElement | null>(null)

  if (collapsible === 'none') {
    return (
      <aside
        id="app-sidebar"
        data-slot="sidebar"
        className={cn(
          'flex h-full w-(--sidebar-width) flex-col border-r border-sidebar-border bg-sidebar text-sidebar-foreground',
          className,
        )}
        {...props}
      >
        {children}
      </aside>
    )
  }

  if (isMobile) {
    const mobilePanelClassName = cn(
      'fixed inset-y-0 z-50 flex w-(--sidebar-width) max-w-[85vw] flex-col bg-sidebar text-sidebar-foreground shadow-[0_24px_56px_rgba(14,15,12,0.18)] transition duration-200 ease-in-out outline-none data-ending-style:opacity-0 data-starting-style:opacity-0 md:hidden',
      side === 'left'
        ? 'left-0 border-r border-sidebar-border data-[side=left]:data-ending-style:translate-x-[-2.5rem] data-[side=left]:data-starting-style:translate-x-[-2.5rem]'
        : 'right-0 border-l border-sidebar-border data-[side=right]:data-ending-style:translate-x-[2.5rem] data-[side=right]:data-starting-style:translate-x-[2.5rem]',
      className,
    )

    const mobileContent = (
      <>
        <div className="absolute top-3 right-3 z-10">
          <Button
            type="button"
            variant="ghost"
            size="icon"
            aria-label="Tutup menu"
            className="size-11 rounded-4xl"
            onClick={() => setOpenMobile(false)}
          >
            <XIcon className="size-5" aria-hidden="true" />
          </Button>
        </div>
        <div className="flex h-full w-full flex-col overflow-hidden">{children}</div>
      </>
    )

    if (!hasHydrated) {
      if (!openMobile) return null
      return (
        <div className="fixed inset-0 z-50 md:hidden">
          <div
            aria-hidden="true"
            className="fixed inset-0 cursor-pointer bg-black/50 dark:bg-black/70"
            onClick={() => setOpenMobile(false)}
          />
          <aside
            ref={mobileSheetRef}
            id="app-sidebar"
            role="dialog"
            aria-modal="true"
            aria-label="Navigasi utama"
            tabIndex={-1}
            data-sidebar="sidebar"
            data-slot="sidebar"
            data-mobile="true"
            data-side={side}
            className={mobilePanelClassName}
            style={{ '--sidebar-width': SIDEBAR_WIDTH_MOBILE } as CSSProperties}
          >
            {mobileContent}
          </aside>
        </div>
      )
    }

    return (
      <DialogPrimitive.Root open={openMobile} onOpenChange={(nextOpen) => setOpenMobile(nextOpen)}>
        <DialogPrimitive.Portal>
          <DialogPrimitive.Backdrop className="fixed inset-0 z-50 cursor-pointer bg-black/50 transition-opacity duration-150 data-ending-style:opacity-0 data-starting-style:opacity-0 md:hidden dark:bg-black/70" />
          <DialogPrimitive.Popup
            render={<aside ref={mobileSheetRef} />}
            id="app-sidebar"
            aria-label="Navigasi utama"
            initialFocus={mobileSheetRef}
            finalFocus={triggerRef}
            data-sidebar="sidebar"
            data-slot="sidebar"
            data-mobile="true"
            data-side={side}
            className={mobilePanelClassName}
            style={{ '--sidebar-width': SIDEBAR_WIDTH_MOBILE } as CSSProperties}
          >
            {mobileContent}
          </DialogPrimitive.Popup>
        </DialogPrimitive.Portal>
      </DialogPrimitive.Root>
    )
  }

  return (
    <div
      className="group peer hidden text-sidebar-foreground md:block"
      data-state={state}
      data-collapsible={state === 'collapsed' ? collapsible : ''}
      data-side={side}
      data-slot="sidebar"
    >
      {/* Spacer div keeps main content offset synchronized with the fixed sidebar width. */}
      <div
        data-slot="sidebar-gap"
        className={cn(
          'relative w-(--sidebar-width) bg-transparent transition-[width] duration-200 ease-linear',
          'group-data-[collapsible=offcanvas]:w-0',
          'group-data-[collapsible=icon]:w-[var(--sidebar-width-icon)]',
        )}
      />
      <aside
        id="app-sidebar"
        aria-label="Navigasi utama"
        data-slot="sidebar-container"
        className={cn(
          'fixed inset-y-0 z-20 hidden h-svh w-(--sidebar-width) transition-[left,right,width] duration-200 ease-linear md:flex',
          side === 'left'
            ? 'left-0 group-data-[collapsible=offcanvas]:left-[calc(var(--sidebar-width)*-1)]'
            : 'right-0 group-data-[collapsible=offcanvas]:right-[calc(var(--sidebar-width)*-1)]',
          'group-data-[collapsible=icon]:w-[var(--sidebar-width-icon)]',
          side === 'left' ? 'border-r border-sidebar-border' : 'border-l border-sidebar-border',
          className,
        )}
        {...props}
      >
        <div
          data-sidebar="sidebar"
          data-slot="sidebar-inner"
          className="flex h-full w-full flex-col bg-sidebar text-sidebar-foreground"
        >
          {children}
        </div>
      </aside>
    </div>
  )
}

export function SidebarTrigger({ className, onClick, ...props }: ComponentProps<typeof Button>) {
  const { toggleSidebar, isMobile, open, openMobile, triggerRef } = useSidebar()
  const expanded = isMobile ? openMobile : open
  const label = isMobile
    ? openMobile
      ? 'Tutup menu'
      : 'Buka menu'
    : open
      ? 'Ciutkan sidebar'
      : 'Bentangkan sidebar'

  return (
    <Button
      ref={triggerRef}
      data-sidebar="trigger"
      data-slot="sidebar-trigger"
      type="button"
      variant="ghost"
      size="icon"
      aria-label={label}
      aria-expanded={expanded}
      aria-controls="app-sidebar"
      className={cn('size-11 shrink-0 rounded-4xl', className)}
      onClick={(event) => {
        onClick?.(event)
        toggleSidebar()
      }}
      {...props}
    >
      <PanelLeftIcon className="size-5" aria-hidden="true" />
      <span className="sr-only">{label}</span>
    </Button>
  )
}

export function SidebarInset({ className, ...props }: ComponentProps<'div'>) {
  return (
    <div
      data-slot="sidebar-inset"
      className={cn('relative flex min-w-0 flex-1 flex-col bg-background', className)}
      {...props}
    />
  )
}

export function SidebarHeader({ className, ...props }: ComponentProps<'div'>) {
  const { isMobile } = useSidebar()
  return (
    <div
      data-slot="sidebar-header"
      data-sidebar="header"
      className={cn(
        'flex h-16 shrink-0 flex-col justify-center gap-2 px-3 group-data-[collapsible=icon]:h-14 group-data-[collapsible=icon]:items-center group-data-[collapsible=icon]:px-0',
        isMobile && 'pr-16',
        className,
      )}
      {...props}
    />
  )
}

export function SidebarFooter({ className, ...props }: ComponentProps<'div'>) {
  return (
    <div
      data-slot="sidebar-footer"
      data-sidebar="footer"
      className={cn(
        'mt-auto flex flex-col gap-2 border-t border-sidebar-border p-3 group-data-[collapsible=icon]:px-2',
        className,
      )}
      {...props}
    />
  )
}

export function SidebarSeparator({ className, ...props }: ComponentProps<typeof Separator>) {
  return (
    <Separator
      data-slot="sidebar-separator"
      data-sidebar="separator"
      className={cn('mx-2 w-auto bg-sidebar-border', className)}
      {...props}
    />
  )
}

export function SidebarContent({ className, ...props }: ComponentProps<'div'>) {
  const scrollRef = useRef<HTMLDivElement>(null)
  const [canScrollUp, setCanScrollUp] = useState(false)
  const [canScrollDown, setCanScrollDown] = useState(false)

  const updateScrollHints = useCallback(() => {
    const el = scrollRef.current
    if (!el) return
    setCanScrollUp(el.scrollTop > 2)
    setCanScrollDown(el.scrollTop + el.clientHeight < el.scrollHeight - 2)
  }, [])

  useEffect(() => {
    const el = scrollRef.current
    if (!el) return
    updateScrollHints()
    const observer =
      typeof ResizeObserver !== 'undefined' ? new ResizeObserver(updateScrollHints) : null
    observer?.observe(el)
    window.addEventListener('resize', updateScrollHints)
    return () => {
      observer?.disconnect()
      window.removeEventListener('resize', updateScrollHints)
    }
  }, [updateScrollHints])

  return (
    <div className="relative flex min-h-0 flex-1 flex-col">
      <div
        ref={scrollRef}
        data-slot="sidebar-content"
        data-sidebar="content"
        onScroll={updateScrollHints}
        className={cn(
          'flex min-h-0 sidebar-scroll flex-1 flex-col gap-1 overflow-x-hidden overflow-y-auto px-0 py-1.5',
          className,
        )}
        {...props}
      />
      <div
        aria-hidden="true"
        className={cn(
          'pointer-events-none absolute inset-x-0 top-0 z-10 h-7 bg-linear-to-b from-sidebar to-transparent transition-opacity duration-200 motion-reduce:transition-none',
          canScrollUp ? 'opacity-100' : 'opacity-0',
        )}
      />
      <div
        aria-hidden="true"
        className={cn(
          'pointer-events-none absolute inset-x-0 bottom-0 z-10 h-14 bg-linear-to-t from-sidebar via-sidebar/80 to-transparent transition-opacity duration-200 motion-reduce:transition-none',
          canScrollDown ? 'opacity-100' : 'opacity-0',
        )}
      />
      {canScrollDown ? (
        <div className="pointer-events-none absolute inset-x-0 bottom-2 z-20 flex justify-center group-data-[collapsible=icon]:hidden">
          <button
            type="button"
            aria-label="Scroll ke bawah untuk menu lain"
            title="Scroll ke bawah"
            onClick={() => scrollRef.current?.scrollBy({ top: 180, behavior: 'smooth' })}
            className="pointer-events-auto inline-flex size-8 cursor-pointer items-center justify-center rounded-full border border-sidebar-border bg-sidebar/95 text-sidebar-primary shadow-xs backdrop-blur-xs transition-colors hover:bg-sidebar-accent hover:text-sidebar-foreground focus-visible:ring-2 focus-visible:ring-sidebar-ring"
          >
            <ArrowDownIcon className="size-4" aria-hidden="true" />
          </button>
        </div>
      ) : null}
    </div>
  )
}

export function SidebarGroup({ className, ...props }: ComponentProps<'div'>) {
  return (
    <div
      data-slot="sidebar-group"
      data-sidebar="group"
      className={cn('relative flex w-full min-w-0 flex-col px-0 py-1', className)}
      {...props}
    />
  )
}

export function SidebarGroupLabel({
  className,
  render,
  ...props
}: useRender.ComponentProps<'div'>) {
  return useRender({
    defaultTagName: 'div',
    render,
    props: mergeProps<'div'>(
      {
        'data-slot': 'sidebar-group-label',
        'data-sidebar': 'group-label',
        className: cn(
          'flex h-7 shrink-0 items-center px-5 text-sm font-semibold text-muted-foreground transition-[margin,opacity] duration-200 ease-linear motion-reduce:transition-none',
          'group-data-[collapsible=icon]:pointer-events-none group-data-[collapsible=icon]:-mt-8 group-data-[collapsible=icon]:opacity-0',
          className,
        ),
      } as ComponentProps<'div'>,
      props,
    ),
  })
}

export function SidebarGroupContent({ className, ...props }: ComponentProps<'div'>) {
  return (
    <div
      data-slot="sidebar-group-content"
      data-sidebar="group-content"
      className={cn('w-full text-sm', className)}
      {...props}
    />
  )
}

export function SidebarMenu({ className, ...props }: ComponentProps<'ul'>) {
  return (
    <ul
      data-slot="sidebar-menu"
      data-sidebar="menu"
      className={cn('flex w-full min-w-0 flex-col gap-0.5', className)}
      {...props}
    />
  )
}

export function SidebarMenuItem({ className, ...props }: ComponentProps<'li'>) {
  return (
    <li
      data-slot="sidebar-menu-item"
      data-sidebar="menu-item"
      className={cn('group/menu-item relative', className)}
      {...props}
    />
  )
}

const sidebarMenuButtonVariants = cva(
  'peer/menu-button flex w-full cursor-pointer items-center gap-3.5 overflow-hidden rounded-none border-r-[3px] border-r-transparent px-5 text-left text-sm font-medium text-sidebar-foreground/75 transition-[width,height,padding] outline-none group-data-[collapsible=icon]:mx-auto group-data-[collapsible=icon]:size-11 group-data-[collapsible=icon]:justify-center group-data-[collapsible=icon]:gap-0 group-data-[collapsible=icon]:border-r-0 group-data-[collapsible=icon]:px-0 hover:bg-sidebar-accent/70 hover:text-sidebar-foreground focus-visible:ring-2 focus-visible:ring-sidebar-ring disabled:pointer-events-none disabled:cursor-not-allowed disabled:opacity-50 data-[active=true]:border-r-sidebar-primary data-[active=true]:bg-sidebar-accent data-[active=true]:font-semibold data-[active=true]:text-sidebar-foreground [&>svg]:size-5 [&>svg]:shrink-0 [&>svg]:text-sidebar-foreground/65 data-[active=true]:[&>svg]:text-sidebar-primary',
  {
    variants: {
      size: {
        default: 'min-h-11 py-2 md:min-h-10 md:py-1.5',
        sm: 'min-h-10 py-1.5 text-sm',
        lg: 'min-h-12 border-r-0 px-3 py-2 group-data-[collapsible=icon]:size-11 group-data-[collapsible=icon]:p-0',
      },
    },
    defaultVariants: {
      size: 'default',
    },
  },
)

export type SidebarMenuButtonProps = ComponentProps<'button'> & {
  render?: useRender.RenderProp
  isActive?: boolean
  tooltip?: string
  ref?: Ref<HTMLButtonElement>
} & VariantProps<typeof sidebarMenuButtonVariants>

export function SidebarMenuButton({
  render,
  isActive = false,
  size = 'default',
  tooltip,
  className,
  children,
  type,
  onClick,
  ref,
  ...props
}: SidebarMenuButtonProps) {
  const { isMobile, state } = useSidebar()
  const showTooltip = Boolean(tooltip && state === 'collapsed' && !isMobile)

  const button = useRender({
    defaultTagName: 'button',
    render,
    ref,
    props: mergeProps<'button'>(
      {
        type: render ? type : (type ?? 'button'),
        'data-slot': 'sidebar-menu-button',
        'data-sidebar': 'menu-button',
        'data-size': size,
        'data-active': isActive,
        'aria-label': showTooltip && !props['aria-label'] ? tooltip : props['aria-label'],
        className: cn(sidebarMenuButtonVariants({ size }), className),
        onClick,
        children,
      } as ComponentProps<'button'>,
      props,
    ),
  })

  if (!showTooltip) {
    return button
  }

  return (
    <div className="flex w-full justify-center">
      <Tooltip content={tooltip} side="right" sideOffset={10} delayDuration={80}>
        {button}
      </Tooltip>
    </div>
  )
}

export function SidebarMenuSub({ className, ...props }: ComponentProps<'ul'>) {
  return (
    <ul
      data-slot="sidebar-menu-sub"
      data-sidebar="menu-sub"
      className={cn(
        'mx-5 mt-1 flex min-w-0 flex-col gap-1 border-l border-sidebar-border pl-3',
        'group-data-[collapsible=icon]:hidden',
        className,
      )}
      {...props}
    />
  )
}

export function SidebarMenuSubItem({ className, ...props }: ComponentProps<'li'>) {
  return (
    <li
      data-slot="sidebar-menu-sub-item"
      data-sidebar="menu-sub-item"
      className={cn('relative', className)}
      {...props}
    />
  )
}

export function SidebarMenuSubButton({
  render,
  isActive = false,
  className,
  ...props
}: useRender.ComponentProps<'a'> & {
  isActive?: boolean
}) {
  return useRender({
    defaultTagName: 'a',
    render,
    props: mergeProps<'a'>(
      {
        'data-slot': 'sidebar-menu-sub-button',
        'data-sidebar': 'menu-sub-button',
        'data-active': isActive,
        className: cn(
          'flex min-h-10 cursor-pointer items-center gap-2 overflow-hidden rounded-4xl px-3 py-1.5 text-sm font-medium text-muted-foreground transition-colors outline-none hover:bg-accent hover:text-foreground focus-visible:ring-2 focus-visible:ring-sidebar-ring data-[active=true]:bg-sidebar-accent data-[active=true]:font-semibold data-[active=true]:text-sidebar-accent-foreground',
          className,
        ),
      } as ComponentProps<'a'>,
      props,
    ),
  })
}
