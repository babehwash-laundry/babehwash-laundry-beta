import { Select as SelectPrimitive } from '@base-ui/react/select'
import { CheckIcon, ChevronDownIcon, ChevronUpIcon } from 'lucide-react'
import { createContext, useContext, type ReactNode } from 'react'
import { cn } from '@/lib/utils'

type SelectA11yContextValue = {
  'aria-invalid'?: boolean | 'true' | 'false'
  'aria-describedby'?: string
}

const SelectA11yContext = createContext<SelectA11yContextValue | null>(null)

export type SelectOption<Value = string> = {
  label: ReactNode
  value: Value
  disabled?: boolean
}

export type SelectProps<
  Value = string,
  Multiple extends boolean | undefined = false,
> = SelectPrimitive.Root.Props<Value, Multiple> & {
  'aria-invalid'?: boolean | 'true' | 'false'
  'aria-describedby'?: string
  'aria-required'?: boolean | 'true' | 'false'
}

export function Select<Value = string, Multiple extends boolean | undefined = false>({
  'aria-invalid': ariaInvalid,
  'aria-describedby': ariaDescribedBy,
  'aria-required': ariaRequired,
  required,
  ...props
}: SelectProps<Value, Multiple>) {
  const resolvedRequired =
    required ?? (ariaRequired === true || ariaRequired === 'true' ? true : undefined)

  return (
    <SelectA11yContext.Provider
      value={{
        'aria-invalid': ariaInvalid,
        'aria-describedby': ariaDescribedBy,
      }}
    >
      <SelectPrimitive.Root required={resolvedRequired} {...props} />
    </SelectA11yContext.Provider>
  )
}

export type SelectGroupProps = SelectPrimitive.Group.Props

export function SelectGroup({ className, ...props }: SelectGroupProps) {
  return (
    <SelectPrimitive.Group
      data-slot="select-group"
      className={cn('scroll-my-1 p-0.5', className)}
      {...props}
    />
  )
}

export type SelectValueProps = SelectPrimitive.Value.Props

export function SelectValue({ className, ...props }: SelectValueProps) {
  return (
    <SelectPrimitive.Value
      data-slot="select-value"
      className={cn(
        'flex flex-1 truncate text-left data-placeholder:text-muted-foreground',
        className,
      )}
      {...props}
    />
  )
}

export type SelectTriggerSize = 'sm' | 'default'

export type SelectTriggerProps = SelectPrimitive.Trigger.Props & {
  size?: SelectTriggerSize
}

export function SelectTrigger({
  className,
  size = 'default',
  children,
  'aria-invalid': ariaInvalidProp,
  'aria-describedby': ariaDescribedByProp,
  ...props
}: SelectTriggerProps) {
  const a11yContext = useContext(SelectA11yContext)
  const resolvedAriaInvalid = ariaInvalidProp ?? a11yContext?.['aria-invalid']
  const resolvedAriaDescribedBy = ariaDescribedByProp ?? a11yContext?.['aria-describedby']

  return (
    <SelectPrimitive.Trigger
      data-slot="select-trigger"
      data-size={size}
      aria-invalid={resolvedAriaInvalid}
      aria-describedby={resolvedAriaDescribedBy}
      className={cn(
        'aria-[invalid=true]:border-expense aria-[invalid=true]:focus-visible:ring-expense/25 flex cursor-pointer items-center justify-between gap-2 border bg-card text-left text-sm font-medium whitespace-nowrap text-foreground transition-colors outline-none select-none focus-visible:outline-none disabled:cursor-not-allowed disabled:bg-muted/60 disabled:opacity-60',
        size === 'default' &&
          'h-11 w-full rounded-tactile border-input px-3.5 py-2 leading-5 hover:border-foreground/40 focus-visible:border-ring focus-visible:ring-2 focus-visible:ring-ring/25',
        size === 'sm' &&
          'h-9 w-fit rounded-tactile border-border px-3 py-1.5 hover:bg-muted/60 focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background',
        className,
      )}
      {...props}
    >
      {children}
      <SelectPrimitive.Icon className="flex shrink-0 items-center text-muted-foreground">
        <ChevronDownIcon className="size-4" aria-hidden="true" />
      </SelectPrimitive.Icon>
    </SelectPrimitive.Trigger>
  )
}

export type SelectContentProps = SelectPrimitive.Popup.Props &
  Pick<
    SelectPrimitive.Positioner.Props,
    'align' | 'alignOffset' | 'side' | 'sideOffset' | 'alignItemWithTrigger'
  >

