import {
  CircleAlertIcon,
  CircleCheckIcon,
  CircleIcon,
  LoaderCircleIcon,
  LogOutIcon,
  RefreshCwIcon,
} from 'lucide-react'
import { useSyncExternalStore } from 'react'
import { AppLogoMark } from '@/components/layout/app-logo'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Skeleton } from '@/components/ui/skeleton'
import {
  formatSeededCountLabel,
  type SetupStepViewItem,
  type WorkspaceSetupPhase,
} from '@/lib/setup'
import { cn } from '@/lib/utils'

const REDUCED_MOTION_QUERY = '(prefers-reduced-motion: reduce)'

function subscribeReducedMotion(onStoreChange: () => void): () => void {
  if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') {
    return () => {}
  }
  const mediaQuery = window.matchMedia(REDUCED_MOTION_QUERY)
  mediaQuery.addEventListener('change', onStoreChange)
  return () => {
    mediaQuery.removeEventListener('change', onStoreChange)
  }
}

function getReducedMotionSnapshot(): boolean {
  if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return false
  return window.matchMedia(REDUCED_MOTION_QUERY).matches
}

function getReducedMotionServerSnapshot(): boolean {
  return false
}

/** Tracks `prefers-reduced-motion: reduce` safely in browser and SSR environments. */
export function usePrefersReducedMotion(): boolean {
  return useSyncExternalStore(
    subscribeReducedMotion,
    getReducedMotionSnapshot,
    getReducedMotionServerSnapshot,
  )
}

export type WorkspaceSetupLoaderProps = {
  organizationName?: string | null
  userEmail?: string | null
  steps: ReadonlyArray<SetupStepViewItem>
  progressPercent: number
  phase: WorkspaceSetupPhase
  errorMessage?: string | null
  onRetry?: () => void
  onSignOut?: () => void
  signingOut?: boolean
  variant?: 'fullscreen' | 'compact'
  className?: string
}

function resolveCopy({
  phase,
  organizationName,
  steps,
}: {
  phase: WorkspaceSetupPhase
  organizationName?: string | null
  steps: ReadonlyArray<SetupStepViewItem>
}): { title: string; subtitle: string; progressLabel: string } {
  const activeStep = steps.find((step) => step.status === 'running')
  const orgSuffix = organizationName ? ` untuk ${organizationName}` : ''

  switch (phase) {
    case 'loading':
      return {
        title: 'Menyiapkan ruang kerja',
        subtitle: `Memeriksa data awal yang perlu disiapkan${orgSuffix}.`,
        progressLabel: 'Memeriksa tahapan',
      }
    case 'running':
      return {
        title: 'Menyiapkan data awal',
        subtitle: activeStep
          ? `Sedang memproses ${activeStep.label.toLowerCase()}${orgSuffix}.`
          : `Data awal sedang disiapkan satu per satu${orgSuffix}.`,
        progressLabel: activeStep ? `Memproses ${activeStep.label.toLowerCase()}` : 'Berjalan',
      }
    case 'finalizing':
      return {
        title: 'Menyelesaikan penyiapan',
        subtitle: 'Memperbarui sesi dan membuka dasbor Anda.',
        progressLabel: 'Menyelesaikan',
      }
    case 'complete':
      return {
        title: 'Ruang kerja siap digunakan',
        subtitle: `Semua data awal${orgSuffix} berhasil disiapkan. Mengalihkan ke dasbor.`,
        progressLabel: 'Selesai',
      }
    case 'error':
      return {
        title: 'Penyiapan terhenti',
        subtitle: 'Terjadi kendala saat menyiapkan data awal. Coba lagi untuk melanjutkan.',
        progressLabel: 'Terhenti',
      }
  }
}

function StepStatusIcon({ status }: { status: SetupStepViewItem['status'] }) {
  switch (status) {
    case 'done':
      return <CircleCheckIcon className="size-5 shrink-0 text-income" aria-hidden="true" />
    case 'running':
      return (
        <LoaderCircleIcon
          className="size-5 shrink-0 animate-spin text-primary motion-reduce:animate-none"
          aria-hidden="true"
        />
      )
    case 'error':
      return <CircleAlertIcon className="size-5 shrink-0 text-destructive" aria-hidden="true" />
    case 'pending':
    default:
      return <CircleIcon className="size-5 shrink-0 text-muted-foreground/60" aria-hidden="true" />
  }
}

