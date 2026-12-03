import { describe, expect, it } from 'vitest'
import {
  busyIntervals,
  findFreeSlots,
  mergeIntervals,
  scoreSlot,
  subtractIntervals,
  wallToInstant,
  type FreeSlotsQuery,
  type MemberSchedule,
} from '../../shared/utils/free-slots'

const TZ = 'Europe/Madrid'
const wall = (date: string, time: string, tz = TZ) => wallToInstant(date, time, tz)
const NOW = new Date('2030-01-01T00:00:00Z')

const member = (overrides: Partial<MemberSchedule> = {}): MemberSchedule => ({
  userId: 'a',
  events: [],
  shifts: [],
  availability: [],
  ...overrides,
})

const query = (overrides: Partial<FreeSlotsQuery> = {}): FreeSlotsQuery => ({
  from: '2030-06-10',
  to: '2030-06-10',
  timezone: TZ,
  durationMinutes: 60,
  windowStart: '08:00',
  windowEnd: '22:00',
  limit: 100,
  now: NOW,
  ...overrides,
})

const event = (date: string, start: string, end: string, endDate = date) => ({
  startsAt: wall(date, start),
  endsAt: wall(endDate, end),
  allDay: false,
})

const spans = (slots: ReturnType<typeof findFreeSlots>) =>
  slots.map((slot) => [slot.startsAt.toISOString(), slot.endsAt.toISOString()])
const sortedByStart = (slots: ReturnType<typeof findFreeSlots>) =>
  [...slots].sort((a, b) => a.startsAt.getTime() - b.startsAt.getTime())

describe('wallToInstant', () => {
  it('respeta el desfase de cada zona y de cada estación', () => {
    expect(wall('2030-06-10', '08:00').toISOString()).toBe('2030-06-10T06:00:00.000Z')
    expect(wall('2030-01-10', '08:00').toISOString()).toBe('2030-01-10T07:00:00.000Z')
    expect(wall('2030-06-10', '08:00', 'America/New_York').toISOString()).toBe(
      '2030-06-10T12:00:00.000Z',
    )
  })
})

describe('intervalos', () => {
  const at = (h: number) => new Date(Date.UTC(2030, 0, 1, h))
  const block = (a: number, b: number) => ({ startsAt: at(a), endsAt: at(b) })

  it('fusiona solapados y contiguos y ordena', () => {
    const merged = mergeIntervals([block(5, 6), block(1, 3), block(2, 4), block(4, 5)])
    expect(merged).toEqual([block(1, 6)])
    expect(mergeIntervals([])).toEqual([])
  })

  it('no muta los intervalos de entrada', () => {
    const input = [block(1, 3), block(2, 4)]
    mergeIntervals(input)
    expect(input[0]).toEqual(block(1, 3))
  })

  it('resta ocupados de una ventana', () => {
    const free = subtractIntervals(block(0, 10), [block(-2, 1), block(3, 4), block(9, 12)])
    expect(free).toEqual([block(1, 3), block(4, 9)])
    expect(subtractIntervals(block(0, 10), [block(-1, 11)])).toEqual([])
    expect(subtractIntervals(block(0, 10), [])).toEqual([block(0, 10)])
  })
})

describe('busyIntervals', () => {
  it('ignora bloques disponibles y turnos libres, y cuenta busy/dnd', () => {
    const busy = busyIntervals(
      member({
        availability: [
          { status: 'available', startsAt: at('2030-06-10', 8), endsAt: at('2030-06-10', 9) },
          { status: 'busy', startsAt: at('2030-06-10', 10), endsAt: at('2030-06-10', 11) },
          { status: 'dnd', startsAt: at('2030-06-10', 12), endsAt: at('2030-06-10', 13) },
        ],
        shifts: [{ date: '2030-06-10', startTime: null, endTime: null, blocksTime: false }],
      }),
      TZ,
    )
    expect(busy).toHaveLength(2)
  })

  it('descarta intervalos vacíos o invertidos', () => {
    const t = at('2030-06-10', 10)
    const busy = busyIntervals(
      member({
        events: [
          { startsAt: t, endsAt: t, allDay: false },
          { startsAt: t, endsAt: new Date(t.getTime() - 1), allDay: false },
        ],
      }),
      TZ,
    )
    expect(busy).toEqual([])
  })

  function at(date: string, hour: number) {
    return new Date(`${date}T${String(hour).padStart(2, '0')}:00:00Z`)
  }
})

