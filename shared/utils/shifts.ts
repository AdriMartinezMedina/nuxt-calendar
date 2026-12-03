import { DATE_RE } from './event-time'

export const TIME_RE = /^([01]\d|2[0-3]):[0-5]\d$/
export const MAX_PATTERN_STEP_DAYS = 366

const DAY_MS = 86_400_000

/** Un turno cruza la medianoche si termina a la misma hora o antes de la que empieza. */
export function crossesMidnight(startTime: string | null, endTime: string | null): boolean {
  return !!startTime && !!endTime && endTime <= startTime
}

function toUtc(date: string): number {
  const [y, m, d] = date.split('-').map(Number) as [number, number, number]
  return Date.UTC(y, m - 1, d)
}

export function addDaysIso(date: string, days: number): string {
  return new Date(toUtc(date) + days * DAY_MS).toISOString().slice(0, 10)
}

export function daysBetween(from: string, to: string): number {
  return Math.round((toUtc(to) - toUtc(from)) / DAY_MS)
}

export function isIsoDate(value: string): boolean {
  return DATE_RE.test(value) && new Date(toUtc(value)).toISOString().slice(0, 10) === value
}

/** Fechas `YYYY-MM-DD` de `from` a `to`, ambas incluidas. */
export function dateRange(from: string, to: string): string[] {
  const count = daysBetween(from, to) + 1
  return Array.from({ length: Math.max(count, 0) }, (_, index) => addDaysIso(from, index))
}

export interface PatternStep {
  code: string
  days: number
}

export interface ParsedPattern {
  steps: PatternStep[]
  /** Códigos que no existen entre las plantillas. */
  unknown: string[]
}

/**
 * Interpreta un patrón como `2M-2T-2N-4L`: bloques de N días (1 si se omite) seguidos del código
 * de la plantilla, separados por guion, coma o espacio. Los códigos no distinguen mayúsculas.
 */
export function parsePattern(text: string, codes: string[]): ParsedPattern {
  const known = new Map(codes.map((code) => [code.toLowerCase(), code]))
  const steps: PatternStep[] = []
  const unknown: string[] = []
  for (const token of text.split(/[\s,\-–]+/).filter(Boolean)) {
    const match = /^(\d+)?(.+)$/.exec(token)
    const days = match?.[1] ? Number(match[1]) : 1
    const code = known.get((match?.[2] ?? '').toLowerCase())
    if (!match || !code || days < 1 || days > MAX_PATTERN_STEP_DAYS) {
      unknown.push(token)
      continue
    }
    steps.push({ code, days })
  }
  return { steps, unknown }
}

/** Reparte los pasos del patrón, de forma cíclica, sobre las fechas `from`..`to`. */
export function expandPattern(
  steps: PatternStep[],
  from: string,
  to: string,
): { date: string; code: string }[] {
  const cycle = steps.flatMap((step) => Array<string>(step.days).fill(step.code))
  if (cycle.length === 0) return []
  return dateRange(from, to).map((date, index) => ({ date, code: cycle[index % cycle.length]! }))
}
