import { addDays, addHours, setHours, startOfDay } from 'date-fns'
import type { AvailabilityStatus } from '../types/api'

export interface TimeBlock {
  startsAt: Date
  endsAt: Date
}

export interface StatusBlock extends TimeBlock {
  status: AvailabilityStatus
}

/** Prioridad al resolver el estado: gana el más restrictivo. */
const PRIORITY: Record<AvailabilityStatus, number> = { dnd: 2, busy: 1, available: 0 }

/** Estado de un miembro en `at` (inicio incluido, fin excluido). Sin bloques activos: disponible. */
export function resolveStatus(blocks: readonly StatusBlock[], at: Date): AvailabilityStatus {
  const time = at.getTime()
  let result: AvailabilityStatus = 'available'
  let best = -1
  for (const block of blocks) {
    if (
      block.startsAt.getTime() <= time &&
      time < block.endsAt.getTime() &&
      PRIORITY[block.status] > best
    ) {
      result = block.status
      best = PRIORITY[block.status]
    }
  }
  return result
}

export interface ExistingBlock extends StatusBlock {
  id: string
  note: string | null
}

export interface OverlapPlan {
  /** Bloques que quedan totalmente cubiertos por el nuevo. */
  remove: string[]
  /** Bloques recortados por un extremo. */
  trim: { id: string; startsAt: Date; endsAt: Date }[]
  /** Trozos que sobran a la derecha de un bloque que contenía al nuevo (se parte en dos). */
  split: Omit<ExistingBlock, 'id'>[]
}

/**
 * Regla determinista: el bloque nuevo siempre prevalece sobre los existentes del mismo usuario.
 * Los cubiertos se eliminan, los parciales se recortan y el que lo contiene se parte en dos.
 */
export function planOverlap(existing: readonly ExistingBlock[], incoming: TimeBlock): OverlapPlan {
  const start = incoming.startsAt.getTime()
  const end = incoming.endsAt.getTime()
  const plan: OverlapPlan = { remove: [], trim: [], split: [] }
  for (const block of existing) {
    const s = block.startsAt.getTime()
    const e = block.endsAt.getTime()
    if (e <= start || s >= end) continue
    if (s >= start && e <= end) plan.remove.push(block.id)
    else if (s < start && e > end) {
      plan.trim.push({ id: block.id, startsAt: block.startsAt, endsAt: incoming.startsAt })
      plan.split.push({
        status: block.status,
        note: block.note,
        startsAt: incoming.endsAt,
        endsAt: block.endsAt,
      })
    } else if (s < start)
      plan.trim.push({ id: block.id, startsAt: block.startsAt, endsAt: incoming.startsAt })
    else plan.trim.push({ id: block.id, startsAt: incoming.endsAt, endsAt: block.endsAt })
  }
  return plan
}

export const QUICK_ACTIONS = ['busy1h', 'busy3h', 'busyTomorrow', 'dndToday', 'available'] as const
export type QuickAction = (typeof QUICK_ACTIONS)[number]

/** "Hasta mañana" termina a las 08:00 del día siguiente (hora local). */
export const TOMORROW_HOUR = 8

/** Rango y estado de cada acción rápida; "hoy" acaba a medianoche local. */
export function quickBlock(action: QuickAction, now: Date): StatusBlock {
  const endOfToday = startOfDay(addDays(now, 1))
  switch (action) {
    case 'busy1h':
      return { status: 'busy', startsAt: now, endsAt: addHours(now, 1) }
    case 'busy3h':
      return { status: 'busy', startsAt: now, endsAt: addHours(now, 3) }
    case 'busyTomorrow':
      return { status: 'busy', startsAt: now, endsAt: setHours(endOfToday, TOMORROW_HOUR) }
    case 'dndToday':
      return { status: 'dnd', startsAt: now, endsAt: endOfToday }
    case 'available':
      return { status: 'available', startsAt: now, endsAt: endOfToday }
  }
}
