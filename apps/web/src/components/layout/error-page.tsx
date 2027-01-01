import { Link, type LinkProps } from '@tanstack/react-router'
import { useId, type CSSProperties, type ReactNode } from 'react'
import { Button } from '@/components/ui/button'
import { cn } from '@/lib/utils'
import { ApiClientRequestError } from '@/services/http'

const WAVE_VIEWBOX_WIDTH = 1440
const WAVE_VIEWBOX_HEIGHT = 900
const WAVE_LINE_COUNT = 34
const WAVE_SAMPLE_STEP = 20
const WAVE_OVERSCAN = 40

export const ERROR_ACTIONS = {
  backToHome: 'Kembali ke beranda',
  backToDashboard: 'Kembali ke ringkasan',
  retry: 'Coba lagi',
  reloadPage: 'Muat ulang halaman',
  backToLogin: 'Kembali ke halaman masuk',
  goBack: 'Kembali',
  technicalDetails: 'Detail teknis',
} as const

export const ERROR_STATUS_COPY = {
  '400': {
    title: 'Permintaan tidak valid',
    message: 'Permintaan tidak dapat diproses. Periksa kembali tautan atau data yang Anda kirim.',
  },
  '401': {
    title: 'Sesi perlu masuk kembali',
    message: 'Sesi Anda tidak ditemukan atau sudah berakhir. Silakan masuk untuk melanjutkan.',
  },
  '403': {
    title: 'Anda tidak punya akses',
    message: 'Halaman ini tidak tersedia untuk peran Anda.',
  },
  '404': {
    title: 'Halaman tidak ditemukan',
    message: 'Halaman yang Anda buka mungkin telah dipindahkan atau tidak tersedia.',
  },
  '408': {
    title: 'Waktu permintaan habis',
    message: 'Server membutuhkan waktu terlalu lama untuk merespons. Silakan coba lagi.',
  },
  '429': {
    title: 'Terlalu banyak permintaan',
    message:
      'Anda mengirim terlalu banyak permintaan dalam waktu singkat. Tunggu sebentar lalu coba lagi.',
  },
  '500': {
    title: 'Terjadi kesalahan pada server',
    message:
      'Sistem mengalami kendala saat memproses permintaan Anda. Silakan coba lagi beberapa saat.',
  },
  '502': {
    title: 'Gangguan koneksi layanan',
    message: 'Server menerima respons yang tidak valid dari layanan pendukung. Silakan coba lagi.',
  },
  '503': {
    title: 'Layanan sementara tidak tersedia',
    message: 'Sistem sedang dalam pemeliharaan atau beban tinggi. Silakan coba lagi nanti.',
  },
  '504': {
    title: 'Waktu tunggu server habis',
    message:
      'Layanan pendukung tidak merespons tepat waktu. Silakan muat ulang halaman beberapa saat lagi.',
  },
} as const

export const ERROR_FALLBACK_COPY = {
  title: 'Terjadi kendala',
  message: 'Permintaan Anda belum dapat diselesaikan saat ini. Silakan coba lagi.',
} as const

type WavePathSpec = {
  index: number
  d: string
  strokeOpacity: number
}

function round1(value: number): number {
  return Math.round(value * 10) / 10
}

function round2(value: number): number {
  return Math.round(value * 100) / 100
}

/** Top ribbon edge sweeping from top-left down to a trough (~34%x) and up to a crest (~83%x). */
function computeTopWaveY(x: number): number {
  const t = x / WAVE_VIEWBOX_WIDTH
  const wave = Math.cos(2 * Math.PI * (t - 0.34))
  const leftLift = Math.pow(Math.max(0, 0.34 - t) / 0.34, 1.65) * 285
  return 365 + 220 * wave - leftLift
}

function buildWavePaths(): WavePathSpec[] {
  const paths: WavePathSpec[] = []
  const maxIndex = WAVE_LINE_COUNT - 1

  for (let index = 0; index < WAVE_LINE_COUNT; index += 1) {
    const offsetY = index * 16 + Math.round(index * index * 0.25)
    const segments: string[] = []

    for (let x = -WAVE_OVERSCAN; x <= WAVE_VIEWBOX_WIDTH + WAVE_OVERSCAN; x += WAVE_SAMPLE_STEP) {
      const y = round1(computeTopWaveY(x) + offsetY)
      const cmd = segments.length === 0 ? 'M' : 'L'
      segments.push(`${cmd}${round1(x)} ${y}`)
    }

    const strokeOpacity = round2(0.92 - (index / maxIndex) * 0.44)
    paths.push({
      index,
      d: segments.join(' '),
      strokeOpacity,
    })
  }

  return paths
}

const WAVE_PATHS: readonly WavePathSpec[] = buildWavePaths()

const SCRIM_STYLE: CSSProperties = {
  backgroundImage:
    'radial-gradient(ellipse 46% 40% at 50% 46%, color-mix(in oklab, var(--error-scrim) 84%, transparent) 0%, color-mix(in oklab, var(--error-scrim) 40%, transparent) 58%, transparent 100%)',
}