describe('findFreeSlots: huecos', () => {
  it('sin ocupación devuelve toda la ventana de cada día', () => {
    const slots = sortedByStart(
      findFreeSlots([member()], query({ from: '2030-06-10', to: '2030-06-12' })),
    )
    expect(slots).toHaveLength(3)
    expect(slots[0]!.startsAt).toEqual(wall('2030-06-10', '08:00'))
    expect(slots[0]!.endsAt).toEqual(wall('2030-06-10', '22:00'))
  })

  it('sin miembros seleccionados todo está libre', () => {
    expect(findFreeSlots([], query())).toHaveLength(1)
  })

  it('un evento parte el día en dos huecos', () => {
    const slots = sortedByStart(
      findFreeSlots([member({ events: [event('2030-06-10', '12:00', '14:00')] })], query()),
    )
    expect(spans(slots)).toEqual([
      [wall('2030-06-10', '08:00').toISOString(), wall('2030-06-10', '12:00').toISOString()],
      [wall('2030-06-10', '14:00').toISOString(), wall('2030-06-10', '22:00').toISOString()],
    ])
  })

  it('une la ocupación de varios miembros', () => {
    const slots = findFreeSlots(
      [
        member({ events: [event('2030-06-10', '08:00', '12:00')] }),
        member({ userId: 'b', events: [event('2030-06-10', '10:00', '20:00')] }),
      ],
      query(),
    )
    expect(spans(slots)).toEqual([
      [wall('2030-06-10', '20:00').toISOString(), wall('2030-06-10', '22:00').toISOString()],
    ])
  })

  it('un hueco más corto que la duración no se propone', () => {
    const slots = findFreeSlots(
      [member({ events: [event('2030-06-10', '09:00', '21:30')] })],
      query({ durationMinutes: 60 }),
    )
    expect(spans(slots)).toEqual([
      [wall('2030-06-10', '08:00').toISOString(), wall('2030-06-10', '09:00').toISOString()],
    ])
  })

  it('si la duración supera cualquier hueco no hay resultados', () => {
    expect(findFreeSlots([member()], query({ durationMinutes: 15 * 60 }))).toEqual([])
    expect(
      findFreeSlots(
        [member({ events: [event('2030-06-10', '12:00', '13:00')] })],
        query({ durationMinutes: 10 * 60 }),
      ),
    ).toEqual([])
  })

  it('una duración igual al hueco cabe exactamente', () => {
    const slots = findFreeSlots([member()], query({ durationMinutes: 14 * 60 }))
    expect(slots).toHaveLength(1)
    expect(slots[0]!.suggestedStart).toEqual(wall('2030-06-10', '08:00'))
    expect(slots[0]!.suggestedEnd).toEqual(wall('2030-06-10', '22:00'))
  })

  it('la propuesta dura lo pedido y queda dentro del hueco', () => {
    for (const slot of findFreeSlots([member()], query({ durationMinutes: 150 }))) {
      expect(slot.suggestedEnd.getTime() - slot.suggestedStart.getTime()).toBe(150 * 60_000)
      expect(slot.suggestedStart.getTime()).toBeGreaterThanOrEqual(slot.startsAt.getTime())
      expect(slot.suggestedEnd.getTime()).toBeLessThanOrEqual(slot.endsAt.getTime())
    }
  })
})

describe('findFreeSlots: ventana horaria', () => {
  it('no sale de la ventana configurada', () => {
    const slots = findFreeSlots([member()], query({ windowStart: '18:00', windowEnd: '20:30' }))
    expect(spans(slots)).toEqual([
      [wall('2030-06-10', '18:00').toISOString(), wall('2030-06-10', '20:30').toISOString()],
    ])
  })

  it('un evento que empieza antes de la ventana la recorta', () => {
    const slots = findFreeSlots(
      [member({ events: [event('2030-06-09', '23:00', '02:00', '2030-06-10')] })],
      query({ windowStart: '00:00', windowEnd: '12:00' }),
    )
    expect(slots[0]!.startsAt).toEqual(wall('2030-06-10', '02:00'))
  })

  it('una ventana más corta que la duración no da huecos', () => {
    expect(findFreeSlots([member()], query({ windowStart: '10:00', windowEnd: '10:30' }))).toEqual(
      [],
    )
  })
})

