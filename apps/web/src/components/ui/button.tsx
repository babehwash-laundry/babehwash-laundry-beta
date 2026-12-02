import { Slot } from '@radix-ui/react-slot'
import { cva, type VariantProps } from 'class-variance-authority'
import { LoaderCircleIcon } from 'lucide-react'
import type { ButtonHTMLAttributes, Ref } from 'react'
import { cn } from '@/lib/utils'

const buttonVariants = cva(
  'inline-flex cursor-pointer items-center justify-center gap-2 rounded-xl text-sm font-medium tracking-[-0.01em] whitespace-nowrap transition-[background-color,box-shadow,transform,border-color,color] duration-150 focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background focus-visible:outline-none disabled:pointer-events-none disabled:cursor-not-allowed disabled:opacity-50',
  {
    variants: {
      variant: {
        default:
          'border border-primary/80 bg-primary text-primary-foreground shadow-xs hover:bg-primary/90 active:translate-y-px',
        secondary:
          'border border-border bg-secondary text-secondary-foreground shadow-xs hover:bg-secondary/80 active:translate-y-px',
        outline:
          'border border-input bg-card text-foreground shadow-xs hover:border-foreground/30 hover:bg-accent hover:text-accent-foreground active:translate-y-px',
        ghost: 'text-foreground hover:bg-accent hover:text-accent-foreground active:bg-accent/80',
        destructive:
          'border border-destructive/80 bg-destructive text-destructive-foreground shadow-xs hover:bg-destructive/90 active:translate-y-px',
      },
      size: {
        default: 'h-11 px-5 py-2.5',
        sm: 'h-9 px-4 text-sm',
        lg: 'h-12 px-6 text-base',
        icon: 'size-10',
      },
    },
    defaultVariants: {
      variant: 'default',
      size: 'default',
    },
  },
)

export type ButtonProps = ButtonHTMLAttributes<HTMLButtonElement> &
  VariantProps<typeof buttonVariants> & {
    asChild?: boolean
    loading?: boolean
    ref?: Ref<HTMLButtonElement>
  }

export function Button({
  className,
  variant,
  size,
  asChild = false,
  loading = false,
  disabled,
  children,
  ref,
  ...props
}: ButtonProps) {
  const isDisabled = Boolean(disabled || loading)

  if (asChild) {
    return (
      <Slot
        className={cn(buttonVariants({ variant, size }), className)}
        aria-busy={loading || undefined}
        {...props}
      >
        {children}
      </Slot>
    )
  }

  const loadingIndicator = loading ? (
    <LoaderCircleIcon className="size-4 animate-spin" aria-hidden="true" />
  ) : null

  return (
    <button
      ref={ref}
      className={cn(buttonVariants({ variant, size }), className)}
      disabled={isDisabled}
      aria-busy={loading || undefined}
      {...props}
    >
      {loadingIndicator}
      {children}
    </button>
  )
}

export { buttonVariants }
