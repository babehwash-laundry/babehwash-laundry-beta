import { cva, type VariantProps } from 'class-variance-authority'
import {
  createContext,
  useContext,
  type ComponentProps,
  type HTMLAttributes,
  type MouseEvent,
} from 'react'
import { Button, type ButtonProps } from '@/components/ui/button'
import { Input, type InputProps } from '@/components/ui/input'
import { Textarea, type TextareaProps } from '@/components/ui/textarea'
import { cn } from '@/lib/utils'

type InputGroupA11yContextValue = {
  id?: string
  'aria-required'?: boolean | 'true' | 'false'
  'aria-invalid'?: boolean | 'true' | 'false'
  'aria-describedby'?: string
}

const InputGroupA11yContext = createContext<InputGroupA11yContextValue | null>(null)

export type InputGroupProps = Omit<HTMLAttributes<HTMLDivElement>, 'id'> & {
  id?: string
  'aria-required'?: boolean | 'true' | 'false'
  'aria-invalid'?: boolean | 'true' | 'false'
  'aria-describedby'?: string
}

export function InputGroup({
  className,
  id,
  'aria-required': ariaRequired,
  'aria-invalid': ariaInvalid,
  'aria-describedby': ariaDescribedBy,
  children,
  ...props
}: InputGroupProps) {
  return (
    <InputGroupA11yContext.Provider
      value={{
        id,
        'aria-required': ariaRequired,
        'aria-invalid': ariaInvalid,
        'aria-describedby': ariaDescribedBy,
      }}
    >
      <div
        data-slot="input-group"
        role="group"
        className={cn(
          'group/input-group relative flex h-11 w-full min-w-0 items-center rounded-tactile border border-input bg-card text-sm text-foreground transition-colors outline-none hover:border-foreground/40',
          'has-[>textarea]:h-auto has-[>textarea]:items-stretch',
          'has-[>[data-align=inline-start]]:[&_[data-slot=input-group-control]]:ps-1.5',
          'has-[>[data-align=inline-end]]:[&_[data-slot=input-group-control]]:pe-1.5',
          'has-[>[data-align=block-start]]:h-auto has-[>[data-align=block-start]]:flex-col has-[>[data-align=block-start]]:items-stretch',
          'has-[>[data-align=block-end]]:h-auto has-[>[data-align=block-end]]:flex-col has-[>[data-align=block-end]]:items-stretch',
          'has-[[data-slot=input-group-control]:focus-visible]:border-ring has-[[data-slot=input-group-control]:focus-visible]:ring-2 has-[[data-slot=input-group-control]:focus-visible]:ring-ring/25',
          'has-[[data-slot=input-group-control][aria-invalid=true]]:border-expense has-[[data-slot=input-group-control][aria-invalid=true]]:has-[[data-slot=input-group-control]:focus-visible]:ring-expense/25',
          'has-[[data-slot=input-group-control]:disabled]:cursor-not-allowed has-[[data-slot=input-group-control]:disabled]:bg-muted/60 has-[[data-slot=input-group-control]:disabled]:opacity-60',
          className,
        )}
        {...props}
      >
        {children}
      </div>
    </InputGroupA11yContext.Provider>
  )
}

const inputGroupAddonVariants = cva(
  'flex h-auto shrink-0 cursor-text items-center justify-center gap-1.5 text-sm font-medium text-muted-foreground select-none [&>svg:not([class*="size-"])]:size-4',
  {
    variants: {
      align: {
        'inline-start': 'order-first ps-3.5 pe-0.5',
        'inline-end': 'order-last ps-0.5 pe-2.5 has-[>[data-slot=input-group-button]]:pe-1.5',
        'block-start': 'order-first w-full justify-start px-3.5 pt-2.5 pb-1',
        'block-end': 'order-last w-full justify-start px-3.5 pt-1 pb-2.5',
      },
    },
    defaultVariants: {
      align: 'inline-start',
    },
  },
)

export type InputGroupAddonProps = HTMLAttributes<HTMLDivElement> &
  VariantProps<typeof inputGroupAddonVariants>

