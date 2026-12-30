import { CheckIcon, ChevronsUpDownIcon, SearchIcon } from 'lucide-react'
import {
  useCallback,
  useEffect,
  useId,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
  type ButtonHTMLAttributes,
  type HTMLAttributes,
  type InputHTMLAttributes,
  type KeyboardEvent as ReactKeyboardEvent,
  type ReactNode,
  type Ref,
  type RefObject,
} from 'react'
import { createPortal } from 'react-dom'
import { cn } from '@/lib/utils'

const useIsomorphicLayoutEffect = typeof window !== 'undefined' ? useLayoutEffect : useEffect
const emptySubscribe = () => () => {}

function useIsClient(): boolean {
  return useSyncExternalStore(
    emptySubscribe,
    () => true,
    () => false,
  )
}

function composeRefs<T>(...refs: Array<Ref<T> | undefined>) {
  return (node: T | null) => {
    for (const ref of refs) {
      if (!ref) continue
      if (typeof ref === 'function') {
        ref(node)
      } else {
        ;(ref as { current: T | null }).current = node
      }
    }
  }
}

export type ComboboxOption = {
  value: string
  label: string
  disabled?: boolean
  keywords?: string[]
}

export type ComboboxTriggerProps = ButtonHTMLAttributes<HTMLButtonElement> & {
  ref?: Ref<HTMLButtonElement>
}

export function ComboboxTrigger({
  className,
  type,
  children,
  ref,
  ...props
}: ComboboxTriggerProps) {
  return (
    <button
      ref={ref}
      type={type ?? 'button'}
      role="combobox"
      data-slot="combobox-trigger"
      className={cn(
        'aria-[invalid=true]:border-expense aria-[invalid=true]:focus-visible:ring-expense/25 flex h-11 w-full cursor-pointer items-center justify-between gap-2 rounded-tactile border border-input bg-card px-3.5 py-2 text-left text-sm leading-5 font-medium text-foreground transition-colors hover:border-foreground/40 focus-visible:border-ring focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none disabled:cursor-not-allowed disabled:bg-muted/60 disabled:opacity-60',
        className,
      )}
      {...props}
    >
      {children}
    </button>
  )
}

export type ComboboxContentProps = HTMLAttributes<HTMLDivElement> & {
  ref?: Ref<HTMLDivElement>
}

export function ComboboxContent({ className, ref, ...props }: ComboboxContentProps) {
  return (
    <div
      ref={ref}
      data-slot="combobox-content"
      className={cn(
        'rounded-tactile border border-border bg-popover p-1.5 text-popover-foreground shadow-[0_16px_40px_rgba(14,15,12,0.16)] duration-150 outline-none data-[side=bottom]:origin-top data-[side=top]:origin-bottom data-[state=closed]:animate-out data-[state=closed]:fade-out-0 data-[state=closed]:zoom-out-95 data-[state=closed]:[animation-fill-mode:forwards] data-[state=open]:animate-in data-[state=open]:fade-in-0 data-[state=open]:zoom-in-95 data-[state=open]:data-[side=bottom]:slide-in-from-top-2 data-[state=open]:data-[side=left]:slide-in-from-right-2 data-[state=open]:data-[side=right]:slide-in-from-left-2 data-[state=open]:data-[side=top]:slide-in-from-bottom-2 motion-reduce:animate-none',
        className,
      )}
      {...props}
    />
  )
}

export type ComboboxInputProps = InputHTMLAttributes<HTMLInputElement> & {
  ref?: Ref<HTMLInputElement>
}

export function ComboboxInput({ className, ref, ...props }: ComboboxInputProps) {
  return (
    <div className="mb-1 flex items-center gap-2 border-b border-border px-2.5 pb-1.5">
      <SearchIcon className="size-4 shrink-0 text-muted-foreground" aria-hidden="true" />
      <input
        ref={ref}
        type="text"
        role="searchbox"
        data-slot="combobox-input"
        className={cn(
          'h-9 w-full bg-transparent text-sm text-foreground placeholder:text-muted-foreground focus:outline-none',
          className,
        )}
        {...props}
      />
    </div>
  )
}

