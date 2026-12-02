import { CheckIcon, CircleAlertIcon, type LucideIcon } from 'lucide-react'
import type { ReactNode } from 'react'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { Skeleton } from '@/components/ui/skeleton'
import { cn } from '@/lib/utils'

export type TableSkeletonProps = {
  rows?: number
  className?: string
}

export function TableSkeleton({ rows = 5, className }: TableSkeletonProps) {
  return (
    <div
      data-slot="table-skeleton"
      className={cn('divide-y divide-border', className)}
      role="status"
      aria-label="Memuat data"
      aria-busy="true"
    >
      {Array.from({ length: rows }, (_, index) => (
        <div
          key={index}
          data-slot="table-skeleton-row"
          className="flex min-h-16 items-center justify-between gap-4 py-3"
        >
          <div className="flex min-w-0 flex-1 items-center gap-3">
            <Skeleton className="size-10 shrink-0 rounded-full" />
            <div className="min-w-0 flex-1 space-y-2">
              <Skeleton className="h-4 w-44 max-w-[65%] rounded-lg" />
              <Skeleton className="h-3 w-32 max-w-[45%] rounded-lg" />
            </div>
          </div>
          <div className="flex shrink-0 items-center gap-3">
            <Skeleton className="hidden h-6 w-20 rounded-full sm:block" />
            <Skeleton className="h-4 w-24 rounded-lg" />
          </div>
        </div>
      ))}
    </div>
  )
}

export type EmptyStateProps = {
  icon?: LucideIcon
  title: string
  description: string
  action?: ReactNode
  className?: string
}

export function EmptyState({ icon: Icon, title, description, action, className }: EmptyStateProps) {
  const iconBadge = Icon ? (
    <div className="mb-3 flex size-12 items-center justify-center rounded-full bg-muted text-muted-foreground">
      <Icon className="size-6" aria-hidden="true" />
    </div>
  ) : null
  const actionNode = action ? <div className="mt-4">{action}</div> : null

  return (
    <Card className={cn('flex flex-col items-center justify-center p-8 text-center', className)}>
      {iconBadge}
      <h2 className="font-display text-lg font-bold tracking-[-0.02em] text-foreground">{title}</h2>
      <p className="mt-1 max-w-md text-sm text-muted-foreground">{description}</p>
      {actionNode}
    </Card>
  )
}

export type ErrorStateProps = {
  title?: string
  description?: string
  retryLabel?: string
  onRetry?: () => void
  className?: string
}

export function ErrorState({
  title = 'Data tidak bisa dimuat',
  description = 'Periksa sambungan lalu coba lagi.',
  retryLabel = 'Coba lagi',
  onRetry,
  className,
}: ErrorStateProps) {
  const retryButton = onRetry ? (
    <Button type="button" variant="outline" className="mt-4" onClick={onRetry}>
      {retryLabel}
    </Button>
  ) : null

  return (
    <Card
      role="alert"
      className={cn('flex flex-col items-center justify-center p-8 text-center', className)}
    >
      <div className="mb-3 flex size-12 items-center justify-center rounded-full bg-destructive-soft text-destructive">
        <CircleAlertIcon className="size-6" aria-hidden="true" />
      </div>
      <h2 className="font-display text-lg font-bold tracking-[-0.02em] text-foreground">{title}</h2>
      <p className="mt-1 max-w-md text-sm text-muted-foreground">{description}</p>
      {retryButton}
    </Card>
  )
}

export type StatusNoticeTone = 'ok' | 'error'

export type StatusNoticeProps = {
  tone: StatusNoticeTone
  text: string
  detail?: string
  onDismiss?: () => void
  className?: string
}

export function StatusNotice({ tone, text, detail, onDismiss, className }: StatusNoticeProps) {
  const isError = tone === 'error'
  const noticeIcon = isError ? (
    <CircleAlertIcon className="size-4" aria-hidden="true" />
  ) : (
    <CheckIcon className="size-4" aria-hidden="true" />
  )
  const detailNode = detail ? (
    <p className="mt-0.5 text-sm font-medium tabular-nums opacity-90">{detail}</p>
  ) : null
  const dismissButton = onDismiss ? (
    <Button
      type="button"
      variant="outline"
      size="sm"
      className={cn(
        'min-h-11 shrink-0 self-end px-4 sm:self-auto',
        isError
          ? 'border-destructive/30 bg-card/80 text-destructive hover:border-destructive/50 hover:bg-card'
          : 'border-income/30 bg-card/80 text-income hover:border-income/50 hover:bg-card',
      )}
      onClick={onDismiss}
    >
      Tutup
    </Button>
  ) : null

  return (
    <div
      role={isError ? 'alert' : 'status'}
      className={cn(
        'flex animate-in flex-col gap-3 rounded-2xl border px-4 py-3 text-sm duration-200 fade-in-0 motion-reduce:animate-none sm:flex-row sm:items-center sm:justify-between',
        isError
          ? 'border-destructive/30 bg-destructive-soft text-destructive'
          : 'border-income/30 bg-income-soft text-income',
        className,
      )}
    >
      <div className="flex min-w-0 items-start gap-3 sm:items-center">
        <div
          className={cn(
            'flex size-8 shrink-0 items-center justify-center rounded-full',
            isError
              ? 'bg-destructive text-destructive-foreground'
              : 'bg-primary text-primary-foreground',
          )}
        >
          {noticeIcon}
        </div>
        <div className="min-w-0">
          <p className="leading-snug font-semibold">{text}</p>
          {detailNode}
        </div>
      </div>
      {dismissButton}
    </div>
  )
}