export function InputGroupAddon({
  className,
  align = 'inline-start',
  onClick,
  ...props
}: InputGroupAddonProps) {
  const focusControlOnAddonClick = (event: MouseEvent<HTMLDivElement>) => {
    onClick?.(event)
    if (event.defaultPrevented) return
    if ((event.target as HTMLElement).closest('button')) {
      return
    }
    event.currentTarget.parentElement
      ?.querySelector<HTMLElement>('[data-slot=input-group-control]')
      ?.focus()
  }

  return (
    <div
      role="group"
      data-slot="input-group-addon"
      data-align={align}
      className={cn(inputGroupAddonVariants({ align }), className)}
      onClick={focusControlOnAddonClick}
      {...props}
    />
  )
}

const inputGroupButtonVariants = cva('flex items-center gap-1.5 text-sm shadow-none', {
  variants: {
    size: {
      xs: 'h-7 gap-1 rounded-tactile px-2 text-sm font-semibold [&>svg:not([class*="size-"])]:size-3.5',
      sm: 'h-8 gap-1.5 rounded-tactile px-2.5 text-sm font-semibold [&>svg:not([class*="size-"])]:size-3.5',
      'icon-xs': 'size-7 rounded-tactile p-0',
      'icon-sm': 'size-8 rounded-tactile p-0',
    },
  },
  defaultVariants: {
    size: 'xs',
  },
})

export type InputGroupButtonProps = Omit<ButtonProps, 'size'> &
  VariantProps<typeof inputGroupButtonVariants>

export function InputGroupButton({
  className,
  type = 'button',
  variant = 'ghost',
  size = 'xs',
  ...props
}: InputGroupButtonProps) {
  return (
    <Button
      type={type}
      data-slot="input-group-button"
      data-size={size}
      variant={variant}
      className={cn(inputGroupButtonVariants({ size }), className)}
      {...props}
    />
  )
}

export type InputGroupTextProps = ComponentProps<'span'>

export function InputGroupText({ className, ...props }: InputGroupTextProps) {
  return (
    <span
      data-slot="input-group-text"
      className={cn(
        'flex items-center gap-1.5 text-sm font-medium text-muted-foreground [&_svg]:pointer-events-none [&_svg:not([class*="size-"])]:size-4',
        className,
      )}
      {...props}
    />
  )
}

export type InputGroupInputProps = InputProps

export function InputGroupInput({
  className,
  id,
  'aria-required': ariaRequired,
  'aria-invalid': ariaInvalid,
  'aria-describedby': ariaDescribedBy,
  ...props
}: InputGroupInputProps) {
  const a11yContext = useContext(InputGroupA11yContext)

  return (
    <Input
      data-slot="input-group-control"
      id={id ?? a11yContext?.id}
      aria-required={ariaRequired ?? a11yContext?.['aria-required']}
      aria-invalid={ariaInvalid ?? a11yContext?.['aria-invalid']}
      aria-describedby={ariaDescribedBy ?? a11yContext?.['aria-describedby']}
      className={cn(
        'h-full min-w-0 flex-1 rounded-none border-0 bg-transparent px-3.5 py-2 shadow-none hover:border-transparent focus-visible:border-transparent focus-visible:ring-0 disabled:bg-transparent disabled:opacity-100',
        className,
      )}
      {...props}
    />
  )
}

export type InputGroupTextareaProps = TextareaProps

export function InputGroupTextarea({
  className,
  id,
  'aria-required': ariaRequired,
  'aria-invalid': ariaInvalid,
  'aria-describedby': ariaDescribedBy,
  ...props
}: InputGroupTextareaProps) {
  const a11yContext = useContext(InputGroupA11yContext)

  return (
    <Textarea
      data-slot="input-group-control"
      id={id ?? a11yContext?.id}
      aria-required={ariaRequired ?? a11yContext?.['aria-required']}
      aria-invalid={ariaInvalid ?? a11yContext?.['aria-invalid']}
      aria-describedby={ariaDescribedBy ?? a11yContext?.['aria-describedby']}
      className={cn(
        'min-w-0 flex-1 resize-none rounded-none border-0 bg-transparent px-3.5 py-2.5 shadow-none hover:border-transparent focus-visible:border-transparent focus-visible:ring-0 disabled:bg-transparent disabled:opacity-100',
        className,
      )}
      {...props}
    />
  )
}

export { inputGroupAddonVariants, inputGroupButtonVariants }
