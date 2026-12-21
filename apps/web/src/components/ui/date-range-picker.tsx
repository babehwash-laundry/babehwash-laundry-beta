import { getAppTimezone } from '@babehwash-laundry-beta/shared/locale'
import { CalendarIcon, ChevronLeftIcon, ChevronRightIcon, XIcon } from 'lucide-react'
import { useMemo, useState } from 'react'
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover'
import { cn } from '@/lib/utils'

export type DateRange = {
  from: string
  to: string
}

export type DateRangePickerProps = {
  value: DateRange
  onChange: (range: DateRange) => void
  placeholder?: string
  allowClear?: boolean
  disabled?: boolean
  id?: string
  className?: string
  defaultOpen?: boolean
  'aria-label'?: string
  'aria-describedby'?: string
  'aria-invalid'?: boolean | 'true' | 'false'
}

type YearMonth = {
  year: number
  month: number // 1..12
}

const WEEKDAY_LABELS = ['Min', 'Sen', 'Sel', 'Rab', 'Kam', 'Jum', 'Sab'] as const

const MONTH_FULL_NAMES = [
  'Januari',
  'Februari',
  'Maret',
  'April',
  'Mei',
  'Juni',
  'Juli',
  'Agustus',
  'September',
  'Oktober',
  'November',
  'Desember',
] as const

const MONTH_SHORT_NAMES = [
  'Jan',
  'Feb',
  'Mar',
  'Apr',
  'Mei',
  'Jun',
  'Jul',
  'Agu',
  'Sep',
  'Okt',
  'Nov',
  'Des',
] as const

const YMD_PATTERN = /^(\d{4})-(\d{2})-(\d{2})$/

function parseYmd(ymd: string): { year: number; month: number; day: number } | null {
  const match = YMD_PATTERN.exec(ymd.trim())
  if (!match) return null
  const year = Number(match[1])
  const month = Number(match[2])
  const day = Number(match[3])
  if (month < 1 || month > 12 || day < 1 || day > 31) return null
  const maxDay = daysInMonth(year, month)
  if (day > maxDay) return null
  return { year, month, day }
}

function parseYearMonth(ymd: string): YearMonth | null {
  const parsed = parseYmd(ymd)
  if (!parsed) return null
  return { year: parsed.year, month: parsed.month }
}

function daysInMonth(year: number, month: number): number {
  return new Date(Date.UTC(year, month, 0)).getUTCDate()
}

function firstWeekdayOfMonth(year: number, month: number): number {
  return new Date(Date.UTC(year, month - 1, 1)).getUTCDay()
}

function addMonths({ year, month }: YearMonth, delta: number): YearMonth {
  const totalMonths = year * 12 + (month - 1) + delta
  const nextYear = Math.floor(totalMonths / 12)
  const nextMonth = ((totalMonths % 12) + 12) % 12
  return { year: nextYear, month: nextMonth + 1 }
}

function formatYmd(year: number, month: number, day: number): string {
  return `${String(year).padStart(4, '0')}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`
}

function formatDisplayDate(ymd: string): string {
  const parsed = parseYmd(ymd)
  if (!parsed) return ymd
  const monthShort = MONTH_SHORT_NAMES[parsed.month - 1]
  return `${parsed.day} ${monthShort} ${parsed.year}`
}

function formatRangeLabel(
  value: DateRange,
  placeholder: string,
): { text: string; isEmpty: boolean } {
  const from = value.from.trim()
  const to = value.to.trim()
  if (from && to) {
    return {
      text:
        from === to
          ? formatDisplayDate(from)
          : `${formatDisplayDate(from)} - ${formatDisplayDate(to)}`,
      isEmpty: false,
    }
  }
  if (from) {
    return { text: `Dari ${formatDisplayDate(from)}`, isEmpty: false }
  }
  if (to) {
    return { text: `Sampai ${formatDisplayDate(to)}`, isEmpty: false }
  }
  return { text: placeholder, isEmpty: true }
}

function getTodayJakartaYmd(): string {
  try {
    return new Intl.DateTimeFormat('en-CA', {
      timeZone: getAppTimezone(),
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
    }).format(new Date())
  } catch {
    const now = new Date()
    return formatYmd(now.getUTCFullYear(), now.getUTCMonth() + 1, now.getUTCDate())
  }
}

type MonthGridProps = {
  yearMonth: YearMonth
  activeFrom: string
  activeTo: string
  todayYmd: string
  onSelectDay: (ymd: string) => void
  onHoverDay: (ymd: string | null) => void
  onPrevMonth?: () => void
  onNextMonth?: () => void
  showNextOnMobile?: boolean
  className?: string
}

