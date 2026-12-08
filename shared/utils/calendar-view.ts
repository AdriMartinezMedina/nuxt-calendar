import {
  addDays,
  addMonths,
  addWeeks,
  eachDayOfInterval,
  endOfMonth,
  format,
  isValid,
  parse,
  startOfDay,
  startOfMonth,
  startOfWeek,
} from 'date-fns'
import type { EventDTO } from '../types/api'

export const VIEW_MODES = ['month', 'week', 'day', 'agenda'] as const
export type ViewMode = (typeof VIEW_MODES)[number]

export const AGENDA_DAYS = 30
/** Primer día de la semana: 1 = lunes (por defecto), 0 = domingo. */
export type WeekStartsOn = 0 | 1

export function parseViewMode(value: unknown): ViewMode {
  return VIEW_MODES.find((mode) => mode === value) ?? 'month'
}

export function toDateParam(date: Date): string {
  return format(date, 'yyyy-MM-dd')
}

/** Interpreta `YYYY-MM-DD` como día local; si no es válido, usa `fallback`. */
export function parseDateParam(value: unknown, fallback: Date = new Date()): Date {
  if (typeof value === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(value)) {
    const parsed = parse(value, 'yyyy-MM-dd', new Date())
    if (isValid(parsed)) return parsed
  }
  return startOfDay(fallback)
}

/** Rango visible: `from` inclusivo y `to` exclusivo, siempre a medianoche local. */
export function visibleRange(
  view: ViewMode,
  anchor: Date,
  weekStartsOn: WeekStartsOn = 1,
): { from: Date; to: Date } {
  const WEEK = { weekStartsOn }
  const day = startOfDay(anchor)
  switch (view) {
    case 'month':
      return {
        from: startOfWeek(startOfMonth(day), WEEK),
        to: addDays(startOfWeek(endOfMonth(day), WEEK), 7),
      }
    case 'week': {
      const from = startOfWeek(day, WEEK)
      return { from, to: addDays(from, 7) }
    }
    case 'day':
      return { from: day, to: addDays(day, 1) }
    case 'agenda':
      return { from: day, to: addDays(day, AGENDA_DAYS) }
  }
}

export function shiftAnchor(view: ViewMode, anchor: Date, direction: 1 | -1): Date {
  switch (view) {
    case 'month':
      return addMonths(startOfMonth(anchor), direction)
    case 'week':
      return addWeeks(anchor, direction)
    case 'day':
      return addDays(anchor, direction)
    case 'agenda':
      return addDays(anchor, direction * AGENDA_DAYS)
  }
}

export function daysOf(range: { from: Date; to: Date }): Date[] {
  return eachDayOfInterval({ start: range.from, end: addDays(range.to, -1) })
}

export function formatPeriodTitle(
  view: ViewMode,
  anchor: Date,
  locale: string,
  weekStartsOn: WeekStartsOn = 1,
): string {
  const fmt = (options: Intl.DateTimeFormatOptions, date = anchor) =>
    new Intl.DateTimeFormat(locale, options).format(date)
  switch (view) {
    case 'month':
      return fmt({ month: 'long', year: 'numeric' })
    case 'day':
      return fmt({ weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' })
    case 'week':
    case 'agenda': {
      const { from, to } = visibleRange(view, anchor, weekStartsOn)
      const last = addDays(to, -1)
      return `${fmt({ day: 'numeric', month: 'short' }, from)} – ${fmt({ day: 'numeric', month: 'short', year: 'numeric' }, last)}`
    }
  }
}

/**
 * Intervalo del evento en hora local del navegador. Los eventos de todo el día se
 * guardan como días UTC; aquí se reinterpretan como días locales de calendario.
 */
export function eventSpan(event: Pick<EventDTO, 'allDay' | 'startsAt' | 'endsAt'>) {
  const start = new Date(event.startsAt)
  const end = new Date(event.endsAt)
  if (!event.allDay) return { start, end }
  return {
    start: new Date(start.getUTCFullYear(), start.getUTCMonth(), start.getUTCDate()),
    end: new Date(end.getUTCFullYear(), end.getUTCMonth(), end.getUTCDate()),
  }
}

export function overlapsDay(event: EventDTO, day: Date): boolean {
  const { start, end } = eventSpan(event)
  const dayStart = startOfDay(day)
  return start < addDays(dayStart, 1) && end > dayStart
}

/** Eventos del día: primero los de todo el día, después por hora de inicio. */
export function eventsOnDay(events: EventDTO[], day: Date): EventDTO[] {
  return events
    .filter((event) => overlapsDay(event, day))
    .sort(
      (a, b) =>
        Number(b.allDay) - Number(a.allDay) ||
        eventSpan(a).start.getTime() - eventSpan(b).start.getTime() ||
        a.title.localeCompare(b.title),
    )
}

export interface TimedSegment {
  event: EventDTO
  startMinute: number
  endMinute: number
  column: number
  columns: number
}

const MINUTES_PER_DAY = 24 * 60

/** Reparte en columnas los eventos con hora que se solapan dentro de un día. */
export function layoutDay(events: EventDTO[], day: Date): TimedSegment[] {
  const dayStart = startOfDay(day).getTime()
  const toMinute = (ms: number) => Math.round((ms - dayStart) / 60_000)
  const items = events
    .filter((event) => !event.allDay && overlapsDay(event, day))
    .map((event) => {
      const { start, end } = eventSpan(event)
      return {
        event,
        startMinute: Math.max(0, toMinute(start.getTime())),
        endMinute: Math.min(MINUTES_PER_DAY, toMinute(end.getTime())),
      }
    })
    .sort((a, b) => a.startMinute - b.startMinute || b.endMinute - a.endMinute)

  const result: TimedSegment[] = []
  let cluster: TimedSegment[] = []
  let clusterEnd = -1
  const flush = () => {
    const columns = Math.max(...cluster.map((s) => s.column + 1), 1)
    for (const segment of cluster) segment.columns = columns
    result.push(...cluster)
    cluster = []
  }

  for (const item of items) {
    if (cluster.length > 0 && item.startMinute >= clusterEnd) flush()
    const used = new Set(cluster.filter((s) => s.endMinute > item.startMinute).map((s) => s.column))
    let column = 0
    while (used.has(column)) column += 1
    cluster.push({ ...item, column, columns: 1 })
    clusterEnd = Math.max(clusterEnd, item.endMinute)
  }
  if (cluster.length > 0) flush()
  return result
}

/**
 * Inicio propuesto al pulsar «Nuevo evento»: la próxima hora en punto, pero en el día que el
 * usuario está mirando. En la vista día, ese día; en el resto, hoy si cae en el periodo visible
 * y, si no, el día elegido (el de la URL).
 */
export function defaultEventStart(
  view: ViewMode,
  anchor: Date,
  range: { from: Date; to: Date },
  now: Date = new Date(),
): Date {
  const nextHour = new Date(now)
  nextHour.setHours(now.getHours() + 1, 0, 0, 0)
  const todayVisible = now >= range.from && now < range.to
  if (view !== 'day' && todayVisible) return nextHour
  const day = startOfDay(anchor)
  day.setHours(nextHour.getHours(), 0, 0, 0)
  return day
}
