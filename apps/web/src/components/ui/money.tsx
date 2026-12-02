import { useEffect, useRef, useState, type HTMLAttributes } from 'react'
import { formatCurrency } from '@/lib/format'
import { cn } from '@/lib/utils'

export type MoneyTone = 'income' | 'expense' | 'capital' | 'neutral'
export type MoneyAlign = 'left' | 'right'

export type MoneyProps = Omit<HTMLAttributes<HTMLSpanElement>, 'children'> & {
  amount: number | bigint | string
  tone?: MoneyTone
  align?: MoneyAlign
  animated?: boolean
}

function prefersReducedMotion(): boolean {
  if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return false
  return window.matchMedia('(prefers-reduced-motion: reduce)').matches
}

function useCountUp(target: number, enabled: boolean, durationMs = 500): number {
  const [displayValue, setDisplayValue] = useState(target)
  const hasMountedRef = useRef(false)
  const currentDisplayRef = useRef(target)

  const shouldBypass = !enabled || !Number.isFinite(target) || prefersReducedMotion()

  useEffect(() => {
    if (shouldBypass) {
      hasMountedRef.current = true
      currentDisplayRef.current = target
      return
    }

    const from = hasMountedRef.current ? currentDisplayRef.current : 0
    hasMountedRef.current = true

    if (from === target) {
      currentDisplayRef.current = target
      return
    }

    if (typeof window === 'undefined' || typeof window.requestAnimationFrame !== 'function') {
      currentDisplayRef.current = target
      return
    }

    let rafId = 0
    let startTime: number | null = null

    const step = (timestamp: number) => {
      if (startTime === null) {
        startTime = timestamp
      }
      const elapsed = timestamp - startTime
      const progress = durationMs <= 0 ? 1 : Math.min(1, elapsed / durationMs)
      const eased = 1 - Math.pow(1 - progress, 3)
      const next = progress >= 1 ? target : from + (target - from) * eased

      currentDisplayRef.current = next
      setDisplayValue(next)

      if (progress < 1) {
        rafId = window.requestAnimationFrame(step)
      }
    }

    rafId = window.requestAnimationFrame(step)

    return () => {
      window.cancelAnimationFrame(rafId)
    }
  }, [target, durationMs, shouldBypass])

  return shouldBypass ? target : displayValue
}

function isZeroAmount(amount: number | bigint | string): boolean {
  if (typeof amount === 'bigint') return amount === 0n
  if (typeof amount === 'number') return !Number.isFinite(amount) || Math.round(amount) === 0
  const trimmed = amount.trim()
  if (!trimmed) return true
  if (/^-?\d+$/.test(trimmed)) return BigInt(trimmed) === 0n
  const num = Number(trimmed)
  return !Number.isFinite(num) || Math.round(num) === 0
}

function parseFiniteMinor(amount: number | bigint | string): number | null {
  if (typeof amount === 'bigint') {
    const num = Number(amount)
    return Number.isSafeInteger(num) ? num : null
  }
  if (typeof amount === 'number') {
    if (!Number.isFinite(amount)) return null
    const rounded = Math.round(amount)
    return Number.isSafeInteger(rounded) ? rounded : null
  }
  const trimmed = amount.trim()
  if (!trimmed) return 0
  if (/^-?\d+$/.test(trimmed)) {
    const num = Number(BigInt(trimmed))
    return Number.isSafeInteger(num) ? num : null
  }
  const parsed = Number(trimmed)
  if (!Number.isFinite(parsed)) return null
  const rounded = Math.round(parsed)
  return Number.isSafeInteger(rounded) ? rounded : null
}

const toneClasses: Record<MoneyTone, string> = {
  income: 'text-income',
  expense: 'text-destructive',
  capital: 'text-capital',
  neutral: 'text-foreground',
}

export function Money({
  amount,
  tone = 'neutral',
  align = 'right',
  animated = false,
  className,
  ...props
}: MoneyProps) {
  const zero = isZeroAmount(amount)
  const parsedMinor = animated ? parseFiniteMinor(amount) : null
  const animatedMinor = useCountUp(parsedMinor ?? 0, Boolean(animated && parsedMinor !== null))
  const formatted =
    animated && parsedMinor !== null
      ? formatCurrency(Math.round(animatedMinor))
      : formatCurrency(amount)

  return (
    <span
      className={cn(
        'inline-block whitespace-nowrap tabular-nums',
        align === 'right' ? 'text-right' : 'text-left',
        zero ? 'text-muted-foreground' : toneClasses[tone],
        className,
      )}
      {...props}
    >
      {formatted}
    </span>
  )
}

export type AnimatedNumberProps = Omit<HTMLAttributes<HTMLSpanElement>, 'children'> & {
  value: number
  format?: (value: number) => string
  durationMs?: number
}

function defaultNumberFormat(value: number): string {
  return Math.round(value).toLocaleString('id-ID')
}

export function AnimatedNumber({
  value,
  format = defaultNumberFormat,
  durationMs = 500,
  className,
  ...props
}: AnimatedNumberProps) {
  const safeTarget = Number.isFinite(value) ? value : 0
  const animatedValue = useCountUp(safeTarget, Number.isFinite(value), durationMs)

  return (
    <span className={cn('inline-block tabular-nums', className)} {...props}>
      {format(animatedValue)}
    </span>
  )
}