describe('findFreeSlots: turnos', () => {
  const night = { startTime: '22:00', endTime: '06:00', blocksTime: true }

  it('el turno de noche ocupa la continuación de la madrugada siguiente', () => {
    const slots = findFreeSlots(
      [member({ shifts: [{ date: '2030-06-10', ...night }] })],
      query({ from: '2030-06-10', to: '2030-06-11', windowStart: '00:00', windowEnd: '12:00' }),
    )
    expect(spans(sortedByStart(slots))).toEqual([
      [wall('2030-06-10', '00:00').toISOString(), wall('2030-06-10', '12:00').toISOString()],
      [wall('2030-06-11', '06:00').toISOString(), wall('2030-06-11', '12:00').toISOString()],
    ])
  })

  it('el turno de noche ocupa la noche de su propio día', () => {
    const slots = findFreeSlots(
      [member({ shifts: [{ date: '2030-06-10', ...night }] })],
      query({ windowStart: '18:00', windowEnd: '23:30' }),
    )
    expect(spans(slots)).toEqual([
      [wall('2030-06-10', '18:00').toISOString(), wall('2030-06-10', '22:00').toISOString()],
    ])
  })

  it('un turno del día anterior al rango también bloquea su continuación', () => {
    const slots = findFreeSlots(
      [member({ shifts: [{ date: '2030-06-09', ...night }] })],
      query({ windowStart: '00:00', windowEnd: '10:00' }),
    )
    expect(slots[0]!.startsAt).toEqual(wall('2030-06-10', '06:00'))
  })

  it('un turno de jornada bloquea solo su horario', () => {
    const slots = findFreeSlots(
      [
        member({
          shifts: [{ date: '2030-06-10', startTime: '06:00', endTime: '14:00', blocksTime: true }],
        }),
      ],
      query(),
    )
    expect(spans(slots)).toEqual([
      [wall('2030-06-10', '14:00').toISOString(), wall('2030-06-10', '22:00').toISOString()],
    ])
  })

  it('un turno con horario bloquea aunque blocksTime sea false', () => {
    const slots = findFreeSlots(
      [
        member({
          shifts: [{ date: '2030-06-10', startTime: '06:00', endTime: '23:00', blocksTime: false }],
        }),
      ],
      query(),
    )
    expect(slots).toEqual([])
  })

  it('un turno de día completo (vacaciones) bloquea todo el día', () => {
    const slots = findFreeSlots(
      [
        member({
          shifts: [{ date: '2030-06-10', startTime: null, endTime: null, blocksTime: true }],
        }),
      ],
      query({ from: '2030-06-10', to: '2030-06-11' }),
    )
    expect(spans(slots)).toEqual([
      [wall('2030-06-11', '08:00').toISOString(), wall('2030-06-11', '22:00').toISOString()],
    ])
  })

  it('un turno libre con blocksTime=false no bloquea', () => {
    const slots = findFreeSlots(
      [
        member({
          shifts: [{ date: '2030-06-10', startTime: null, endTime: null, blocksTime: false }],
        }),
      ],
      query(),
    )
    expect(slots).toHaveLength(1)
  })
})

describe('findFreeSlots: disponibilidad y eventos', () => {
  it('un bloque available no anula un evento ni un turno', () => {
    const available = [
      {
        status: 'available' as const,
        startsAt: wall('2030-06-10', '00:00'),
        endsAt: wall('2030-06-11', '00:00'),
      },
    ]
    expect(
      findFreeSlots(
        [member({ events: [event('2030-06-10', '08:00', '22:00')], availability: available })],
        query(),
      ),
    ).toEqual([])
    expect(
      findFreeSlots(
        [
          member({
            shifts: [
              { date: '2030-06-10', startTime: '08:00', endTime: '22:00', blocksTime: true },
            ],
            availability: available,
          }),
        ],
        query(),
      ),
    ).toEqual([])
  })

  it('busy y dnd bloquean', () => {
    const slots = findFreeSlots(
      [
        member({
          availability: [
            {
              status: 'busy',
              startsAt: wall('2030-06-10', '08:00'),
              endsAt: wall('2030-06-10', '12:00'),
            },
            {
              status: 'dnd',
              startsAt: wall('2030-06-10', '12:00'),
              endsAt: wall('2030-06-10', '20:00'),
            },
          ],
        }),
      ],
      query(),
    )
    expect(slots[0]!.startsAt).toEqual(wall('2030-06-10', '20:00'))
  })

  it('un evento de todo el día bloquea ese día de calendario en la zona consultada', () => {
    const allDay = {
      startsAt: new Date('2030-06-10T00:00:00Z'),
      endsAt: new Date('2030-06-11T00:00:00Z'),
      allDay: true,
    }
    const slots = findFreeSlots(
      [member({ events: [allDay] })],
      query({ from: '2030-06-09', to: '2030-06-11' }),
    )
    expect(sortedByStart(slots).map((s) => s.startsAt.toISOString().slice(0, 10))).toEqual([
      '2030-06-09',
      '2030-06-11',
    ])
  })

  it('un evento que cruza la medianoche ocupa ambos días', () => {
    const slots = findFreeSlots(
      [member({ events: [event('2030-06-10', '20:00', '10:00', '2030-06-11')] })],
      query({ from: '2030-06-10', to: '2030-06-11' }),
    )
    expect(spans(sortedByStart(slots))).toEqual([
      [wall('2030-06-10', '08:00').toISOString(), wall('2030-06-10', '20:00').toISOString()],
      [wall('2030-06-11', '10:00').toISOString(), wall('2030-06-11', '22:00').toISOString()],
    ])
  })
})

