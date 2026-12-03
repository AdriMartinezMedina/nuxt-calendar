import { describe, expect, it } from 'vitest'
import { buildEventSchema } from '../../shared/schemas/event'
import { resolveEventTimes } from '../../shared/utils/event-time'

describe('resolveEventTimes', () => {
  it('convierte la hora local a UTC respetando el horario de verano', () => {
    const winter = resolveEventTimes({
      allDay: false,
      start: '2026-01-15T09:00',
      end: '2026-01-15T10:00',
      timezone: 'Europe/Madrid',
    })
    const summer = resolveEventTimes({
      allDay: false,
      start: '2026-07-15T09:00',
      end: '2026-07-15T10:00',
      timezone: 'Europe/Madrid',
    })
    expect(winter.startsAt.toISOString()).toBe('2026-01-15T08:00:00.000Z')
    expect(summer.startsAt.toISOString()).toBe('2026-07-15T07:00:00.000Z')
  })

  it('un evento nocturno cruza la medianoche y el cambio de hora', () => {
    const { startsAt, endsAt } = resolveEventTimes({
      allDay: false,
      start: '2026-03-28T22:00',
      end: '2026-03-29T06:00',
      timezone: 'Europe/Madrid',
    })
    // El 29/03/2026 a las 02:00 se adelanta el reloj: la noche dura 7 h reales.
    expect((endsAt.getTime() - startsAt.getTime()) / 3_600_000).toBe(7)
  })

  it('el todo el día es independiente de la zona horaria', () => {
    const input = { allDay: true, start: '2026-03-10', end: '2026-03-10' }
    const madrid = resolveEventTimes({ ...input, timezone: 'Europe/Madrid' })
    const tokyo = resolveEventTimes({ ...input, timezone: 'Asia/Tokyo' })
    expect(madrid).toEqual(tokyo)
    expect(madrid.endsAt.getTime() - madrid.startsAt.getTime()).toBe(86_400_000)
  })
})

describe('buildEventSchema', () => {
  const base = {
    title: 'Cena',
    start: '2026-03-10T21:00',
    end: '2026-03-10T22:00',
    timezone: 'Europe/Madrid',
  }

  it('aplica valores por defecto y normaliza campos vacíos', () => {
    const parsed = buildEventSchema().parse({
      ...base,
      title: '  Cena  ',
      description: '',
      location: ' ',
    })
    expect(parsed).toMatchObject({
      title: 'Cena',
      description: undefined,
      location: undefined,
      allDay: false,
      category: 'other',
      color: null,
    })
  })

  const messages = (input: Record<string, unknown>) => {
    const result = buildEventSchema().safeParse(input)
    return result.success ? [] : result.error.issues.map((issue) => issue.message)
  }

  it('rechaza título vacío, zona horaria desconocida y color inválido', () => {
    expect(messages({ ...base, title: ' ' })).toContain('validation.required')
    expect(messages({ ...base, timezone: 'Mars/Base' })).toContain('validation.timezone')
    expect(messages({ ...base, color: 'rojo' })).toContain('validation.color')
  })

  it('exige formato de fecha acorde a allDay', () => {
    expect(messages({ ...base, allDay: true })).toContain('validation.datetime')
    expect(messages({ ...base, start: '2026-03-10' })).toContain('validation.datetime')
    expect(messages({ ...base, start: '2026-13-40T10:00' })).toContain('validation.datetime')
  })

  it('exige que el fin sea posterior al inicio', () => {
    expect(messages({ ...base, end: base.start })).toContain('validation.end_after_start')
    expect(messages({ ...base, end: '2026-03-10T20:00' })).toContain('validation.end_after_start')
    expect(messages({ ...base, allDay: true, start: '2026-03-10', end: '2026-03-10' })).toEqual([])
    expect(messages({ ...base, allDay: true, start: '2026-03-11', end: '2026-03-10' })).toContain(
      'validation.end_after_start',
    )
  })
})
