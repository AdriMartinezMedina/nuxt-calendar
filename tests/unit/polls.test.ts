import { describe, expect, it } from 'vitest'
import { buildPollSchema, buildPollUpdateSchema, buildVotesSchema } from '../../shared/schemas/poll'
import { attendanceFromVote, bestOptionId, countVotes, rankOptions } from '../../shared/utils/polls'

const option = (id: string, startsAt: string, yes: number, maybe = 0, no = 0) => ({
  id,
  startsAt,
  counts: { yes, maybe, no },
})

describe('ranking de opciones', () => {
  it('cuenta los votos', () => {
    expect(countVotes(['yes', 'no', 'yes', 'maybe'])).toEqual({ yes: 2, maybe: 1, no: 1 })
  })

  it('ordena por síes, luego quizás y por último la más temprana', () => {
    const ranked = rankOptions([
      option('a', '2030-01-03T10:00:00Z', 1, 3),
      option('b', '2030-01-02T10:00:00Z', 2, 0),
      option('c', '2030-01-01T10:00:00Z', 2, 1),
      option('d', '2030-01-01T09:00:00Z', 2, 1),
    ])
    expect(ranked.map((o) => o.id)).toEqual(['d', 'c', 'b', 'a'])
  })

  it('la mejor opción es nula si nadie ha votado sí o quizá', () => {
    expect(bestOptionId([option('a', '2030-01-01T10:00:00Z', 0, 0, 2)])).toBeNull()
    expect(bestOptionId([])).toBeNull()
    expect(
      bestOptionId([
        option('a', '2030-01-01T10:00:00Z', 0, 1),
        option('b', '2030-01-02T10:00:00Z', 0, 0),
      ]),
    ).toBe('a')
  })

  it('traduce el voto en asistencia', () => {
    expect(attendanceFromVote('yes')).toBe('going')
    expect(attendanceFromVote('maybe')).toBe('maybe')
    expect(attendanceFromVote('no')).toBeNull()
  })
})

describe('esquemas de planes', () => {
  const base = {
    title: ' Cena ',
    timezone: 'Europe/Madrid',
    options: [
      { startsAt: '2030-01-01T20:00:00Z', endsAt: '2030-01-01T22:00:00Z' },
      { startsAt: '2030-01-02T20:00:00Z', endsAt: '2030-01-02T22:00:00Z' },
    ],
  }

  it('acepta un plan válido y normaliza el título', () => {
    const parsed = buildPollSchema().parse(base)
    expect(parsed.title).toBe('Cena')
    expect(parsed.description).toBeNull()
    expect(parsed.closesAt).toBeNull()
  })

  it.each([
    ['una sola opción', { options: [base.options[0]] }],
    [
      'once opciones',
      {
        options: Array.from({ length: 11 }, (_, i) => ({
          startsAt: `2030-02-${String(i + 1).padStart(2, '0')}T10:00:00Z`,
          endsAt: `2030-02-${String(i + 1).padStart(2, '0')}T11:00:00Z`,
        })),
      },
    ],
    ['opciones duplicadas', { options: [base.options[0], base.options[0]] }],
    [
      'fecha pasada',
      {
        options: [
          { startsAt: '2020-01-01T10:00:00Z', endsAt: '2020-01-01T11:00:00Z' },
          base.options[1],
        ],
      },
    ],
    [
      'fin anterior al inicio',
      {
        options: [
          { startsAt: '2030-01-01T10:00:00Z', endsAt: '2030-01-01T09:00:00Z' },
          base.options[1],
        ],
      },
    ],
    ['título vacío', { title: '   ' }],
    ['título de 121 caracteres', { title: 'x'.repeat(121) }],
    ['zona horaria inválida', { timezone: 'Mars/Base' }],
  ])('rechaza %s', (_name, patch) => {
    expect(buildPollSchema().safeParse({ ...base, ...patch }).success).toBe(false)
  })

  it('exige algún cambio en la edición y solo permite cancelar', () => {
    expect(buildPollUpdateSchema().safeParse({}).success).toBe(false)
    expect(buildPollUpdateSchema().safeParse({ status: 'confirmed' }).success).toBe(false)
    expect(buildPollUpdateSchema().safeParse({ status: 'cancelled' }).success).toBe(true)
  })

  it('valida el cuerpo de votos', () => {
    const optionId = '11111111-1111-4111-8111-111111111111'
    expect(buildVotesSchema().safeParse({ votes: [{ optionId, vote: 'yes' }] }).success).toBe(true)
    expect(buildVotesSchema().safeParse({ votes: [] }).success).toBe(false)
    expect(buildVotesSchema().safeParse({ votes: [{ optionId, vote: 'si' }] }).success).toBe(false)
    expect(buildVotesSchema().safeParse({ votes: [{ optionId: 'x', vote: 'yes' }] }).success).toBe(
      false,
    )
  })
})