function SetupStepList({
  steps,
  phase,
}: {
  steps: ReadonlyArray<SetupStepViewItem>
  phase: WorkspaceSetupPhase
}) {
  if (steps.length === 0 && (phase === 'loading' || phase === 'running')) {
    return (
      <div className="space-y-2.5" role="status" aria-label="Memuat tahapan penyiapan">
        <Skeleton className="h-16 w-full rounded-tactile" />
      </div>
    )
  }

  if (steps.length === 0) return null

  return (
    <ul className="space-y-2.5" aria-label="Tahapan penyiapan">
      {steps.map((step) => {
        const isDone = step.status === 'done'
        const isRunning = step.status === 'running'
        const isError = step.status === 'error'
        return (
          <li
            key={step.id}
            aria-current={isRunning ? 'step' : undefined}
            className={cn(
              'flex items-start gap-3 rounded-tactile border px-3.5 py-3 transition-colors motion-reduce:transition-none',
              isDone && 'border-border bg-card text-foreground',
              isRunning && 'border-primary/40 bg-primary/5 text-foreground',
              isError && 'border-destructive/40 bg-destructive-soft/60 text-foreground',
              !isDone &&
                !isRunning &&
                !isError &&
                'border-border/70 bg-muted/40 text-muted-foreground',
            )}
          >
            <div className="mt-0.5 shrink-0">
              <StepStatusIcon status={step.status} />
            </div>
            <div className="min-w-0 flex-1 space-y-0.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span
                  className={cn(
                    'text-sm font-semibold',
                    (isDone || isRunning || isError) && 'text-foreground',
                  )}
                >
                  {step.label}
                </span>
                {isDone ? (
                  <Badge
                    variant="income"
                    className="px-2.5 py-0.5 text-sm font-semibold tabular-nums"
                  >
                    {formatSeededCountLabel(step.seededCount)}
                  </Badge>
                ) : isRunning ? (
                  <span className="text-sm font-medium text-primary">Memproses...</span>
                ) : isError ? (
                  <span className="text-sm font-medium text-destructive">Gagal</span>
                ) : (
                  <span className="text-sm text-muted-foreground">Menunggu</span>
                )}
              </div>
              <p className="text-sm leading-5 text-muted-foreground">
                {isError && step.errorMessage ? step.errorMessage : step.description}
              </p>
            </div>
          </li>
        )
      })}
    </ul>
  )
}

function SetupProgressPanel({
  steps,
  progressPercent,
  phase,
  progressLabel,
  errorMessage,
  onRetry,
  className,
}: {
  steps: ReadonlyArray<SetupStepViewItem>
  progressPercent: number
  phase: WorkspaceSetupPhase
  progressLabel: string
  errorMessage?: string | null
  onRetry?: () => void
  className?: string
}) {
  const clampedPercent = Math.min(100, Math.max(0, Math.round(progressPercent)))
  const barToneClass =
    phase === 'complete' ? 'bg-income' : phase === 'error' ? 'bg-destructive' : 'bg-primary'

  return (
    <section
      className={cn(
        'w-full rounded-tactile border border-foreground/10 bg-card p-5 text-card-foreground shadow-[0_1px_2px_0_rgba(14,15,12,0.08),0_12px_32px_rgba(14,15,12,0.06)] sm:p-6 dark:border-white/12 dark:shadow-[0_1px_2px_0_rgba(0,0,0,0.4),0_14px_32px_rgba(0,0,0,0.42)]',
        className,
      )}
    >
      <div className="space-y-2.5">
        <div className="flex items-baseline justify-between gap-3">
          <span className="text-sm font-medium text-muted-foreground" aria-live="polite">
            {progressLabel}
          </span>
          <span className="font-display text-2xl leading-none font-bold tracking-tight text-foreground tabular-nums">
            {clampedPercent}%
          </span>
        </div>

        <div
          role="progressbar"
          aria-label="Progres penyiapan ruang kerja"
          aria-valuemin={0}
          aria-valuemax={100}
          aria-valuenow={clampedPercent}
          className="h-3 w-full overflow-hidden rounded-tactile border border-border/80 bg-muted"
        >
          <div
            className={cn(
              'h-full rounded-tactile transition-[width] duration-500 ease-out motion-reduce:transition-none',
              barToneClass,
            )}
            style={{ width: `${clampedPercent}%` }}
          />
        </div>
      </div>

      <div className="mt-5">
        <SetupStepList steps={steps} phase={phase} />
      </div>

      {phase === 'error' ? (
        <div
          role="alert"
          className="mt-5 flex flex-col gap-3 rounded-tactile border border-destructive/30 bg-destructive-soft p-4 text-sm text-destructive sm:flex-row sm:items-center sm:justify-between"
        >
          <p className="min-w-0 font-medium">
            {errorMessage ?? 'Terjadi kendala saat menyiapkan data awal.'}
          </p>
          {onRetry ? (
            <Button
              type="button"
              variant="default"
              className="min-h-11 w-full shrink-0 sm:w-auto"
              onClick={onRetry}
            >
              <RefreshCwIcon className="size-4" aria-hidden="true" />
              Coba lagi
            </Button>
          ) : null}
        </div>
      ) : null}
    </section>
  )
}

