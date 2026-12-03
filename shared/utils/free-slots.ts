import { TZDate } from '@date-fns/tz'
import { FREE_SLOTS_DEFAULT_LIMIT } from '../constants'
import { addDaysIso, crossesMidnight, dateRange } from './shifts'
import type { StatusBlock, TimeBlock } from './availability'

export interface BusyEvent extends TimeBlock {
  /** Todo el día: los instantes son medianoches UTC de los días de calendario ocupados. */
  allDay: boolean
}

export interface BusyShift {
  /** `YYYY-MM-DD` en el que empieza el turno. */
  date: string
  startTime: string | null
  endTime: string | null
  /** Solo cuenta en turnos sin horario: `false` los deja libres (p. ej. "Libre"). */
  blocksTime: boolean
}

export interface MemberSchedule {
  userId: string
  events: BusyEvent[]
  shifts: BusyShift[]
  availability: StatusBlock[]
}

export interface FreeSlotsQuery {
  /** `YYYY-MM-DD`, ambos incluidos, en `timezone`. */
  from: string
  to: string
  timezone: string
  durationMinutes: number
  /** Ventana horaria diaria `HH:MM` (hora de pared de `timezone`); el fin es posterior al inicio. */
  windowStart: string
  windowEnd: string
  limit?: number
  /** Nada antes de este instante se propone. Por defecto, ahora. */
  now?: Date
}

export interface FreeSlot {
  /** Hueco común completo dentro de la ventana de ese día. */
  startsAt: Date
  endsAt: Date
  /** Mejor inicio dentro del hueco y su fin (`duración` después). */
  suggestedStart: Date
  suggestedEnd: Date
  /** 0–100; mayor es mejor. */
  score: number
}

const MINUTE_MS = 60_000
const DAY_MS = 86_400_000
const STEP_MS = 30 * MINUTE_MS
const NOW_ROUNDING_MS = 15 * MINUTE_MS

/**
 * Criterio de puntuación (máximo 100), calculado sobre el mejor inicio de cada hueco:
 * - base 40;
 * - fin de semana (sábado/domingo en la zona consultada): +20;
 * - franja del punto medio del plan: tarde-noche 17–22 h +15, 12–17 h +10, 9–12 h +5, resto 0;
 * - cercanía: hasta +15, decreciendo linealmente hasta 14 días desde ahora;
 * - holgura sobrante del hueco sobre la duración: hasta +10 (saturada a 2 h).
 */
export const SCORE = { base: 40, weekend: 20, proximity: 15, slack: 10 } as const
const PROXIMITY_DAYS = 14
const SLACK_CAP_MINUTES = 120

const toMinutes = (time: string) => Number(time.slice(0, 2)) * 60 + Number(time.slice(3, 5))

/** Instante UTC de una hora de pared (`HH:MM`) de un día `YYYY-MM-DD` en `timezone`. */
export function wallToInstant(date: string, time: string, timezone: string): Date {
  const [year, month, day] = date.split('-').map(Number) as [number, number, number]
  const minutes = toMinutes(time)
  return new Date(
    new TZDate(year, month - 1, day, Math.floor(minutes / 60), minutes % 60, 0, timezone).getTime(),
  )
}

function shiftInterval(shift: BusyShift, timezone: string): TimeBlock | null {
  if (shift.startTime && shift.endTime) {
    const endDate = crossesMidnight(shift.startTime, shift.endTime)
      ? addDaysIso(shift.date, 1)
      : shift.date
    return {
      startsAt: wallToInstant(shift.date, shift.startTime, timezone),
      endsAt: wallToInstant(endDate, shift.endTime, timezone),
    }
  }
  if (!shift.blocksTime) return null
  return {
    startsAt: wallToInstant(shift.date, '00:00', timezone),
    endsAt: wallToInstant(addDaysIso(shift.date, 1), '00:00', timezone),
  }
}

function eventInterval(event: BusyEvent, timezone: string): TimeBlock {
  if (!event.allDay) return { startsAt: event.startsAt, endsAt: event.endsAt }
  return {
    startsAt: wallToInstant(event.startsAt.toISOString().slice(0, 10), '00:00', timezone),
    endsAt: wallToInstant(event.endsAt.toISOString().slice(0, 10), '00:00', timezone),
  }
}

/** Intervalos ocupados de un miembro. Un bloque `available` nunca anula eventos ni turnos. */
export function busyIntervals(member: MemberSchedule, timezone: string): TimeBlock[] {
  const intervals: TimeBlock[] = member.events.map((event) => eventInterval(event, timezone))
  for (const shift of member.shifts) {
    const interval = shiftInterval(shift, timezone)
    if (interval) intervals.push(interval)
  }
  for (const block of member.availability) {
    if (block.status !== 'available')
      intervals.push({ startsAt: block.startsAt, endsAt: block.endsAt })
  }
  return intervals.filter((interval) => interval.endsAt.getTime() > interval.startsAt.getTime())
}