export type ComboboxListProps = HTMLAttributes<HTMLDivElement> & {
  ref?: Ref<HTMLDivElement>
}

export function ComboboxList({ className, ref, ...props }: ComboboxListProps) {
  return (
    <div
      ref={ref}
      role="listbox"
      data-slot="combobox-list"
      className={cn('max-h-60 overflow-y-auto py-0.5 outline-none', className)}
      {...props}
    />
  )
}

export type ComboboxItemProps = HTMLAttributes<HTMLDivElement> & {
  selected?: boolean
  highlighted?: boolean
  disabled?: boolean
  ref?: Ref<HTMLDivElement>
}

export function ComboboxItem({
  selected = false,
  highlighted = false,
  disabled = false,
  className,
  children,
  ref,
  ...props
}: ComboboxItemProps) {
  const selectedIndicator = selected ? (
    <CheckIcon className="size-4 shrink-0 text-primary" aria-hidden="true" />
  ) : null

  return (
    <div
      ref={ref}
      role="option"
      data-slot="combobox-item"
      aria-selected={selected}
      aria-disabled={disabled || undefined}
      data-highlighted={highlighted ? 'true' : undefined}
      className={cn(
        'flex min-h-10 w-full cursor-pointer items-center justify-between gap-2 rounded-tactile px-3 py-2 text-left text-sm transition-colors select-none',
        highlighted && !disabled && 'bg-accent text-foreground',
        selected && 'font-semibold text-foreground',
        disabled && 'cursor-not-allowed opacity-50',
        className,
      )}
      {...props}
    >
      <span className="truncate">{children}</span>
      {selectedIndicator}
    </div>
  )
}

export type ComboboxEmptyProps = HTMLAttributes<HTMLDivElement>

export function ComboboxEmpty({ className, ...props }: ComboboxEmptyProps) {
  return (
    <div
      data-slot="combobox-empty"
      className={cn('px-3 py-6 text-center text-sm text-muted-foreground', className)}
      {...props}
    />
  )
}

export type ComboboxProps = {
  options: readonly ComboboxOption[]
  value: string
  onValueChange: (value: string) => void
  placeholder?: string
  searchPlaceholder?: string
  emptyMessage?: string
  id?: string
  name?: string
  disabled?: boolean
  className?: string
  contentClassName?: string
  'aria-label'?: string
  'aria-labelledby'?: string
  'aria-describedby'?: string
  'aria-invalid'?: boolean | 'true' | 'false'
  'aria-required'?: boolean | 'true' | 'false'
  searchable?: boolean
  defaultOpen?: boolean
  ref?: Ref<HTMLButtonElement>
}

const VIEWPORT_PADDING = 8
const SIDE_OFFSET = 6

function findNextEnabledIndex(
  options: readonly ComboboxOption[],
  startIndex: number,
  direction: 1 | -1,
): number {
  if (options.length === 0) return -1
  for (let step = 1; step <= options.length; step++) {
    const idx = (startIndex + direction * step + options.length) % options.length
    if (!options[idx]?.disabled) return idx
  }
  return -1
}

function findFirstEnabledIndex(options: readonly ComboboxOption[]): number {
  return options.findIndex((option) => !option.disabled)
}

function findLastEnabledIndex(options: readonly ComboboxOption[]): number {
  for (let idx = options.length - 1; idx >= 0; idx--) {
    if (!options[idx]?.disabled) return idx
  }
  return -1
}

function filterOptionsByQuery(
  options: readonly ComboboxOption[],
  query: string,
): readonly ComboboxOption[] {
  const normalizedQuery = query.trim().toLowerCase()
  if (normalizedQuery.length === 0) return options
  return options.filter((option) => {
    if (option.label.toLowerCase().includes(normalizedQuery)) return true
    return option.keywords?.some((keyword) => keyword.toLowerCase().includes(normalizedQuery))
  })
}

