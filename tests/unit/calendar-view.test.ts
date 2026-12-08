import { describe, expect, it } from 'vitest'
import {
  daysOf,
  defaultEventStart,
  eventsOnDay,
  formatPeriodTitle,
  layoutDay,
  parseDateParam,
  parseViewMode,
  shiftAnchor,
  toDateParam,
  visibleRange,
} from '../../shared/utils/calendar-view'
import type { EventDTO } from '../../shared/types/api'

const local = (y: number, m: number, d: number, h = 0, min = 0) => new Date(y, m - 1, d, h, min)

function makeEvent(overrides: Partial<EventDTO> & { start?: Date; end?: Date }): EventDTO {
  const { start, end, ...rest } = overrides
  return {
    id: crypto.randomUUID(),
    calendarId: 'c',
    title: 'Evento',
    description: null,
    location: null,
    allDay: false,
    startsAt: (start ?? local(2026, 3, 10, 10)).toISOString(),
    endsAt: (end ?? local(2026, 3, 10, 11)).toISOString(),
    timezone: 'Europe/Madrid',
    category: 'other',
    color: '#000000',
    customColor: null,
    memberColor: '#000000',
    createdBy: { id: 'u', name: 'U' },
    attendees: [],
    myStatus: null,
    ...rest,
  }
}

describe('visibleRange', () => {
  it('el mes incluye las semanas completas (lunes a domingo)', () => {
    // Marzo 2026 empieza en domingo y termina en martes.
    const { from, to } = visibleRange('month', local(2026, 3, 15))
    expect(toDateParam(from)).toBe('2026-02-23')
    expect(toDateParam(to)).toBe('2026-04-06')
    expect(daysOf({ from, to })).toHaveLength(42)
  })

  it('la semana empieza en lunes', () => {
    const { from, to } = visibleRange('week', local(2026, 3, 11))
    expect(toDateParam(from)).toBe('2026-03-09')
    expect(toDateParam(to)).toBe('2026-03-16')
  })

  it('la semana y el mes pueden empezar en domingo', () => {
    const week = visibleRange('week', local(2026, 3, 11), 0)
    expect(toDateParam(week.from)).toBe('2026-03-08')
    expect(toDateParam(week.to)).toBe('2026-03-15')
    // Marzo 2026 empieza en domingo: con semanas de domingo no hay días de febrero.
    const month = visibleRange('month', local(2026, 3, 15), 0)
    expect(toDateParam(month.from)).toBe('2026-03-01')
    expect(toDateParam(month.to)).toBe('2026-04-05')
  })

  it('día y agenda parten del día ancla', () => {
    expect(daysOf(visibleRange('day', local(2026, 3, 11)))).toHaveLength(1)
    expect(daysOf(visibleRange('agenda', local(2026, 3, 11)))).toHaveLength(30)
  })

  it('cuenta bien los días en la semana del cambio de hora', () => {
    expect(daysOf(visibleRange('week', local(2026, 3, 29)))).toHaveLength(7)
  })
})

describe('shiftAnchor / parse helpers', () => {
  it('avanza y retrocede según la vista', () => {
    const base = local(2026, 1, 31)
    expect(toDateParam(shiftAnchor('month', base, 1))).toBe('2026-02-01')
    expect(toDateParam(shiftAnchor('week', base, -1))).toBe('2026-01-24')
    expect(toDateParam(shiftAnchor('day', base, 1))).toBe('2026-02-01')
    expect(toDateParam(shiftAnchor('agenda', base, 1))).toBe('2026-03-02')
  })

  it('valida los parámetros de la URL', () => {
    expect(parseViewMode('week')).toBe('week')
    expect(parseViewMode('otra')).toBe('month')
    expect(toDateParam(parseDateParam('2026-03-10'))).toBe('2026-03-10')
    expect(toDateParam(parseDateParam('2026-13-45', local(2026, 5, 5)))).toBe('2026-05-05')
    expect(toDateParam(parseDateParam(undefined, local(2026, 5, 5)))).toBe('2026-05-05')
  })

  it('formatea el título del periodo', () => {
    expect(formatPeriodTitle('month', local(2026, 3, 10), 'es')).toBe('marzo de 2026')
    expect(formatPeriodTitle('week', local(2026, 3, 10), 'en')).toContain('–')
  })
})