/** Une los intervalos que se solapan o se tocan; el resultado queda ordenado. */
export function mergeIntervals(intervals: readonly TimeBlock[]): TimeBlock[] {
  const sorted = [...intervals].sort((a, b) => a.startsAt.getTime() - b.startsAt.getTime())
  const merged: TimeBlock[] = []
  for (const interval of sorted) {
    const last = merged[merged.length - 1]
    if (last && interval.startsAt.getTime() <= last.endsAt.getTime()) {
      if (interval.endsAt.getTime() > last.endsAt.getTime()) last.endsAt = interval.endsAt
    } else {
      merged.push({ startsAt: interval.startsAt, endsAt: interval.endsAt })
    }
  }
  return merged
}

/** Partes de `window` no cubiertas por `busy` (que debe venir fusionado y ordenado). */
export function subtractIntervals(window: TimeBlock, busy: readonly TimeBlock[]): TimeBlock[] {
  const free: TimeBlock[] = []
  let cursor = window.startsAt.getTime()
  const end = window.endsAt.getTime()
  for (const interval of busy) {
    if (interval.endsAt.getTime() <= cursor) continue
    if (interval.startsAt.getTime() >= end) break
    if (interval.startsAt.getTime() > cursor) {
      free.push({ startsAt: new Date(cursor), endsAt: interval.startsAt })
    }
    cursor = Math.max(cursor, interval.endsAt.getTime())
  }
  if (cursor < end) free.push({ startsAt: new Date(cursor), endsAt: new Date(end) })
  return free
}

function timeOfDayBonus(hour: number): number {
  if (hour >= 17 && hour < 22) return 15
  if (hour >= 12 && hour < 17) return 10
  if (hour >= 9 && hour < 12) return 5
  return 0
}

/** Puntuación (0–100) de un plan que empieza en `start` y dura `durationMs` dentro de un hueco de `gapMs`. */
export function scoreSlot(
  start: Date,
  durationMs: number,
  gapMs: number,
  timezone: string,
  now: Date,
): number {
  const middle = new TZDate(start.getTime() + durationMs / 2, timezone)
  const weekday = middle.getDay()
  const days = Math.max(0, (start.getTime() - now.getTime()) / DAY_MS)
  const proximity = SCORE.proximity * (1 - Math.min(days, PROXIMITY_DAYS) / PROXIMITY_DAYS)
  const slackMinutes = Math.min((gapMs - durationMs) / MINUTE_MS, SLACK_CAP_MINUTES)
  const total =
    SCORE.base +
    (weekday === 0 || weekday === 6 ? SCORE.weekend : 0) +
    timeOfDayBonus(middle.getHours()) +
    proximity +
    (SCORE.slack * slackMinutes) / SLACK_CAP_MINUTES
  return Math.round(Math.min(100, Math.max(0, total)))
}

/** Mejor inicio dentro de un hueco: prueba su comienzo, las medias horas y el último inicio posible. */
function bestStart(gap: TimeBlock, durationMs: number, timezone: string, now: Date) {
  const gapStart = gap.startsAt.getTime()
  const gapEnd = gap.endsAt.getTime()
  const latest = gapEnd - durationMs
  const candidates = new Set<number>([gapStart, latest])
  for (let t = Math.ceil(gapStart / STEP_MS) * STEP_MS; t <= latest; t += STEP_MS) candidates.add(t)

  let best: { start: number; score: number } | null = null
  for (const start of [...candidates].sort((a, b) => a - b)) {
    if (start < gapStart || start > latest) continue
    const score = scoreSlot(new Date(start), durationMs, gapEnd - gapStart, timezone, now)
    if (!best || score > best.score) best = { start, score }
  }
  return best!
}

/**
 * Huecos comunes a todos los miembros, de al menos `durationMinutes`, dentro de la ventana horaria
 * diaria. Devuelve los `limit` mejores ordenados por puntuación (y, a igualdad, por fecha).
 */
export function findFreeSlots(
  members: readonly MemberSchedule[],
  query: FreeSlotsQuery,
): FreeSlot[] {
  const { timezone, windowStart, windowEnd } = query
  const now = query.now ?? new Date()
  const durationMs = query.durationMinutes * MINUTE_MS
  const busy = mergeIntervals(members.flatMap((member) => busyIntervals(member, timezone)))
  const earliest = Math.ceil(now.getTime() / NOW_ROUNDING_MS) * NOW_ROUNDING_MS

  const slots: FreeSlot[] = []
  for (const date of dateRange(query.from, query.to)) {
    const window = {
      startsAt: new Date(Math.max(wallToInstant(date, windowStart, timezone).getTime(), earliest)),
      endsAt: wallToInstant(date, windowEnd, timezone),
    }
    if (window.endsAt <= window.startsAt) continue
    for (const gap of subtractIntervals(window, busy)) {
      if (gap.endsAt.getTime() - gap.startsAt.getTime() < durationMs) continue
      const { start, score } = bestStart(gap, durationMs, timezone, now)
      slots.push({
        startsAt: gap.startsAt,
        endsAt: gap.endsAt,
        suggestedStart: new Date(start),
        suggestedEnd: new Date(start + durationMs),
        score,
      })
    }
  }
  return slots
    .sort((a, b) => b.score - a.score || a.startsAt.getTime() - b.startsAt.getTime())
    .slice(0, query.limit ?? FREE_SLOTS_DEFAULT_LIMIT)
}