export function SelectContent({
  className,
  children,
  side = 'bottom',
  sideOffset = 4,
  align = 'center',
  alignOffset = 0,
  alignItemWithTrigger = true,
  ...props
}: SelectContentProps) {
  return (
    <SelectPrimitive.Portal>
      <SelectPrimitive.Positioner
        data-slot="select-positioner"
        side={side}
        sideOffset={sideOffset}
        align={align}
        alignOffset={alignOffset}
        alignItemWithTrigger={alignItemWithTrigger}
        className="isolate z-60 select-none"
      >
        <SelectPrimitive.Popup
          data-slot="select-content"
          className={cn(
            'relative max-h-(--available-height) max-w-(--available-width) min-w-(--anchor-width) origin-(--transform-origin) overflow-x-hidden overflow-y-auto rounded-tactile border border-border bg-popover p-1.5 text-popover-foreground shadow-[0_16px_40px_rgba(14,15,12,0.16)] duration-100 outline-none data-[align-trigger=true]:animate-none data-[side=bottom]:slide-in-from-top-2 data-[side=inline-end]:slide-in-from-left-2 data-[side=inline-start]:slide-in-from-right-2 data-[side=left]:slide-in-from-right-2 data-[side=right]:slide-in-from-left-2 data-[side=top]:slide-in-from-bottom-2 data-open:animate-in data-open:fade-in-0 data-open:zoom-in-95 data-closed:animate-out data-closed:fade-out-0 data-closed:zoom-out-95',
            alignItemWithTrigger === false &&
              'data-[side=bottom]:translate-y-1 data-[side=top]:-translate-y-1',
            className,
          )}
          {...props}
        >
          <SelectScrollUpButton />
          <SelectPrimitive.List data-slot="select-list" className="outline-none">
            {children}
          </SelectPrimitive.List>
          <SelectScrollDownButton />
        </SelectPrimitive.Popup>
      </SelectPrimitive.Positioner>
    </SelectPrimitive.Portal>
  )
}

export type SelectLabelProps = SelectPrimitive.GroupLabel.Props

export function SelectLabel({ className, ...props }: SelectLabelProps) {
  return (
    <SelectPrimitive.GroupLabel
      data-slot="select-label"
      className={cn('px-3 py-1.5 text-sm font-semibold text-muted-foreground', className)}
      {...props}
    />
  )
}

export type SelectItemProps = SelectPrimitive.Item.Props

export function SelectItem({ className, children, ...props }: SelectItemProps) {
  return (
    <SelectPrimitive.Item
      data-slot="select-item"
      className={cn(
        'relative flex min-h-10 w-full cursor-pointer items-center justify-between gap-2 rounded-tactile px-3 py-2 text-left text-sm transition-colors outline-none select-none data-highlighted:bg-accent data-highlighted:text-foreground data-selected:font-semibold data-disabled:pointer-events-none data-disabled:cursor-not-allowed data-disabled:opacity-50',
        className,
      )}
      {...props}
    >
      <SelectPrimitive.ItemText className="flex flex-1 items-center gap-2 truncate">
        {children}
      </SelectPrimitive.ItemText>
      <SelectPrimitive.ItemIndicator className="flex shrink-0 items-center justify-center">
        <CheckIcon className="size-4 text-primary" aria-hidden="true" />
      </SelectPrimitive.ItemIndicator>
    </SelectPrimitive.Item>
  )
}

export type SelectSeparatorProps = SelectPrimitive.Separator.Props

export function SelectSeparator({ className, ...props }: SelectSeparatorProps) {
  return (
    <SelectPrimitive.Separator
      data-slot="select-separator"
      className={cn('-mx-1 my-1 h-px bg-border', className)}
      {...props}
    />
  )
}

export type SelectScrollUpButtonProps = SelectPrimitive.ScrollUpArrow.Props

export function SelectScrollUpButton({ className, ...props }: SelectScrollUpButtonProps) {
  return (
    <SelectPrimitive.ScrollUpArrow
      data-slot="select-scroll-up-button"
      className={cn(
        'sticky top-0 z-10 flex w-full cursor-default items-center justify-center bg-popover py-1 text-muted-foreground',
        className,
      )}
      {...props}
    >
      <ChevronUpIcon className="size-4" aria-hidden="true" />
    </SelectPrimitive.ScrollUpArrow>
  )
}

export type SelectScrollDownButtonProps = SelectPrimitive.ScrollDownArrow.Props

export function SelectScrollDownButton({ className, ...props }: SelectScrollDownButtonProps) {
  return (
    <SelectPrimitive.ScrollDownArrow
      data-slot="select-scroll-down-button"
      className={cn(
        'sticky bottom-0 z-10 flex w-full cursor-default items-center justify-center bg-popover py-1 text-muted-foreground',
        className,
      )}
      {...props}
    >
      <ChevronDownIcon className="size-4" aria-hidden="true" />
    </SelectPrimitive.ScrollDownArrow>
  )
}

export type SimpleSelectProps<T extends string = string> = {
  options: readonly SelectOption<T>[]
  value: T
  onValueChange: (value: T) => void
  placeholder?: string
  id?: string
  disabled?: boolean
  ariaLabel?: string
  ariaInvalid?: boolean
  triggerClassName?: string
}

/**
 * Convenience wrapper around Select primitives for flat option lists.
 */
export function SimpleSelect<T extends string = string>({
  options,
  value,
  onValueChange,
  placeholder,
  id,
  disabled,
  ariaLabel,
  ariaInvalid,
  triggerClassName,
}: SimpleSelectProps<T>) {
  return (
    <Select
      items={options}
      value={value}
      disabled={disabled}
      aria-invalid={ariaInvalid}
      onValueChange={(nextValue) => {
        if (nextValue !== null) {
          onValueChange(nextValue)
        }
      }}
    >
      <SelectTrigger id={id} aria-label={ariaLabel} className={triggerClassName}>
        <SelectValue placeholder={placeholder} />
      </SelectTrigger>
      <SelectContent>
        {options.map((option) => (
          <SelectItem key={option.value} value={option.value} disabled={option.disabled}>
            {option.label}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  )
}
