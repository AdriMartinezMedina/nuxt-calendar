import type { PollVote } from '../types/api'

export type PollCounts = Record<PollVote, number>

export const emptyCounts = (): PollCounts => ({ yes: 0, maybe: 0, no: 0 })

export function countVotes(votes: readonly PollVote[]): PollCounts {
  const counts = emptyCounts()
  for (const vote of votes) counts[vote] += 1
  return counts
}

export interface RankableOption {
  id: string
  startsAt: Date | string
  counts: PollCounts
}

const time = (value: Date | string) => new Date(value).getTime()

/** Más síes, luego más quizás y, a igualdad, la fecha más temprana. */
export function rankOptions<T extends RankableOption>(options: readonly T[]): T[] {
  return [...options].sort(
    (a, b) =>
      b.counts.yes - a.counts.yes ||
      b.counts.maybe - a.counts.maybe ||
      time(a.startsAt) - time(b.startsAt) ||
      a.id.localeCompare(b.id),
  )
}

/** Sin ningún sí ni quizá no hay opción destacable. */
export function bestOptionId(options: readonly RankableOption[]): string | null {
  const [best] = rankOptions(options)
  return best && (best.counts.yes > 0 || best.counts.maybe > 0) ? best.id : null
}

/** Asistencia que recibe cada votante al confirmar: sí = va, quizá = quizá, no = sin respuesta. */
export function attendanceFromVote(vote: PollVote): 'going' | 'maybe' | null {
  if (vote === 'yes') return 'going'
  if (vote === 'maybe') return 'maybe'
  return null
}