const PRIMARY_ACTION_CLASS =
  'h-12 min-w-48 rounded-tactile border border-[color-mix(in_oklab,var(--primary)_68%,black)] bg-[color-mix(in_oklab,var(--primary)_82%,black)] px-9 text-[15px] font-semibold text-primary-foreground shadow-sm transition-colors hover:bg-[color-mix(in_oklab,var(--primary)_72%,black)] hover:text-primary-foreground active:bg-[color-mix(in_oklab,var(--primary)_66%,black)] focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background active:translate-y-px dark:border-white/15 dark:bg-[color-mix(in_oklab,var(--primary)_86%,black)] dark:text-white dark:hover:bg-[color-mix(in_oklab,var(--primary)_96%,white_4%)] dark:hover:text-white dark:active:bg-[color-mix(in_oklab,var(--primary)_80%,black)] dark:focus-visible:ring-white/60 dark:focus-visible:ring-offset-(--error-canvas)'

const SECONDARY_ACTION_CLASS =
  'h-12 min-w-44 rounded-tactile border border-border bg-background/80 px-8 text-[15px] font-semibold text-foreground shadow-xs backdrop-blur-xs transition-colors hover:bg-muted hover:text-foreground active:bg-muted/80 focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background active:translate-y-px dark:border-white/20 dark:bg-white/5 dark:text-white dark:hover:bg-white/10 dark:hover:text-white dark:active:bg-white/15 dark:focus-visible:ring-white/60 dark:focus-visible:ring-offset-(--error-canvas)'

const TRANSIENT_ERROR_STATUSES = new Set([408, 429, 500, 502, 503, 504])

function isHttpErrorStatus(value: unknown): value is number {
  return typeof value === 'number' && Number.isInteger(value) && value >= 400 && value <= 599
}

/** Extracts an HTTP error status code (`400..599`) from an unknown error value. */
export function resolveErrorStatus(error: unknown, fallback = 500): number {
  if (error instanceof ApiClientRequestError && isHttpErrorStatus(error.status)) {
    return error.status
  }

  if (typeof error === 'object' && error !== null) {
    const candidate = error as { status?: unknown; statusCode?: unknown }
    if (isHttpErrorStatus(candidate.status)) return candidate.status
    if (isHttpErrorStatus(candidate.statusCode)) return candidate.statusCode
  }

  return fallback
}

/** Deterministic parametric dashed sine-wave ribbon adapted to light and dark themes. */
export function StatusWaveBackground({ className }: { className?: string }) {
  return (
    <div
      aria-hidden="true"
      className={cn(
        'pointer-events-none absolute inset-0 overflow-hidden select-none [--error-scrim:var(--background)] dark:[--error-scrim:var(--error-canvas)]',
        className,
      )}
    >
      <svg
        aria-hidden="true"
        focusable="false"
        viewBox={`0 0 ${WAVE_VIEWBOX_WIDTH} ${WAVE_VIEWBOX_HEIGHT}`}
        preserveAspectRatio="xMidYMid slice"
        className="size-full text-[color-mix(in_oklab,var(--primary)_62%,var(--muted-foreground))] opacity-65 dark:text-[color-mix(in_oklab,var(--primary)_64%,white)] dark:opacity-95"
      >
        <g
          fill="none"
          stroke="currentColor"
          strokeWidth="1.5"
          strokeLinecap="round"
          strokeDasharray="4.5 5.5"
        >
          {WAVE_PATHS.map((wave) => (
            <path key={wave.index} d={wave.d} strokeOpacity={wave.strokeOpacity} />
          ))}
        </g>
      </svg>
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0"
        style={SCRIM_STYLE}
      />
    </div>
  )
}

export type ErrorPageAction = {
  label: string
  to?: string
  href?: string
  onClick?: () => void
  variant?: 'primary' | 'secondary'
}

export type ErrorPageProps = {
  status?: number
  title?: string
  message?: string
  primaryAction?: ErrorPageAction | null
  secondaryAction?: ErrorPageAction | null
  primarySlot?: ReactNode
  secondarySlot?: ReactNode
  detail?: string | null
  embedded?: boolean
  className?: string
}

function reloadCurrentPage() {
  if (typeof window !== 'undefined') {
    window.location.reload()
  }
}

function renderActionButton(action: ErrorPageAction, defaultVariant: 'primary' | 'secondary') {
  const visualVariant = action.variant ?? defaultVariant
  const className = visualVariant === 'primary' ? PRIMARY_ACTION_CLASS : SECONDARY_ACTION_CLASS

  if (action.to !== undefined) {
    return (
      <Button
        variant="ghost"
        render={<Link to={action.to as LinkProps['to']} />}
        onClick={action.onClick}
        className={className}
      >
        {action.label}
      </Button>
    )
  }

  if (action.href !== undefined) {
    return (
      <Button
        variant="ghost"
        render={<a href={action.href} />}
        onClick={action.onClick}
        className={className}
      >
        {action.label}
      </Button>
    )
  }

  return (
    <Button type="button" variant="ghost" onClick={action.onClick} className={className}>
      {action.label}
    </Button>
  )
}