export type KpiCardSkeletonProps = {
  count?: number
  columnsClassName?: string
  showHint?: boolean
  heroFirst?: boolean
  ariaLabel?: string
  className?: string
}

export function KpiCardSkeleton({
  count = 3,
  columnsClassName = 'grid-cols-1 gap-3 md:grid-cols-3',
  showHint = false,
  heroFirst = false,
  ariaLabel = 'Memuat ringkasan',
  className,
}: KpiCardSkeletonProps) {
  return (
    <div
      data-slot="kpi-card-skeleton"
      role="status"
      aria-label={ariaLabel}
      aria-busy="true"
      className={cn('grid', columnsClassName, className)}
    >
      {Array.from({ length: count }, (_, index) => {
        const isHero = heroFirst && index === 0
        const hintNode = showHint ? (
          <Skeleton className={cn('mt-1 h-5 w-24 rounded-lg', isHero && 'bg-white/20')} />
        ) : null

        return (
          <Card
            key={index}
            className={cn(
              'flex min-w-0 flex-col justify-between p-3.5 sm:p-3 lg:p-4',
              isHero && 'border-primary bg-primary',
            )}
          >
            <div className="flex items-start justify-between gap-2">
              <Skeleton className={cn('h-5 w-28 rounded-lg', isHero && 'bg-white/20')} />
              <Skeleton className={cn('size-8 shrink-0 rounded-full', isHero && 'bg-white/20')} />
            </div>
            <div className="mt-2 min-w-0">
              <Skeleton
                className={cn('h-6.25 w-36 rounded-lg lg:h-7.5', isHero && 'bg-white/20')}
              />
              {hintNode}
            </div>
          </Card>
        )
      })}
    </div>
  )
}

export type ResponsiveListSkeletonProps = {
  rows?: number
  columns?: number
  ariaLabel?: string
  className?: string
}

const SKELETON_HEADER_WIDTHS = ['w-16', 'w-28', 'w-20', 'w-16', 'w-20', 'w-14', 'w-14'] as const

export function ResponsiveListSkeleton({
  rows = 5,
  columns = 5,
  ariaLabel = 'Memuat daftar data',
  className,
}: ResponsiveListSkeletonProps) {
  const safeColumns = Math.max(1, columns)

  return (
    <div
      data-slot="responsive-list-skeleton"
      role="status"
      aria-label={ariaLabel}
      aria-busy="true"
      className={className}
    >
      <Card className="hidden min-w-0 overflow-hidden md:block">
        <div className="flex h-11 items-center justify-between gap-4 border-b border-border px-4">
          {Array.from({ length: safeColumns }, (_, index) => {
            const widthClass = SKELETON_HEADER_WIDTHS[index % SKELETON_HEADER_WIDTHS.length]
            return <Skeleton key={index} className={cn('h-3.5 rounded-lg', widthClass)} />
          })}
        </div>
        <div className="px-4 py-1">
          <TableSkeleton rows={rows} />
        </div>
      </Card>

      <div className="flex flex-col gap-3 md:hidden">
        {Array.from({ length: rows }, (_, index) => (
          <Card key={index} className="p-4">
            <div className="flex items-start justify-between gap-3">
              <div className="flex min-w-0 flex-1 items-start gap-3">
                <Skeleton className="size-10 shrink-0 rounded-full" />
                <div className="min-w-0 flex-1 space-y-2">
                  <Skeleton className="h-4 w-40 max-w-[75%] rounded-lg" />
                  <Skeleton className="h-3 w-48 max-w-[85%] rounded-lg" />
                </div>
              </div>
              <Skeleton className="h-4 w-24 shrink-0 rounded-lg" />
            </div>
            <div className="mt-3 flex items-center justify-between gap-2">
              <Skeleton className="h-6 w-24 rounded-full" />
              <div className="flex items-center gap-1">
                <Skeleton className="size-11 rounded-xl" />
                <Skeleton className="size-11 rounded-xl" />
              </div>
            </div>
          </Card>
        ))}
      </div>
    </div>
  )
}