function resolveInitialIndex(
  options: readonly ComboboxOption[],
  value: string | undefined,
  initialHighlight: 'selected' | 'first' | 'last',
): number {
  if (initialHighlight === 'last') return findLastEnabledIndex(options)
  if (initialHighlight === 'first') return findFirstEnabledIndex(options)
  const selectedIdx = options.findIndex((option) => option.value === value && !option.disabled)
  return selectedIdx >= 0 ? selectedIdx : findFirstEnabledIndex(options)
}

function normalizeAriaBoolean(value: boolean | 'true' | 'false' | undefined) {
  return value === true || value === 'true' ? ('true' as const) : undefined
}

function buildPopupStyle(
  mounted: boolean,
  coords: { top: number; left: number; minWidth: number } | null,
  isClosing: boolean,
) {
  if (!mounted) return undefined
  return {
    position: 'fixed' as const,
    top: coords?.top ?? -9999,
    left: coords?.left ?? -9999,
    minWidth: coords?.minWidth,
    maxWidth: 'calc(100vw - 16px)',
    visibility: (coords ? 'visible' : 'hidden') as 'visible' | 'hidden',
    pointerEvents: isClosing ? ('none' as const) : undefined,
  }
}

function ComboboxOptionsContent({
  options,
  value,
  activeIndex,
  listboxId,
  emptyMessage,
  onHighlight,
  onSelect,
}: {
  options: readonly ComboboxOption[]
  value: string | undefined
  activeIndex: number
  listboxId: string
  emptyMessage: string
  onHighlight: (index: number) => void
  onSelect: (value: string) => void
}) {
  if (options.length === 0) {
    return <ComboboxEmpty>{emptyMessage}</ComboboxEmpty>
  }
  return options.map((option, index) => (
    <ComboboxItem
      key={option.value}
      id={`${listboxId}-option-${index}`}
      selected={option.value === value}
      highlighted={index === activeIndex}
      disabled={option.disabled}
      onMouseEnter={() => {
        if (!option.disabled) onHighlight(index)
      }}
      onClick={() => {
        if (!option.disabled) onSelect(option.value)
      }}
    >
      {option.label}
    </ComboboxItem>
  ))
}

function clampToViewport(position: number, size: number, viewportSize: number): number {
  const max = Math.max(VIEWPORT_PADDING, viewportSize - size - VIEWPORT_PADDING)
  return Math.min(Math.max(VIEWPORT_PADDING, position), max)
}

function computeComboboxPosition(
  triggerRect: DOMRect,
  contentWidth: number,
  contentHeight: number,
  lockedSide: 'top' | 'bottom' | null,
): { top: number; left: number; minWidth: number; side: 'top' | 'bottom' } {
  const spaceBelow = window.innerHeight - triggerRect.bottom - SIDE_OFFSET - VIEWPORT_PADDING
  const spaceAbove = triggerRect.top - SIDE_OFFSET - VIEWPORT_PADDING

  let side: 'top' | 'bottom' = lockedSide ?? 'bottom'
  if (!lockedSide && contentHeight > spaceBelow && spaceAbove > spaceBelow) {
    side = 'top'
  }

  const rawTop =
    side === 'bottom'
      ? triggerRect.bottom + SIDE_OFFSET
      : triggerRect.top - contentHeight - SIDE_OFFSET

  return {
    top: clampToViewport(rawTop, contentHeight, window.innerHeight),
    left: clampToViewport(triggerRect.left, contentWidth, window.innerWidth),
    minWidth: triggerRect.width,
    side,
  }
}

type NavKeyAction =
  | { type: 'next' }
  | { type: 'prev' }
  | { type: 'first' }
  | { type: 'last' }
  | { type: 'select' }
  | { type: 'escape' }
  | { type: 'tab' }