describe('findFreeSlots: zonas horarias y DST', () => {
  it('la zona consultada define el día y la ventana', () => {
    const madrid = findFreeSlots([member()], query({ timezone: 'Europe/Madrid' }))
    const tokyo = findFreeSlots([member()], query({ timezone: 'Asia/Tokyo' }))
    expect(madrid[0]!.startsAt.toISOString()).toBe('2030-06-10T06:00:00.000Z')
    expect(tokyo[0]!.startsAt.toISOString()).toBe('2030-06-09T23:00:00.000Z')
  })

  it('el cambio de hora de primavera acorta la noche (02:00 no existe)', () => {
    const base = query({
      from: '2026-03-29',
      to: '2026-03-29',
      windowStart: '00:00',
      windowEnd: '06:00',
      now: new Date('2026-03-01T00:00:00Z'),
    })
    expect(findFreeSlots([member()], { ...base, durationMinutes: 300 })).toHaveLength(1)
    expect(findFreeSlots([member()], { ...base, durationMinutes: 330 })).toEqual([])
  })

  it('el cambio de hora de otoño alarga la noche (02:00 se repite)', () => {
    const base = query({
      from: '2026-10-25',
      to: '2026-10-25',
      windowStart: '00:00',
      windowEnd: '06:00',
      now: new Date('2026-10-01T00:00:00Z'),
    })
    expect(findFreeSlots([member()], { ...base, durationMinutes: 420 })).toHaveLength(1)
    expect(findFreeSlots([member()], { ...base, durationMinutes: 450 })).toEqual([])
  })

  it('un turno de noche que cruza el cambio de hora termina a las 06:00 locales', () => {
    const slots = findFreeSlots(
      [
        member({
          shifts: [{ date: '2026-03-28', startTime: '22:00', endTime: '06:00', blocksTime: true }],
        }),
      ],
      query({
        from: '2026-03-29',
        to: '2026-03-29',
        windowStart: '00:00',
        windowEnd: '12:00',
        now: new Date('2026-03-01T00:00:00Z'),
      }),
    )
    expect(slots[0]!.startsAt.toISOString()).toBe('2026-03-29T04:00:00.000Z')
  })

  it('las ventanas de días con distinto desfase siguen siendo 08:00 locales', () => {
    const slots = sortedByStart(
      findFreeSlots(
        [member()],
        query({ from: '2026-03-28', to: '2026-03-29', now: new Date('2026-03-01T00:00:00Z') }),
      ),
    )
    expect(slots[0]!.startsAt.toISOString()).toBe('2026-03-28T07:00:00.000Z')
    expect(slots[1]!.startsAt.toISOString()).toBe('2026-03-29T06:00:00.000Z')
  })
})