/**
 * Reusable workspace provisioning progress view.
 * Renders `fullscreen` for `/setup` and `compact` for embedding inside future seeding flows.
 */
export function WorkspaceSetupLoader({
  organizationName,
  userEmail,
  steps,
  progressPercent,
  phase,
  errorMessage,
  onRetry,
  onSignOut,
  signingOut = false,
  variant = 'fullscreen',
  className,
}: WorkspaceSetupLoaderProps) {
  const copy = resolveCopy({ phase, organizationName, steps })

  if (variant === 'compact') {
    return (
      <div className={cn('space-y-4', className)}>
        <div className="space-y-1">
          <h2 className="font-display text-lg font-bold tracking-[-0.02em] text-foreground">
            {copy.title}
          </h2>
          <p className="text-sm leading-relaxed text-muted-foreground" aria-live="polite">
            {copy.subtitle}
          </p>
        </div>
        <SetupProgressPanel
          steps={steps}
          progressPercent={progressPercent}
          phase={phase}
          progressLabel={copy.progressLabel}
          errorMessage={errorMessage}
          onRetry={onRetry}
        />
      </div>
    )
  }

  return (
    <div
      className={cn(
        'relative flex min-h-svh flex-col overflow-x-clip bg-background text-foreground',
        className,
      )}
    >
      {/* Ambient cobalt wash focused behind the provisioning arena to ground the waiting moment. */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 bg-[radial-gradient(ellipse_60%_45%_at_50%_38%,color-mix(in_oklab,var(--primary)_9%,transparent),transparent_72%)] dark:bg-[radial-gradient(ellipse_60%_45%_at_50%_38%,color-mix(in_oklab,var(--primary)_18%,transparent),transparent_72%)]"
      />

      <header className="relative z-10 border-b border-border/80 bg-card/75 backdrop-blur-sm">
        <div className="mx-auto flex min-h-14 w-full max-w-4xl items-center justify-between gap-3 px-4 py-2 sm:px-6">
          <div className="flex min-w-0 items-center gap-2.5">
            <AppLogoMark size="md" />
            <span className="truncate font-display text-base font-bold tracking-tight text-foreground">
              Babehwash Laundry
            </span>
          </div>
          {onSignOut ? (
            <div className="flex min-w-0 items-center gap-3">
              {userEmail ? (
                <span className="hidden max-w-[16rem] truncate text-sm text-muted-foreground sm:inline">
                  {userEmail}
                </span>
              ) : null}
              <Button
                type="button"
                variant="outline"
                size="sm"
                loading={signingOut}
                className="min-h-11 shrink-0 sm:min-h-9"
                onClick={onSignOut}
              >
                <LogOutIcon className="size-4" aria-hidden="true" />
                Keluar
              </Button>
            </div>
          ) : null}
        </div>
      </header>

      <main className="relative z-10 mx-auto flex w-full max-w-lg flex-1 flex-col items-center justify-center px-5 py-10 sm:px-6 sm:py-14">
        <div className="mb-6 flex flex-col items-center gap-4 text-center">
          <AppLogoMark
            size="lg"
            className="shadow-[0_6px_20px_color-mix(in_oklab,var(--primary)_28%,transparent)]"
          />
          <div className="space-y-1.5">
            <h1 className="font-display text-2xl font-bold tracking-tight text-foreground sm:text-3xl">
              {copy.title}
            </h1>
            <p
              className="max-w-md text-sm leading-relaxed text-muted-foreground sm:text-base"
              aria-live="polite"
            >
              {copy.subtitle}
            </p>
          </div>
        </div>

        <SetupProgressPanel
          steps={steps}
          progressPercent={progressPercent}
          phase={phase}
          progressLabel={copy.progressLabel}
          errorMessage={errorMessage}
          onRetry={onRetry}
        />
      </main>
    </div>
  )
}