function resolveNavKeyAction(key: string, searchable: boolean): NavKeyAction | null {
  switch (key) {
    case 'ArrowDown':
      return { type: 'next' }
    case 'ArrowUp':
      return { type: 'prev' }
    case 'Home':
      return searchable ? null : { type: 'first' }
    case 'End':
      return searchable ? null : { type: 'last' }
    case 'Enter':
      return { type: 'select' }
    case 'Escape':
      return { type: 'escape' }
    case 'Tab':
      return { type: 'tab' }
    default:
      return null
  }
}

function useDocumentDismiss(
  isOpen: boolean,
  triggerRef: RefObject<HTMLButtonElement | null>,
  contentRef: RefObject<HTMLDivElement | null>,
  closePopup: (restoreFocus?: boolean) => void,
) {
  useEffect(() => {
    if (!isOpen || typeof document === 'undefined') return

    const closeOnDocumentEscape = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.preventDefault()
        event.stopPropagation()
        event.stopImmediatePropagation()
        closePopup(true)
      }
    }

    const closeOnOutsidePointerDown = (event: PointerEvent) => {
      const target = event.target
      if (!(target instanceof Node)) return
      if (triggerRef.current?.contains(target)) return
      if (contentRef.current?.contains(target)) return
      closePopup(false)
    }

    document.addEventListener('keydown', closeOnDocumentEscape, true)
    document.addEventListener('pointerdown', closeOnOutsidePointerDown, true)
    return () => {
      document.removeEventListener('keydown', closeOnDocumentEscape, true)
      document.removeEventListener('pointerdown', closeOnOutsidePointerDown, true)
    }
  }, [isOpen, closePopup, triggerRef, contentRef])
}

function usePopupFocus({
  isOpen,
  coords,
  searchable,
  inputRef,
  listboxRef,
}: {
  isOpen: boolean
  coords: object | null
  searchable: boolean
  inputRef: RefObject<HTMLInputElement | null>
  listboxRef: RefObject<HTMLDivElement | null>
}) {
  const hasFocusedPopupRef = useRef(false)
  useEffect(() => {
    if (!isOpen) {
      hasFocusedPopupRef.current = false
      return
    }
    if (!coords || hasFocusedPopupRef.current) return
    hasFocusedPopupRef.current = true
    const focusTarget = searchable ? inputRef.current : listboxRef.current
    focusTarget?.focus({ preventScroll: true })
  }, [coords, isOpen, searchable, inputRef, listboxRef])
}

function useScrollActiveIntoView({
  isOpen,
  activeIndex,
  listboxId,
  listboxRef,
}: {
  isOpen: boolean
  activeIndex: number
  listboxId: string
  listboxRef: RefObject<HTMLDivElement | null>
}) {
  useEffect(() => {
    if (!isOpen || activeIndex < 0) return
    const activeEl = listboxRef.current?.querySelector<HTMLElement>(
      `#${CSS.escape(`${listboxId}-option-${activeIndex}`)}`,
    )
    if (activeEl && typeof activeEl.scrollIntoView === 'function') {
      activeEl.scrollIntoView({ block: 'nearest' })
    }
  }, [isOpen, activeIndex, listboxId, listboxRef])
}

function resolveTriggerKeyAction(key: string): 'first' | 'last' | 'toggle' | null {
  if (key === 'ArrowDown') return 'first'
  if (key === 'ArrowUp') return 'last'
  if (key === 'Enter' || key === ' ') return 'toggle'
  return null
}

type ComboboxCoords = {
  top: number
  left: number
  minWidth: number
  side: 'top' | 'bottom'
}