describe('findFreeSlots: pasado y límites', () => {
  it('no propone nada anterior a ahora', () => {
    const now = new Date(wall('2030-06-10', '15:07').getTime())
    const slots = findFreeSlots([member()], query({ now }))
    expect(slots[0]!.startsAt.getTime()).toBeGreaterThanOrEqual(now.getTime())
    expect(slots[0]!.startsAt.getTime() - now.getTime()).toBeLessThan(15 * 60_000)
    expect(slots[0]!.endsAt).toEqual(wall('2030-06-10', '22:00'))
  })

  it('un rango entero en el pasado no devuelve nada', () => {
    expect(findFreeSlots([member()], query({ now: new Date('2031-01-01T00:00:00Z') }))).toEqual([])
  })

  it('respeta el límite, 10 por defecto', () => {
    const many = { from: '2030-06-01', to: '2030-06-30' }
    expect(findFreeSlots([member()], query({ ...many, limit: undefined }))).toHaveLength(10)
    expect(findFreeSlots([member()], query({ ...many, limit: 3 }))).toHaveLength(3)
    expect(findFreeSlots([member()], query({ ...many, limit: 100 }))).toHaveLength(30)
  })
})

describe('findFreeSlots: puntuación y orden', () => {
  it('ordena de mejor a peor y, a igualdad, por fecha', () => {
    const slots = findFreeSlots([member()], query({ from: '2030-06-10', to: '2030-06-23' }))
    for (let i = 1; i < slots.length; i++) {
      const [prev, current] = [slots[i - 1]!, slots[i]!]
      expect(prev.score).toBeGreaterThanOrEqual(current.score)
      if (prev.score === current.score) {
        expect(prev.startsAt.getTime()).toBeLessThan(current.startsAt.getTime())
      }
    }
  })

  it('prefiere el fin de semana a un día laborable equivalente', () => {
    const slots = findFreeSlots([member()], query({ from: '2030-06-14', to: '2030-06-15' }))
    expect(slots[0]!.startsAt.toISOString().slice(0, 10)).toBe('2030-06-15')
    expect(slots[0]!.score).toBeGreaterThan(slots[1]!.score)
  })

  it('prefiere la tarde-noche dentro de un hueco largo', () => {
    const [slot] = findFreeSlots([member()], query({ durationMinutes: 120 }))
    expect(slot!.suggestedStart.getTime()).toBeGreaterThanOrEqual(
      wall('2030-06-10', '15:00').getTime(),
    )
    expect(slot!.suggestedEnd.getTime()).toBeLessThanOrEqual(wall('2030-06-10', '22:00').getTime())
  })

  it('prefiere lo más cercano en el tiempo', () => {
    const now = wall('2030-06-10', '07:00')
    const [first, second] = findFreeSlots(
      [member()],
      query({ from: '2030-06-10', to: '2030-06-11', now }),
    )
    expect(first!.startsAt.toISOString().slice(0, 10)).toBe('2030-06-10')
    expect(first!.score).toBeGreaterThan(second!.score)
  })

  it('un hueco con más holgura puntúa más que uno justo', () => {
    const now = wall('2030-06-10', '00:00')
    const tight = scoreSlot(wall('2030-06-10', '18:00'), 3_600_000, 3_600_000, TZ, now)
    const loose = scoreSlot(wall('2030-06-10', '18:00'), 3_600_000, 4 * 3_600_000, TZ, now)
    expect(loose).toBeGreaterThan(tight)
  })

  it('la puntuación queda entre 0 y 100', () => {
    const far = scoreSlot(wall('2030-06-12', '03:00'), 3_600_000, 3_600_000, TZ, NOW)
    expect(far).toBeGreaterThanOrEqual(0)
    const best = scoreSlot(
      wall('2030-06-15', '19:00'),
      3_600_000,
      10 * 3_600_000,
      TZ,
      wall('2030-06-15', '10:00'),
    )
    expect(best).toBeLessThanOrEqual(100)
    expect(best).toBe(100)
  })

  it('el fin de semana se evalúa en la zona consultada', () => {
    const start = new Date('2030-06-14T22:30:00Z') // viernes en UTC, sábado en Madrid
    const madrid = scoreSlot(start, 3_600_000, 3_600_000, 'Europe/Madrid', NOW)
    const utc = scoreSlot(start, 3_600_000, 3_600_000, 'UTC', NOW)
    expect(madrid - utc).toBe(20)
  })
})

describe('privacidad del cálculo', () => {
  it('el resultado solo contiene horarios', () => {
    const [slot] = findFreeSlots(
      [member({ events: [event('2030-06-10', '12:00', '13:00')] })],
      query(),
    )
    expect(Object.keys(slot!).sort()).toEqual([
      'endsAt',
      'score',
      'startsAt',
      'suggestedEnd',
      'suggestedStart',
    ])
  })
})
