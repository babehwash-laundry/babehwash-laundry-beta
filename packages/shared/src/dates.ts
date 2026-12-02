import { getAppTimezone, resolveTimezone } from './locale'

/** Calendar date `YYYY-MM-DD` in the given (or configured) timezone. */
export function todayIsoDate(timeZone?: string) {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: timeZone ? resolveTimezone(timeZone) : getAppTimezone(),
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(new Date())
}

/** Calendar date `YYYY-MM-DD` in the app timezone (default Asia/Jakarta). Used to reject future invoice issue dates. */
export function jakartaTodayIsoDate() {
  return todayIsoDate()
}