function resolveErrorActions({
  status,
  embedded,
  primaryAction,
  secondaryAction,
  primarySlot,
}: {
  status: number
  embedded: boolean
  primaryAction?: ErrorPageAction | null
  secondaryAction?: ErrorPageAction | null
  primarySlot?: ReactNode
}): { primary: ErrorPageAction | null; secondary: ErrorPageAction | null } {
  const homeLabel = embedded ? ERROR_ACTIONS.backToDashboard : ERROR_ACTIONS.backToHome

  const defaultPrimary: ErrorPageAction =
    status === 401
      ? { label: ERROR_ACTIONS.backToLogin, to: '/login', variant: 'primary' }
      : { label: homeLabel, to: '/', variant: 'primary' }

  const defaultSecondary: ErrorPageAction | null =
    status === 401
      ? { label: homeLabel, to: '/', variant: 'secondary' }
      : TRANSIENT_ERROR_STATUSES.has(status)
        ? { label: ERROR_ACTIONS.reloadPage, onClick: reloadCurrentPage, variant: 'secondary' }
        : null

  const useDefaultActions = primaryAction === undefined && primarySlot === undefined
  const primary = primaryAction === undefined ? defaultPrimary : primaryAction
  const secondary =
    secondaryAction !== undefined ? secondaryAction : useDefaultActions ? defaultSecondary : null

  return { primary, secondary }
}

/** Accessible, theme-adaptive HTTP status error page with parametric dashed wave background. */
export function ErrorPage({
  status = 500,
  title,
  message,
  primaryAction,
  secondaryAction,
  primarySlot,
  secondarySlot,
  detail,
  embedded = false,
  className,
}: ErrorPageProps) {
  const titleId = useId()
  const messageId = useId()
  const statusKey = String(status) as keyof typeof ERROR_STATUS_COPY
  const statusCopy = Object.hasOwn(ERROR_STATUS_COPY, statusKey)
    ? ERROR_STATUS_COPY[statusKey]
    : ERROR_FALLBACK_COPY

  const resolvedTitle = title ?? statusCopy.title
  const resolvedMessage = message ?? statusCopy.message
  const { primary, secondary } = resolveErrorActions({
    status,
    embedded,
    primaryAction,
    secondaryAction,
    primarySlot,
  })

  const primaryNode = primarySlot ?? (primary ? renderActionButton(primary, 'primary') : null)
  const secondaryNode =
    secondarySlot ?? (secondary ? renderActionButton(secondary, 'secondary') : null)

  const trimmedDetail = detail?.trim() ?? ''

  const containerClassName = cn(
    'relative flex w-full flex-col items-center justify-center overflow-hidden bg-background px-6 py-16 text-center text-foreground dark:bg-(--error-canvas) dark:text-white',
    embedded ? 'min-h-[calc(100svh-10rem)] rounded-none border border-border' : 'min-h-svh',
    className,
  )

  const content = (
    <>
      <StatusWaveBackground />
      <div
        role="alert"
        aria-labelledby={titleId}
        aria-describedby={messageId}
        className="relative z-10 flex w-full max-w-2xl -translate-y-3 flex-col items-center sm:-translate-y-5"
      >
        <p className="font-display text-[clamp(5rem,13vw,8.5rem)] leading-none font-bold tracking-[-0.03em] text-foreground tabular-nums dark:text-white">
          {status}
        </p>
        <h1
          id={titleId}
          className="mt-5 text-base font-semibold tracking-[-0.01em] text-foreground sm:mt-6 sm:text-lg dark:text-white"
        >
          {resolvedTitle}
        </h1>
        <p
          id={messageId}
          className="mt-2 max-w-xl text-sm leading-relaxed whitespace-pre-line text-muted-foreground sm:text-base dark:text-white/75"
        >
          {resolvedMessage}
        </p>
        {trimmedDetail.length > 0 ? (
          <details className="mt-5 w-full max-w-xl rounded-tactile border border-border bg-muted/60 text-left text-sm text-foreground backdrop-blur-xs dark:border-white/15 dark:bg-white/5 dark:text-white/85">
            <summary className="cursor-pointer px-4 py-2.5 font-medium select-none">
              {ERROR_ACTIONS.technicalDetails}
            </summary>
            <div className="border-t border-border dark:border-white/10">
              <pre className="max-h-48 overflow-auto px-4 py-3 font-mono text-sm leading-relaxed whitespace-pre-wrap">
                {trimmedDetail}
              </pre>
            </div>
          </details>
        ) : null}
        {primaryNode || secondaryNode ? (
          <div className="mt-9 flex flex-wrap items-center justify-center gap-3 sm:mt-10">
            {primaryNode}
            {secondaryNode}
          </div>
        ) : null}
      </div>
    </>
  )

  if (embedded) {
    return <section className={containerClassName}>{content}</section>
  }

  return <main className={containerClassName}>{content}</main>
}
