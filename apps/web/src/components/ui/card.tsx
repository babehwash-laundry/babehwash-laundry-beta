import type { LucideIcon } from 'lucide-react'
import type { HTMLAttributes, ReactNode } from 'react'
import { cn } from '@/lib/utils'

export function Card({ className, ...props }: HTMLAttributes<HTMLDivElement>) {
  return (
    <div
      className={cn('rounded-tactile border border-border bg-card text-card-foreground', className)}
      {...props}
    />
  )
}

export function CardHeader({ className, ...props }: HTMLAttributes<HTMLDivElement>) {
  return <div className={cn('flex flex-col gap-1 p-5 pb-0 sm:p-6 sm:pb-0', className)} {...props} />
}

export type CardTitleProps = HTMLAttributes<HTMLHeadingElement> & {
  as?: 'h2' | 'h3' | 'h4'
}

export function CardTitle({ as: Tag = 'h3', className, ...props }: CardTitleProps) {
  return (
    <Tag
      className={cn('text-lg leading-6 font-semibold tracking-[-0.015em]', className)}
      {...props}
    />
  )
}

export function CardDescription({ className, ...props }: HTMLAttributes<HTMLParagraphElement>) {
  return <p className={cn('text-sm leading-5 text-muted-foreground', className)} {...props} />
}

export function CardContent({ className, ...props }: HTMLAttributes<HTMLDivElement>) {
  return <div className={cn('p-5 sm:p-6', className)} {...props} />
}

export function CardFooter({ className, ...props }: HTMLAttributes<HTMLDivElement>) {
  return (
    <div className={cn('flex items-center gap-2 p-5 pt-0 sm:p-6 sm:pt-0', className)} {...props} />
  )
}

export type KpiCardProps = Omit<HTMLAttributes<HTMLDivElement>, 'title'> & {
  label: string
  value: ReactNode
  hint?: ReactNode
  icon?: LucideIcon
  iconClassName?: string
  valueClassName?: string
  tone?: 'default' | 'hero'
}

export function KpiCard({
  label,
  value,
  hint,
  icon: Icon,
  iconClassName,
  className,
  valueClassName,
  tone = 'default',
  ...props
}: KpiCardProps) {
  const isHero = tone === 'hero'
  const iconBadge = Icon ? (
    <span
      className={cn(
        'inline-flex size-8 shrink-0 items-center justify-center rounded-4xl',
        isHero
          ? 'bg-primary-foreground/15 text-primary-foreground'
          : 'bg-secondary text-secondary-foreground',
        iconClassName,
      )}
    >
      <Icon className="size-4" aria-hidden="true" />
    </span>
  ) : null
  const hintContent = hint ? (
    <p
      className={cn(
        'mt-1 text-sm leading-5',
        isHero ? 'text-primary-foreground/85' : 'text-muted-foreground',
      )}
    >
      {hint}
    </p>
  ) : null

  return (
    <Card
      className={cn(
        'flex min-w-0 flex-col justify-between p-3.5 sm:p-3 lg:p-4',
        isHero && 'border-primary bg-primary text-primary-foreground',
        className,
      )}
      {...props}
    >
      <div className="flex items-start justify-between gap-2">
        <span
          className={cn(
            'min-w-0 text-sm leading-5 font-medium',
            isHero ? 'text-primary-foreground/85' : 'text-muted-foreground',
          )}
        >
          {label}
        </span>
        {iconBadge}
      </div>
      <div className="mt-2 min-w-0">
        <div
          className={cn(
            'min-w-0 font-display text-xl leading-tight font-extrabold tracking-tight tabular-nums sm:text-xl lg:text-2xl',
            isHero && 'text-white [&_span]:text-white',
            valueClassName,
          )}
        >
          {value}
        </div>
        {hintContent}
      </div>
    </Card>
  )
}
