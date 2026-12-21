import { getAppTimezone } from '@babehwash-laundry-beta/shared/locale'
import { CalendarIcon, ChevronLeftIcon, ChevronRightIcon } from 'lucide-react'
import { useMemo, useState, type KeyboardEvent } from 'react'
import { Input } from '@/components/ui/input'
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover'
import { cn } from '@/lib/utils'

export type DatePickerProps = {
  value: string
  onChange: (value: string) => void
  id?: string
  name?: string
  placeholder?: string
  disabled?: boolean
  required?: boolean
  min?: string
  max?: string
  className?: string
  defaultOpen?: boolean
  'aria-label'?: string
  'aria-labelledby'?: string
  'aria-describedby'?: string
  'aria-invalid'?: boolean | 'true' | 'false'
  'aria-required'?: boolean | 'true' | 'false'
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

const MONTH_NAME_MAP: Record<string, number> = {
  jan: 1,
  januari: 1,
  january: 1,
  feb: 2,
  februari: 2,
  february: 2,
  mar: 3,
  maret: 3,
  march: 3,
  apr: 4,
  april: 4,
  mei: 5,
  may: 5,
  jun: 6,
  juni: 6,
  june: 6,
  jul: 7,
  juli: 7,
  july: 7,
  agu: 8,
  agustus: 8,
  aug: 8,
  august: 8,
  sep: 9,
  sept: 9,
  september: 9,
  okt: 10,
  oktober: 10,
  oct: 10,
  october: 10,
  nov: 11,
  november: 11,
  des: 12,
  desember: 12,
  dec: 12,
  december: 12,
}

const YMD_PATTERN = /^(\d{4})-(\d{2})-(\d{2})$/
const DMY_SLASH_OR_DASH_PATTERN = /^(\d{1,2})[/-](\d{1,2})[/-](\d{4})$/
const DMY_TEXT_PATTERN = /^(\d{1,2})\s+([A-Za-z]+)\s+(\d{4})$/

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

function toValidYmd(year: number, month: number, day: number): string | null {
  if (!Number.isInteger(year) || !Number.isInteger(month) || !Number.isInteger(day)) return null
  if (year < 1900 || year > 2999 || month < 1 || month > 12 || day < 1) return null
  if (day > daysInMonth(year, month)) return null
  return formatYmd(year, month, day)
}

function parseYmd(ymd: string): { year: number; month: number; day: number } | null {
  const match = YMD_PATTERN.exec(ymd.trim())
  if (!match) return null
  const year = Number(match[1])
  const month = Number(match[2])
  const day = Number(match[3])
  if (!toValidYmd(year, month, day)) return null
  return { year, month, day }
}

function parseYearMonth(ymd: string): YearMonth | null {
  const parsed = parseYmd(ymd)
  if (!parsed) return null
  return { year: parsed.year, month: parsed.month }
}

function parseFlexibleDate(raw: string): string | null {
  const trimmed = raw.trim()
  if (!trimmed) return null

  const ymdMatch = YMD_PATTERN.exec(trimmed)
  if (ymdMatch) {
    return toValidYmd(Number(ymdMatch[1]), Number(ymdMatch[2]), Number(ymdMatch[3]))
  }

  const dmyMatch = DMY_SLASH_OR_DASH_PATTERN.exec(trimmed)
  if (dmyMatch) {
    return toValidYmd(Number(dmyMatch[3]), Number(dmyMatch[2]), Number(dmyMatch[1]))
  }

  const textMatch = DMY_TEXT_PATTERN.exec(trimmed)
  if (textMatch) {
    const [, dayStr, monthStr, yearStr] = textMatch
    if (!dayStr || !monthStr || !yearStr) return null
    const monthNumber = MONTH_NAME_MAP[monthStr.toLowerCase()]
    if (!monthNumber) return null
    return toValidYmd(Number(yearStr), monthNumber, Number(dayStr))
  }

  return null
}

function formatDisplayDate(ymd: string): string {
  const parsed = parseYmd(ymd)
  if (!parsed) return ymd
  const monthShort = MONTH_SHORT_NAMES[parsed.month - 1]
  return `${parsed.day} ${monthShort} ${parsed.year}`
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

export function DatePicker({
  value,
  onChange,
  id,
  name,
  placeholder = 'Pilih tanggal',
  disabled = false,
  required,
  min,
  max,
  className,
  defaultOpen = false,
  'aria-label': ariaLabel,
  'aria-labelledby': ariaLabelledBy,
  'aria-describedby': ariaDescribedBy,
  'aria-invalid': ariaInvalid,
  'aria-required': ariaRequired,
}: DatePickerProps) {
  const todayYmd = useMemo(() => getTodayJakartaYmd(), [])
  const fallbackMonth = useMemo(
    () => parseYearMonth(todayYmd) ?? { year: 2026, month: 1 },
    [todayYmd],
  )

  const [open, setOpen] = useState(defaultOpen)
  const [editingText, setEditingText] = useState<string | null>(null)
  const [viewMonth, setViewMonth] = useState<YearMonth>(
    () => parseYearMonth(value) ?? fallbackMonth,
  )

  const isOpen = open && !disabled
  const formattedValue = value ? formatDisplayDate(value) : ''
  const inputValue = editingText !== null ? editingText : formattedValue

  const applyOpenChange = (nextOpen: boolean) => {
    if (disabled) return
    if (nextOpen) {
      setViewMonth(parseYearMonth(value) ?? fallbackMonth)
    }
    setOpen(nextOpen)
  }

  const updateInputText = (raw: string) => {
    setEditingText(raw)
    if (raw.trim() === '') {
      onChange('')
      return
    }
    const parsed = parseFlexibleDate(raw)
    if (parsed) {
      onChange(parsed)
      const nextYm = parseYearMonth(parsed)
      if (nextYm) setViewMonth(nextYm)
    }
  }

  const commitEditingText = () => {
    if (editingText === null) return
    const trimmed = editingText.trim()
    if (trimmed === '') {
      onChange('')
    } else {
      const parsed = parseFlexibleDate(trimmed)
      if (parsed) {
        onChange(parsed)
      }
    }
    setEditingText(null)
  }

  const processInputKeyDown = (event: KeyboardEvent<HTMLInputElement>) => {
    if (event.key === 'ArrowDown') {
      event.preventDefault()
      applyOpenChange(true)
    } else if (event.key === 'Enter' && editingText !== null) {
      const parsed = parseFlexibleDate(editingText)
      if (parsed) {
        onChange(parsed)
        setEditingText(null)
      }
    }
  }

  const selectCalendarDay = (ymd: string) => {
    onChange(ymd)
    setEditingText(null)
    setOpen(false)
  }

  const totalDays = daysInMonth(viewMonth.year, viewMonth.month)
  const leadingBlanks = firstWeekdayOfMonth(viewMonth.year, viewMonth.month)
  const monthLabel = `${MONTH_FULL_NAMES[viewMonth.month - 1]} ${viewMonth.year}`

  const cells: Array<string | null> = []
  for (let i = 0; i < leadingBlanks; i++) {
    cells.push(null)
  }
  for (let day = 1; day <= totalDays; day++) {
    cells.push(formatYmd(viewMonth.year, viewMonth.month, day))
  }

  const normalizedAriaInvalid =
    ariaInvalid === true || ariaInvalid === 'true' ? ('true' as const) : undefined
  const normalizedAriaRequired =
    required || ariaRequired === true || ariaRequired === 'true' ? ('true' as const) : undefined
  const hiddenInput = name ? (
    <input type="hidden" name={name} value={value} disabled={disabled} />
  ) : null

  return (
    <Popover open={isOpen} onOpenChange={applyOpenChange}>
      <div className="relative flex w-full items-center">
        {hiddenInput}
        <Input
          id={id}
          type="text"
          value={inputValue}
          placeholder={placeholder}
          disabled={disabled}
          required={required}
          aria-label={ariaLabel}
          aria-labelledby={ariaLabelledBy}
          aria-describedby={ariaDescribedBy}
          aria-invalid={normalizedAriaInvalid}
          aria-required={normalizedAriaRequired}
          data-slot="date-picker-input"
          className={cn('h-11 rounded-tactile pr-11 tabular-nums', className)}
          onChange={(event) => updateInputText(event.target.value)}
          onBlur={commitEditingText}
          onKeyDown={processInputKeyDown}
        />
        <PopoverTrigger
          disabled={disabled}
          render={
            <button
              type="button"
              disabled={disabled}
              aria-label="Pilih tanggal"
              data-slot="date-picker-trigger"
              className="absolute top-1/2 right-1.5 flex size-9 -translate-y-1/2 cursor-pointer items-center justify-center rounded-tactile text-muted-foreground transition-colors hover:bg-accent hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none disabled:cursor-not-allowed disabled:opacity-50"
            >
              <CalendarIcon className="size-4" aria-hidden="true" />
            </button>
          }
        />
      </div>

      <PopoverContent
        align="end"
        sideOffset={8}
        aria-label="Kalender pilih tanggal"
        className="w-auto max-w-[calc(100vw-16px)] p-3.5"
      >
        <div data-slot="date-picker-calendar" className="w-63">
          <div className="mb-2.5 flex items-center justify-between gap-2">
            <button
              type="button"
              aria-label="Bulan sebelumnya"
              className="flex size-9 cursor-pointer items-center justify-center rounded-4xl text-foreground transition-colors hover:bg-accent focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
              onClick={() => setViewMonth((prev) => addMonths(prev, -1))}
            >
              <ChevronLeftIcon className="size-4" aria-hidden="true" />
            </button>
            <p className="font-display text-sm font-semibold text-foreground">{monthLabel}</p>
            <button
              type="button"
              aria-label="Bulan berikutnya"
              className="flex size-9 cursor-pointer items-center justify-center rounded-4xl text-foreground transition-colors hover:bg-accent focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
              onClick={() => setViewMonth((prev) => addMonths(prev, 1))}
            >
              <ChevronRightIcon className="size-4" aria-hidden="true" />
            </button>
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

          <div className="grid grid-cols-7 gap-y-0.5" role="grid" aria-label={monthLabel}>
            {cells.map((ymd, index) => {
              if (!ymd) {
                return <span key={`blank-${index}`} className="size-9" aria-hidden="true" />
              }

              const isSelected = Boolean(value && ymd === value)
              const isToday = ymd === todayYmd
              const isOutOfBounds = Boolean((min && ymd < min) || (max && ymd > max))
              const dayNumber = Number(ymd.slice(8, 10))

              return (
                <button
                  key={ymd}
                  type="button"
                  disabled={isOutOfBounds}
                  data-date={ymd}
                  aria-label={formatDisplayDate(ymd)}
                  aria-pressed={isSelected}
                  className={cn(
                    'flex size-9 cursor-pointer items-center justify-center rounded-4xl text-sm tabular-nums transition-colors focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none disabled:cursor-not-allowed disabled:opacity-40',
                    isSelected && 'bg-primary font-semibold text-primary-foreground',
                    !isSelected && 'text-foreground hover:bg-accent',
                    !isSelected && isToday && 'font-semibold ring-1 ring-ring/45 ring-inset',
                  )}
                  onClick={() => selectCalendarDay(ymd)}
                >
                  {dayNumber}
                </button>
              )
            })}
          </div>
        </div>
      </PopoverContent>
    </Popover>
  )
}