function MonthGrid({
  yearMonth,
  activeFrom,
  activeTo,
  todayYmd,
  onSelectDay,
  onHoverDay,
  onPrevMonth,
  onNextMonth,
  showNextOnMobile = false,
  className,
}: MonthGridProps) {
  const totalDays = daysInMonth(yearMonth.year, yearMonth.month)
  const leadingBlanks = firstWeekdayOfMonth(yearMonth.year, yearMonth.month)
  const monthLabel = `${MONTH_FULL_NAMES[yearMonth.month - 1]} ${yearMonth.year}`

  const cells: Array<string | null> = []
  for (let i = 0; i < leadingBlanks; i++) {
    cells.push(null)
  }
  for (let day = 1; day <= totalDays; day++) {
    cells.push(formatYmd(yearMonth.year, yearMonth.month, day))
  }

  const prevMonthButton = onPrevMonth ? (
    <button
      type="button"
      aria-label="Bulan sebelumnya"
      className="flex size-9 cursor-pointer items-center justify-center rounded-4xl text-foreground transition-colors hover:bg-accent focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
      onClick={onPrevMonth}
    >
      <ChevronLeftIcon className="size-4" aria-hidden="true" />
    </button>
  ) : null

  const nextMonthButton = onNextMonth ? (
    <button
      type="button"
      aria-label="Bulan berikutnya"
      className={cn(
        'size-9 cursor-pointer items-center justify-center rounded-4xl text-foreground transition-colors hover:bg-accent focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none',
        showNextOnMobile ? 'flex md:hidden' : 'flex',
      )}
      onClick={onNextMonth}
    >
      <ChevronRightIcon className="size-4" aria-hidden="true" />
    </button>
  ) : null

  return (
    <div data-slot="date-range-month" className={cn('w-full min-w-63', className)}>
      <div className="mb-2.5 flex items-center justify-between gap-2">
        <div className="w-9 shrink-0">{prevMonthButton}</div>
        <p className="font-display text-sm font-semibold text-foreground">{monthLabel}</p>
        <div className="w-9 shrink-0">{nextMonthButton}</div>
      </div>

      <div className="mb-1 grid grid-cols-7 gap-0.5" aria-hidden="true">
        {WEEKDAY_LABELS.map((weekday) => (
          <span
            key={weekday}
            className="flex h-8 items-center justify-center text-sm font-medium text-muted-foreground"
          >
            {weekday}
          </span>
        ))}
      </div>

      <div
        className="grid grid-cols-7 gap-y-0.5"
        role="grid"
        aria-label={monthLabel}
        onMouseLeave={() => onHoverDay(null)}
      >
        {cells.map((ymd, index) => {
          if (!ymd) {
            return <span key={`blank-${index}`} className="size-9" aria-hidden="true" />
          }

          const isStart = Boolean(activeFrom && ymd === activeFrom)
          const isEnd = Boolean(activeTo && ymd === activeTo)
          const isEdge = isStart || isEnd
          const isInRange = Boolean(activeFrom && activeTo && ymd > activeFrom && ymd < activeTo)
          const isToday = ymd === todayYmd
          const dayNumber = Number(ymd.slice(8, 10))

          return (
            <button
              key={ymd}
              type="button"
              data-date={ymd}
              aria-label={formatDisplayDate(ymd)}
              aria-pressed={isEdge}
              className={cn(
                'flex size-9 cursor-pointer items-center justify-center rounded-4xl text-sm tabular-nums transition-colors focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none',
                isEdge && 'bg-primary font-semibold text-primary-foreground',
                !isEdge &&
                  isInRange &&
                  'rounded-none bg-secondary font-medium text-secondary-foreground',
                !isEdge && !isInRange && 'text-foreground hover:bg-accent',
                !isEdge && isToday && 'font-semibold ring-1 ring-ring/45 ring-inset',
              )}
              onClick={() => onSelectDay(ymd)}
              onMouseEnter={() => onHoverDay(ymd)}
            >
              {dayNumber}
            </button>
          )
        })}
      </div>
    </div>
  )
}

