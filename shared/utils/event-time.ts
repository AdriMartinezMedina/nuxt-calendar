import { TZDate } from '@date-fns/tz'

export const DATE_RE = /^\d{4}-\d{2}-\d{2}$/
export const DATETIME_RE = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/

export function isValidTimezone(timezone: string): boolean {
  try {
    new Intl.DateTimeFormat('en', { timeZone: timezone })
    return true
  } catch {
    return false
  }
}

function parseParts(value: string) {
  const [date, time = '00:00'] = value.split('T')
  const [year, month, day] = date!.split('-').map(Number)
  const [hour, minute] = time.split(':').map(Number)
  return { year: year!, month: month! - 1, day: day!, hour: hour!, minute: minute! }
}

export interface EventTimeInput {
  allDay: boolean
  /** `YYYY-MM-DD` (todo el día) o `YYYY-MM-DDTHH:mm` (hora local de `timezone`). */
  start: string
  /** Igual que `start`; en todo el día, es el último día incluido. */
  end: string
  timezone: string
}

/**
 * Convierte la hora de pared introducida por el usuario en instantes UTC.
 * Todo el día: medianoche UTC del primer día hasta medianoche UTC tras el último (exclusivo).
 */
export function resolveEventTimes(input: EventTimeInput): { startsAt: Date; endsAt: Date } {
  const start = parseParts(input.start)
  const end = parseParts(input.end)
  if (input.allDay) {
    return {
      startsAt: new Date(Date.UTC(start.year, start.month, start.day)),
      endsAt: new Date(Date.UTC(end.year, end.month, end.day + 1)),
    }
  }
  const at = (p: typeof start) =>
    new Date(new TZDate(p.year, p.month, p.day, p.hour, p.minute, 0, input.timezone).getTime())
  return { startsAt: at(start), endsAt: at(end) }
}
