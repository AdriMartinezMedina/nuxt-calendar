import { describe, expect, it } from 'vitest'
import type { RecurrenceRule } from '../../shared/types/api'
import {
  countBefore,
  expandSeries,
  isOccurrence,
  previousDay,
  shiftSeriesStart,
  wallDate,
  type SeriesBase,
} from '../../shared/utils/recurrence'

const madrid = (recurrence: RecurrenceRule, start = '2026-03-02T09:00:00Z'): SeriesBase => ({
  startsAt: new Date(start),
  endsAt: new Date(new Date(start).getTime() + 3_600_000),
  allDay: false,
  timezone: 'Europe/Madrid',
  recurrence,
})

const range = (from: string, to: string) => [new Date(from), new Date(to)] as const
const starts = (series: SeriesBase, from: string, to: string) =>
  expandSeries(series, ...range(from, to)).map((o) => o.startsAt.toISOString())

describe('expandSeries', () => {
  it('expande diario con intervalo', () => {
    const series = madrid({ freq: 'daily', interval: 2 })
    expect(starts(series, '2026-03-02T00:00:00Z', '2026-03-09T00:00:00Z')).toEqual([
      '2026-03-02T09:00:00.000Z',
      '2026-03-04T09:00:00.000Z',
      '2026-03-06T09:00:00.000Z',
      '2026-03-08T09:00:00.000Z',
    ])
  })

  it('semanal con días concretos (0 = lunes)', () => {
    const series = madrid({ freq: 'weekly', interval: 1, weekdays: [0, 2] })
    expect(starts(series, '2026-03-02T00:00:00Z', '2026-03-10T00:00:00Z')).toEqual([
      '2026-03-02T09:00:00.000Z',
      '2026-03-04T09:00:00.000Z',
      '2026-03-09T09:00:00.000Z',
    ])
  })

  it('semanal sin días usa el día del inicio', () => {
    const series = madrid({ freq: 'weekly', interval: 1 })
    expect(starts(series, '2026-03-01T00:00:00Z', '2026-03-20T00:00:00Z')).toHaveLength(3)
  })

  it('mensual omite los meses sin ese día', () => {
    const series = madrid({ freq: 'monthly', interval: 1 }, '2026-01-31T09:00:00Z')
    expect(starts(series, '2026-01-01T00:00:00Z', '2026-06-01T00:00:00Z')).toEqual([
      '2026-01-31T09:00:00.000Z',
      '2026-03-31T08:00:00.000Z',
      '2026-05-31T08:00:00.000Z',
    ])
  })

  it('anual', () => {
    const series = madrid({ freq: 'yearly', interval: 1 }, '2026-03-02T09:00:00Z')
    expect(starts(series, '2027-01-01T00:00:00Z', '2028-01-01T00:00:00Z')).toEqual([
      '2027-03-02T09:00:00.000Z',
    ])
  })

  it('respeta count y until (inclusivo)', () => {
    expect(
      starts(
        madrid({ freq: 'daily', interval: 1, count: 3 }),
        '2026-03-01T00:00:00Z',
        '2026-04-01T00:00:00Z',
      ),
    ).toHaveLength(3)
    expect(
      starts(
        madrid({ freq: 'daily', interval: 1, until: '2026-03-05' }),
        '2026-03-01T00:00:00Z',
        '2026-04-01T00:00:00Z',
      ),
    ).toHaveLength(4)
  })

  it('mantiene la hora local al cambiar el horario de verano', () => {
    // 09:00 en Madrid: UTC+1 antes del 29 de marzo de 2026 y UTC+2 después.
    const series = madrid({ freq: 'daily', interval: 1 }, '2026-03-27T08:00:00Z')
    expect(starts(series, '2026-03-27T00:00:00Z', '2026-03-31T00:00:00Z')).toEqual([
      '2026-03-27T08:00:00.000Z',
      '2026-03-28T08:00:00.000Z',
      '2026-03-29T07:00:00.000Z',
      '2026-03-30T07:00:00.000Z',
    ])
  })

  it('incluye ocurrencias que empezaron antes del rango pero lo solapan', () => {
    const series = madrid({ freq: 'daily', interval: 1 }, '2026-03-02T23:30:00Z')
    expect(starts(series, '2026-03-03T23:45:00Z', '2026-03-04T06:00:00Z')).toEqual([
      '2026-03-03T23:30:00.000Z',
    ])
  })

  it('en todo el día usa días UTC completos', () => {
    const series: SeriesBase = {
      startsAt: new Date('2026-03-02T00:00:00Z'),
      endsAt: new Date('2026-03-03T00:00:00Z'),
      allDay: true,
      timezone: 'Europe/Madrid',
      recurrence: { freq: 'weekly', interval: 1 },
    }
    expect(starts(series, '2026-03-01T00:00:00Z', '2026-03-20T00:00:00Z')).toEqual([
      '2026-03-02T00:00:00.000Z',
      '2026-03-09T00:00:00.000Z',
      '2026-03-16T00:00:00.000Z',
    ])
  })
})

describe('utilidades de serie', () => {
  const series = madrid({ freq: 'daily', interval: 1 })

  it('countBefore cuenta ocurrencias anteriores', () => {
    expect(countBefore(series, new Date('2026-03-05T09:00:00Z'))).toBe(3)
  })

  it('isOccurrence distingue instantes válidos', () => {
    expect(isOccurrence(series, new Date('2026-03-05T09:00:00Z'))).toBe(true)
    expect(isOccurrence(series, new Date('2026-03-05T10:00:00Z'))).toBe(false)
  })

  it('shiftSeriesStart desplaza en hora de pared', () => {
    const moved = shiftSeriesStart(
      series,
      new Date('2026-03-05T09:00:00Z'),
      new Date('2026-03-05T10:30:00Z'),
    )
    expect(moved.toISOString()).toBe('2026-03-02T10:30:00.000Z')
  })

  it('wallDate y previousDay', () => {
    expect(wallDate(new Date('2026-03-05T23:30:00Z'), series)).toBe('2026-03-06')
    expect(previousDay('2026-03-01')).toBe('2026-02-28')
  })
})