export function DateRangePicker({
  value,
  onChange,
  placeholder = 'Pilih rentang tanggal',
  allowClear = false,
  disabled = false,
  id,
  className,
  defaultOpen = false,
  'aria-label': ariaLabel,
  'aria-describedby': ariaDescribedBy,
  'aria-invalid': ariaInvalid,
}: DateRangePickerProps) {
  const todayYmd = useMemo(() => getTodayJakartaYmd(), [])
  const fallbackMonth = useMemo(
    () => parseYearMonth(todayYmd) ?? { year: 2026, month: 1 },
    [todayYmd],
  )

  const [open, setOpen] = useState(defaultOpen)
  const [viewMonth, setViewMonth] = useState<YearMonth>(
    () => parseYearMonth(value.from) ?? parseYearMonth(value.to) ?? fallbackMonth,
  )
  const [draftStart, setDraftStart] = useState<string | null>(null)
  const [hoveredYmd, setHoveredYmd] = useState<string | null>(null)

  const isOpen = open && !disabled

  const applyOpenChange = (nextOpen: boolean) => {
    if (disabled) return
    if (nextOpen) {
      setViewMonth(parseYearMonth(value.from) ?? parseYearMonth(value.to) ?? fallbackMonth)
    }
    setDraftStart(null)
    setHoveredYmd(null)
    setOpen(nextOpen)
  }

  const selectRangeDay = (clickedYmd: string) => {
    if (draftStart === null) {
      setDraftStart(clickedYmd)
      setHoveredYmd(clickedYmd)
      return
    }

    const nextFrom = clickedYmd < draftStart ? clickedYmd : draftStart
    const nextTo = clickedYmd < draftStart ? draftStart : clickedYmd
    onChange({ from: nextFrom, to: nextTo })
    setDraftStart(null)
    setHoveredYmd(null)
    setOpen(false)
  }

  const { activeFrom, activeTo } = useMemo(() => {
    if (draftStart !== null) {
      if (!hoveredYmd) {
        return { activeFrom: draftStart, activeTo: draftStart }
      }
      return hoveredYmd < draftStart
        ? { activeFrom: hoveredYmd, activeTo: draftStart }
        : { activeFrom: draftStart, activeTo: hoveredYmd }
    }
    return { activeFrom: value.from.trim(), activeTo: value.to.trim() }
  }, [draftStart, hoveredYmd, value.from, value.to])

  const rightMonth = useMemo(() => addMonths(viewMonth, 1), [viewMonth])
  const labelInfo = formatRangeLabel(value, placeholder)
  const showClear = Boolean(allowClear && !disabled && (value.from.trim() || value.to.trim()))

  const normalizedAriaInvalid =
    ariaInvalid === true || ariaInvalid === 'true' ? ('true' as const) : undefined

  const clearButton = showClear ? (
    <button
      type="button"
      aria-label="Hapus rentang tanggal"
      data-slot="date-range-picker-clear"
      className="absolute top-1/2 right-1.5 flex size-8 -translate-y-1/2 cursor-pointer items-center justify-center rounded-4xl text-muted-foreground transition-colors hover:bg-accent hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
      onClick={(event) => {
        event.stopPropagation()
        onChange({ from: '', to: '' })
        setDraftStart(null)
        setHoveredYmd(null)
        setOpen(false)
      }}
    >
      <XIcon className="size-3.5" aria-hidden="true" />
    </button>
  ) : null

  return (
    <Popover open={isOpen} onOpenChange={applyOpenChange}>
      <div className="relative flex w-full items-center">
        <PopoverTrigger
          disabled={disabled}
          render={
            <button
              id={id}
              type="button"
              disabled={disabled}
              aria-label={ariaLabel}
              aria-describedby={ariaDescribedBy}
              aria-invalid={normalizedAriaInvalid}
              data-slot="date-range-picker-trigger"
              className={cn(
                'aria-[invalid=true]:border-expense aria-[invalid=true]:focus-visible:ring-expense/25 flex h-11 w-full cursor-pointer items-center gap-2.5 rounded-tactile border border-input bg-card px-3.5 py-2 text-left text-sm leading-5 font-medium text-foreground transition-colors hover:border-foreground/40 focus-visible:border-ring focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none disabled:cursor-not-allowed disabled:bg-muted/60 disabled:opacity-60',
                showClear && 'pr-10',
                className,
              )}
            >
              <CalendarIcon className="size-4 shrink-0 text-muted-foreground" aria-hidden="true" />
              <span
                className={cn('min-w-0 truncate', labelInfo.isEmpty && 'text-muted-foreground')}
              >
                {labelInfo.text}
              </span>
            </button>
          }
        />

        {clearButton}
      </div>

      <PopoverContent
        side="bottom"
        align="start"
        sideOffset={6}
        aria-label="Pilih rentang tanggal"
        className="w-auto max-w-[calc(100vw-16px)] p-3.5"
      >
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
          <MonthGrid
            yearMonth={viewMonth}
            activeFrom={activeFrom}
            activeTo={activeTo}
            todayYmd={todayYmd}
            showNextOnMobile
            onSelectDay={selectRangeDay}
            onHoverDay={setHoveredYmd}
            onPrevMonth={() => setViewMonth((prev) => addMonths(prev, -1))}
            onNextMonth={() => setViewMonth((prev) => addMonths(prev, 1))}
          />
          <MonthGrid
            yearMonth={rightMonth}
            activeFrom={activeFrom}
            activeTo={activeTo}
            todayYmd={todayYmd}
            className="hidden md:block"
            onSelectDay={selectRangeDay}
            onHoverDay={setHoveredYmd}
            onNextMonth={() => setViewMonth((prev) => addMonths(prev, 1))}
          />
        </div>
      </PopoverContent>
    </Popover>
  )
}