function useComboboxPositioning({
  isOpen,
  mounted,
  contentRef,
}: {
  isOpen: boolean
  mounted: boolean
  contentRef: RefObject<HTMLDivElement | null>
}) {
  const [coords, setCoords] = useState<ComboboxCoords | null>(null)
  const triggerRef = useRef<HTMLButtonElement | null>(null)
  const positionRef = useRef<HTMLDivElement | null>(null)
  const lockedSideRef = useRef<'top' | 'bottom' | null>(null)

  const updatePosition = useCallback(() => {
    if (typeof window === 'undefined') return
    const triggerEl = triggerRef.current
    const positionEl = positionRef.current ?? contentRef.current
    if (!triggerEl || !positionEl) return

    const triggerRect = triggerEl.getBoundingClientRect()
    const next = computeComboboxPosition(
      triggerRect,
      positionEl.offsetWidth,
      positionEl.offsetHeight,
      lockedSideRef.current,
    )
    lockedSideRef.current = next.side

    setCoords((prev) =>
      prev &&
      prev.top === next.top &&
      prev.left === next.left &&
      prev.minWidth === next.minWidth &&
      prev.side === next.side
        ? prev
        : next,
    )
  }, [contentRef])

  useIsomorphicLayoutEffect(() => {
    if (!isOpen || !mounted) {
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
  }, [isOpen, mounted, updatePosition])

  return { coords, setCoords, triggerRef, positionRef, lockedSideRef }
}

function ComboboxPopup({
  positionRef,
  contentRef,
  inputRef,
  listboxRef,
  mounted,
  coords,
  isClosing,
  contentClassName,
  searchable,
  query,
  searchPlaceholder,
  listboxId,
  activeOptionId,
  ariaLabel,
  ariaLabelledBy,
  onAnimationFinished,
  onQueryChange,
  onKeyDown,
  children,
}: {
  positionRef: Ref<HTMLDivElement>
  contentRef: Ref<HTMLDivElement>
  inputRef: Ref<HTMLInputElement>
  listboxRef: Ref<HTMLDivElement>
  mounted: boolean
  coords: ComboboxCoords | null
  isClosing: boolean
  contentClassName?: string
  searchable: boolean
  query: string
  searchPlaceholder: string
  listboxId: string
  activeOptionId: string | undefined
  ariaLabel?: string
  ariaLabelledBy?: string
  onAnimationFinished: () => void
  onQueryChange: (query: string) => void
  onKeyDown: (event: ReactKeyboardEvent<HTMLElement>) => void
  children: ReactNode
}) {
  const isPositioned = !mounted || Boolean(coords)
  const popupState = isClosing ? 'closed' : isPositioned ? 'open' : undefined

  const popup = (
    <div
      ref={positionRef}
      data-slot="combobox-positioner"
      className={cn('z-60', !mounted && 'absolute mt-1.5 w-full')}
      style={buildPopupStyle(mounted, coords, isClosing)}
    >
      <ComboboxContent
        ref={contentRef}
        data-side={coords?.side ?? 'bottom'}
        data-state={popupState}
        className={cn(!isPositioned && 'opacity-0', contentClassName)}
        onAnimationEnd={(event) => {
          if (event.target !== event.currentTarget) return
          if (isClosing) onAnimationFinished()
        }}
      >
        {searchable ? (
          <ComboboxInput
            ref={inputRef}
            value={query}
            placeholder={searchPlaceholder}
            aria-label={searchPlaceholder}
            aria-controls={listboxId}
            aria-activedescendant={activeOptionId}
            onChange={(event) => onQueryChange(event.target.value)}
            onKeyDown={onKeyDown}
          />
        ) : null}

        <ComboboxList
          ref={listboxRef}
          id={listboxId}
          tabIndex={searchable ? -1 : 0}
          aria-labelledby={ariaLabelledBy}
          aria-label={ariaLabel}
          aria-activedescendant={!searchable ? activeOptionId : undefined}
          onKeyDown={!searchable ? onKeyDown : undefined}
        >
          {children}
        </ComboboxList>
      </ComboboxContent>
    </div>
  )

  return mounted && typeof document !== 'undefined' ? createPortal(popup, document.body) : popup
}

export function Combobox({
  options,
  value,
  onValueChange,
  placeholder = 'Pilih opsi...',
  searchPlaceholder = 'Cari...',
  emptyMessage = 'Tidak ditemukan.',
  id,
  name,
  disabled = false,
  className,
  contentClassName,
  'aria-label': ariaLabel,
  'aria-labelledby': ariaLabelledBy,
  'aria-describedby': ariaDescribedBy,
  'aria-invalid': ariaInvalid,
  'aria-required': ariaRequired,
  searchable = true,
  defaultOpen = false,
  ref,
}: ComboboxProps) {
  const [open, setOpen] = useState(defaultOpen)
  const [isClosing, setIsClosing] = useState(false)
  const [query, setQuery] = useState('')
  const [activeIndex, setActiveIndex] = useState(-1)
  const mounted = useIsClient()
  const listboxId = useId()
  const contentRef = useRef<HTMLDivElement | null>(null)
  const inputRef = useRef<HTMLInputElement | null>(null)
  const listboxRef = useRef<HTMLDivElement | null>(null)

  const isOpen = open && !disabled
  const { coords, setCoords, triggerRef, positionRef, lockedSideRef } = useComboboxPositioning({
    isOpen,
    mounted,
    contentRef,
  })
  const shouldRenderPopup = isOpen || (mounted && isClosing)

  const selectedOption = useMemo(
    () => options.find((option) => option.value === value),
    [options, value],
  )

  const filteredOptions = useMemo(() => {
    if (!searchable) return options
    return filterOptionsByQuery(options, query)
  }, [options, query, searchable])

  const openPopup = useCallback(
    (initialHighlight: 'selected' | 'first' | 'last' = 'selected') => {
      if (disabled) return
      setQuery('')
      setActiveIndex(resolveInitialIndex(options, value, initialHighlight))
      setIsClosing(false)
      setOpen(true)
    },
    [disabled, options, value],
  )

  const finishClosing = useCallback(() => {
    setIsClosing(false)
    lockedSideRef.current = null
    setCoords(null)
  }, [lockedSideRef, setCoords])

  const closePopup = useCallback(
    (restoreFocus = false) => {
      const prefersReducedMotion =
        typeof window !== 'undefined' &&
        typeof window.matchMedia === 'function' &&
        window.matchMedia('(prefers-reduced-motion: reduce)').matches

      if (mounted && open && coords && !prefersReducedMotion) {
        setIsClosing(true)
      } else {
        finishClosing()
      }
      setOpen(false)
      setQuery('')
      if (restoreFocus) {
        triggerRef.current?.focus()
      }
    },
    [coords, finishClosing, mounted, open, triggerRef],
  )

  const selectOption = useCallback(
    (nextValue: string) => {
      onValueChange(nextValue)
      closePopup(true)
    },
    [closePopup, onValueChange],
  )

  useEffect(() => {
    if (!isClosing || typeof window === 'undefined') return
    const timer = window.setTimeout(() => {
      finishClosing()
    }, 200)
    return () => window.clearTimeout(timer)
  }, [finishClosing, isClosing])

  usePopupFocus({ isOpen, coords, searchable, inputRef, listboxRef })
  useScrollActiveIntoView({ isOpen, activeIndex, listboxId, listboxRef })

  useDocumentDismiss(isOpen, triggerRef, contentRef, closePopup)

  const togglePopup = () => {
    if (disabled) return
    if (isOpen) {
      closePopup(false)
    } else {
      openPopup('selected')
    }
  }

  const openPopupOnTriggerKeyDown = (event: ReactKeyboardEvent<HTMLButtonElement>) => {
    if (disabled) return
    const action = resolveTriggerKeyAction(event.key)
    if (!action) return
    event.preventDefault()
    if (action === 'toggle') {
      togglePopup()
    } else if (!isOpen) {
      openPopup(action)
    }
  }

  const navigateOptionsOnKeyDown = (event: ReactKeyboardEvent<HTMLElement>) => {
    const action = resolveNavKeyAction(event.key, searchable)
    if (!action) return
    if (action.type === 'tab') {
      closePopup(false)
      return
    }
    event.preventDefault()
    switch (action.type) {
      case 'next':
        setActiveIndex((prev) => findNextEnabledIndex(filteredOptions, prev, 1))
        break
      case 'prev':
        setActiveIndex((prev) =>
          prev < 0
            ? findLastEnabledIndex(filteredOptions)
            : findNextEnabledIndex(filteredOptions, prev, -1),
        )
        break
      case 'first':
        setActiveIndex(findFirstEnabledIndex(filteredOptions))
        break
      case 'last':
        setActiveIndex(findLastEnabledIndex(filteredOptions))
        break
      case 'select': {
        const activeOption = filteredOptions[activeIndex]
        if (activeOption && !activeOption.disabled) {
          selectOption(activeOption.value)
        }
        break
      }
      case 'escape':
        event.stopPropagation()
        closePopup(true)
        break
    }
  }

  const activeOptionId =
    isOpen && activeIndex >= 0 && filteredOptions[activeIndex]
      ? `${listboxId}-option-${activeIndex}`
      : undefined

  const normalizedAriaInvalid = normalizeAriaBoolean(ariaInvalid)
  const normalizedAriaRequired = normalizeAriaBoolean(ariaRequired)

  const popup = shouldRenderPopup ? (
    <ComboboxPopup
      positionRef={positionRef}
      contentRef={contentRef}
      inputRef={inputRef}
      listboxRef={listboxRef}
      mounted={mounted}
      coords={coords}
      isClosing={isClosing}
      contentClassName={contentClassName}
      searchable={searchable}
      query={query}
      searchPlaceholder={searchPlaceholder}
      listboxId={listboxId}
      activeOptionId={activeOptionId}
      ariaLabel={ariaLabel}
      ariaLabelledBy={ariaLabelledBy}
      onAnimationFinished={finishClosing}
      onQueryChange={(nextQuery) => {
        setQuery(nextQuery)
        setActiveIndex(findFirstEnabledIndex(filterOptionsByQuery(options, nextQuery)))
      }}
      onKeyDown={navigateOptionsOnKeyDown}
    >
      <ComboboxOptionsContent
        options={filteredOptions}
        value={value}
        activeIndex={activeIndex}
        listboxId={listboxId}
        emptyMessage={emptyMessage}
        onHighlight={setActiveIndex}
        onSelect={selectOption}
      />
    </ComboboxPopup>
  ) : null

  const hiddenInput = name ? (
    <input type="hidden" name={name} value={value} disabled={disabled} />
  ) : null
  const triggerLabel = selectedOption ? selectedOption.label : placeholder

  return (
    <div className={cn('relative w-full', !mounted && isOpen && 'z-60')}>
      {hiddenInput}
      <ComboboxTrigger
        ref={composeRefs(triggerRef, ref)}
        id={id}
        data-state={isOpen ? 'open' : 'closed'}
        aria-haspopup="listbox"
        aria-expanded={isOpen}
        aria-controls={listboxId}
        aria-label={ariaLabel}
        aria-labelledby={ariaLabelledBy}
        aria-describedby={ariaDescribedBy}
        aria-invalid={normalizedAriaInvalid}
        aria-required={normalizedAriaRequired}
        disabled={disabled}
        className={className}
        onClick={togglePopup}
        onKeyDown={openPopupOnTriggerKeyDown}
      >
        <span className={cn('min-w-0 truncate', !selectedOption && 'text-muted-foreground')}>
          {triggerLabel}
        </span>
        <ChevronsUpDownIcon className="size-4 shrink-0 text-muted-foreground" aria-hidden="true" />
      </ComboboxTrigger>

      {popup}
    </div>
  )
}