describe('eventsOnDay', () => {
  it('un evento que cruza la medianoche aparece en ambos días', () => {
    const night = makeEvent({ start: local(2026, 3, 10, 22), end: local(2026, 3, 11, 6) })
    expect(eventsOnDay([night], local(2026, 3, 10))).toHaveLength(1)
    expect(eventsOnDay([night], local(2026, 3, 11))).toHaveLength(1)
    expect(eventsOnDay([night], local(2026, 3, 12))).toHaveLength(0)
  })

  it('un evento que termina a medianoche no aparece al día siguiente', () => {
    const e = makeEvent({ start: local(2026, 3, 10, 22), end: local(2026, 3, 11, 0) })
    expect(eventsOnDay([e], local(2026, 3, 11))).toHaveLength(0)
  })

  it('el todo el día cubre días locales exactos, sea cual sea la zona', () => {
    const trip = makeEvent({
      allDay: true,
      startsAt: '2026-03-10T00:00:00.000Z',
      endsAt: '2026-03-13T00:00:00.000Z',
    })
    const days = [9, 10, 11, 12, 13].map((d) => eventsOnDay([trip], local(2026, 3, d)).length)
    expect(days).toEqual([0, 1, 1, 1, 0])
  })

  it('ordena primero los de todo el día y luego por hora', () => {
    const late = makeEvent({
      title: 'Tarde',
      start: local(2026, 3, 10, 18),
      end: local(2026, 3, 10, 19),
    })
    const early = makeEvent({
      title: 'Pronto',
      start: local(2026, 3, 10, 8),
      end: local(2026, 3, 10, 9),
    })
    const allDay = makeEvent({
      title: 'Todo',
      allDay: true,
      startsAt: '2026-03-10T00:00:00.000Z',
      endsAt: '2026-03-11T00:00:00.000Z',
    })
    const titles = eventsOnDay([late, early, allDay], local(2026, 3, 10)).map((e) => e.title)
    expect(titles).toEqual(['Todo', 'Pronto', 'Tarde'])
  })
})

describe('layoutDay', () => {
  const at = (title: string, h1: number, h2: number) =>
    makeEvent({ title, start: local(2026, 3, 10, h1), end: local(2026, 3, 10, h2) })

  it('eventos separados ocupan toda la anchura', () => {
    const segments = layoutDay([at('A', 8, 9), at('B', 10, 11)], local(2026, 3, 10))
    expect(segments.map((s) => [s.column, s.columns])).toEqual([
      [0, 1],
      [0, 1],
    ])
  })

  it('eventos solapados se reparten en columnas', () => {
    const segments = layoutDay(
      [at('A', 8, 10), at('B', 9, 11), at('C', 10, 12)],
      local(2026, 3, 10),
    )
    const byTitle = Object.fromEntries(segments.map((s) => [s.event.title, s]))
    expect(byTitle.A!.column).toBe(0)
    expect(byTitle.B!.column).toBe(1)
    expect(byTitle.C!.column).toBe(0)
    expect(segments.every((s) => s.columns === 2)).toBe(true)
  })

  it('recorta los eventos que cruzan la medianoche y excluye los de todo el día', () => {
    const night = makeEvent({ start: local(2026, 3, 10, 22), end: local(2026, 3, 11, 6) })
    const allDay = makeEvent({
      allDay: true,
      startsAt: '2026-03-10T00:00:00.000Z',
      endsAt: '2026-03-11T00:00:00.000Z',
    })
    const first = layoutDay([night, allDay], local(2026, 3, 10))
    expect(first).toHaveLength(1)
    expect([first[0]!.startMinute, first[0]!.endMinute]).toEqual([22 * 60, 24 * 60])
    const second = layoutDay([night], local(2026, 3, 11))
    expect([second[0]!.startMinute, second[0]!.endMinute]).toEqual([0, 6 * 60])
  })
})

describe('defaultEventStart', () => {
  const now = local(2026, 12, 8, 10, 25)
  const at = (view: 'month' | 'week' | 'day' | 'agenda', anchor: Date) =>
    defaultEventStart(view, anchor, visibleRange(view, anchor), now)

  it('si hoy está a la vista, propone la próxima hora en punto de hoy', () => {
    expect(at('week', local(2026, 12, 10))).toEqual(local(2026, 12, 8, 11))
    expect(at('month', local(2026, 12, 1))).toEqual(local(2026, 12, 8, 11))
  })

  it('en la vista día, siempre el día que se ve', () => {
    expect(at('day', local(2026, 12, 19))).toEqual(local(2026, 12, 19, 11))
    expect(at('day', local(2026, 12, 8))).toEqual(local(2026, 12, 8, 11))
  })

  it('si hoy no está a la vista, el día elegido', () => {
    expect(at('week', local(2030, 6, 20))).toEqual(local(2030, 6, 20, 11))
    expect(at('month', local(2030, 6, 1))).toEqual(local(2030, 6, 1, 11))
    expect(at('agenda', local(2030, 6, 15))).toEqual(local(2030, 6, 15, 11))
  })
})
