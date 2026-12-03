import { TZDate } from '@date-fns/tz'
import { RRule, type Options } from 'rrule'
import type { RecurrenceRule } from '../types/api'

const FREQUENCIES = {
  daily: RRule.DAILY,
  weekly: RRule.WEEKLY,
  monthly: RRule.MONTHLY,
  yearly: RRule.YEARLY,
} as const

const DAY_MS = 86_400_000

export interface SeriesBase {
  startsAt: Date
  endsAt: Date
  allDay: boolean
  timezone: string
  recurrence: RecurrenceRule
}

export interface Occurrence {
  startsAt: Date
  endsAt: Date
}

/**
 * rrule trabaja en "UTC flotante": los campos de la hora de pared se guardan como si fueran UTC.
 * Así la repetición respeta la hora local aunque cambie el horario de verano.
 */
function toFloating(instant: Date, series: Pick<SeriesBase, 'allDay' | 'timezone'>): Date {
  if (series.allDay) return instant
  const z = new TZDate(instant.getTime(), series.timezone)
  return new Date(
    Date.UTC(z.getFullYear(), z.getMonth(), z.getDate(), z.getHours(), z.getMinutes()),
  )
}

function fromFloating(floating: Date, series: Pick<SeriesBase, 'allDay' | 'timezone'>): Date {
  if (series.allDay) return floating
  const tz = new TZDate(
    floating.getUTCFullYear(),
    floating.getUTCMonth(),
    floating.getUTCDate(),
    floating.getUTCHours(),
    floating.getUTCMinutes(),
    0,
    series.timezone,
  )
  return new Date(tz.getTime())
}

/** Día de pared (`YYYY-MM-DD`) de un instante en la zona de la serie. */
export function wallDate(instant: Date, series: Pick<SeriesBase, 'allDay' | 'timezone'>): string {
  return toFloating(instant, series).toISOString().slice(0, 10)
}

function buildRule(series: SeriesBase): RRule {
  const { recurrence } = series
  const options: Partial<Options> = {
    freq: FREQUENCIES[recurrence.freq],
    interval: recurrence.interval,
    dtstart: toFloating(series.startsAt, series),
  }
  if (recurrence.freq === 'weekly' && recurrence.weekdays?.length) {
    options.byweekday = [...recurrence.weekdays].sort()
  }
  if (recurrence.count) options.count = recurrence.count
  if (recurrence.until) options.until = new Date(`${recurrence.until}T23:59:59Z`)
  return new RRule(options)
}

/** Ocurrencias de una serie que se solapan con `[from, to)`. */
export function expandSeries(series: SeriesBase, from: Date, to: Date): Occurrence[] {
  const duration = series.endsAt.getTime() - series.startsAt.getTime()
  // El margen de un día cubre la diferencia entre el instante real y el flotante.
  const lower = toFloating(new Date(from.getTime() - duration - DAY_MS), series)
  const upper = toFloating(new Date(to.getTime() + DAY_MS), series)
  return buildRule(series)
    .between(lower, upper, true)
    .map((floating) => {
      const startsAt = fromFloating(floating, series)
      return { startsAt, endsAt: new Date(startsAt.getTime() + duration) }
    })
    .filter((o) => o.startsAt < to && o.endsAt > from)
}

/** Cuántas ocurrencias empiezan estrictamente antes de `before`. */
export function countBefore(series: SeriesBase, before: Date): number {
  return buildRule(series)
    .between(toFloating(series.startsAt, series), toFloating(before, series), true)
    .filter((floating) => fromFloating(floating, series) < before).length
}

/** Comprueba que `instant` es realmente una ocurrencia de la serie. */
export function isOccurrence(series: SeriesBase, instant: Date): boolean {
  const floating = toFloating(instant, series)
  return buildRule(series).between(floating, floating, true).length > 0
}

/** Mueve el instante de inicio de la serie lo mismo que se movió una ocurrencia (en hora de pared). */
export function shiftSeriesStart(
  series: Pick<SeriesBase, 'startsAt' | 'allDay' | 'timezone'>,
  occurrenceStart: Date,
  newOccurrenceStart: Date,
): Date {
  const delta =
    toFloating(newOccurrenceStart, series).getTime() - toFloating(occurrenceStart, series).getTime()
  return fromFloating(new Date(toFloating(series.startsAt, series).getTime() + delta), series)
}

/** Día anterior a una fecha `YYYY-MM-DD`. */
export function previousDay(date: string): string {
  return new Date(new Date(`${date}T00:00:00Z`).getTime() - DAY_MS).toISOString().slice(0, 10)
}
