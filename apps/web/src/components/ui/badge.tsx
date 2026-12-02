import { cva, type VariantProps } from 'class-variance-authority'
import { CircleCheckIcon, TriangleAlertIcon } from 'lucide-react'
import type { HTMLAttributes } from 'react'
import { cn } from '@/lib/utils'

const badgeVariants = cva(
  'inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-sm font-semibold tracking-[-0.005em] whitespace-nowrap transition-[color,box-shadow]',
  {
    variants: {
      variant: {
        income: 'bg-income-soft text-income',
        expense: 'bg-destructive-soft text-destructive',
        capital: 'bg-capital-soft text-capital',
        due: 'bg-warning-soft text-warning',
        muted: 'bg-muted text-muted-foreground',
      },
    },
    defaultVariants: {
      variant: 'muted',
    },
  },
)

export type BadgeVariant = NonNullable<VariantProps<typeof badgeVariants>['variant']>

export type BadgeProps = HTMLAttributes<HTMLSpanElement> & VariantProps<typeof badgeVariants>

export function Badge({ className, variant, ...props }: BadgeProps) {
  return <span className={cn(badgeVariants({ variant }), className)} {...props} />
}

export type StatusBadgeKey =
  | 'income'
  | 'expense'
  | 'capital'
  | 'due'
  | 'muted'
  | 'paid'
  | 'partial'
  | 'unpaid'
  | 'overdue'
  | 'active'
  | 'inactive'
  | 'invited'

const statusConfig: Record<
  StatusBadgeKey,
  { variant: BadgeVariant; label: string; icon?: 'check' | 'alert' }
> = {
  income: { variant: 'income', label: 'Pemasukan' },
  expense: { variant: 'expense', label: 'Pengeluaran' },
  capital: { variant: 'capital', label: 'Modal' },
  due: { variant: 'due', label: 'Jatuh tempo', icon: 'alert' },
  muted: { variant: 'muted', label: 'Belum' },
  paid: { variant: 'income', label: 'Lunas', icon: 'check' },
  partial: { variant: 'due', label: 'Sebagian' },
  unpaid: { variant: 'muted', label: 'Belum' },
  overdue: { variant: 'due', label: 'Jatuh tempo', icon: 'alert' },
  active: { variant: 'income', label: 'Aktif', icon: 'check' },
  inactive: { variant: 'muted', label: 'Nonaktif' },
  invited: { variant: 'due', label: 'Undangan terkirim' },
}

export type StatusBadgeProps = Omit<BadgeProps, 'variant'> & {
  status: StatusBadgeKey
  label?: string
}

export function StatusBadge({ status, label, className, children, ...props }: StatusBadgeProps) {
  const config = statusConfig[status]
  const text = children ?? label ?? config.label
  let statusIcon = null
  if (config.icon === 'check') {
    statusIcon = <CircleCheckIcon className="size-3.5" aria-hidden="true" />
  } else if (config.icon === 'alert') {
    statusIcon = <TriangleAlertIcon className="size-3.5" aria-hidden="true" />
  }

  return (
    <Badge variant={config.variant} className={className} {...props}>
      {statusIcon}
      {text}
    </Badge>
  )
}

export { badgeVariants }
