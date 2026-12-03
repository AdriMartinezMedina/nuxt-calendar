import { describe, expect, it } from 'vitest'
import { buildAvailabilitySchema } from '../../shared/schemas/availability'
import {
  planOverlap,
  quickBlock,
  resolveStatus,
  type ExistingBlock,
} from '../../shared/utils/availability'

const at = (iso: string) => new Date(iso)
const block = (
  id: string,
  from: string,
  to: string,
  status: ExistingBlock['status'] = 'busy',
): ExistingBlock => ({
  id,
  status,
  note: null,
  startsAt: at(from),
  endsAt: at(to),
})

describe('resolveStatus', () => {
  const blocks = [
    block('a', '2030-06-01T10:00:00Z', '2030-06-01T12:00:00Z', 'busy'),
    block('b', '2030-06-01T11:00:00Z', '2030-06-01T13:00:00Z', 'dnd'),
    block('c', '2030-06-01T11:00:00Z', '2030-06-01T14:00:00Z', 'available'),
  ]

  it('es disponible sin bloques activos', () => {
    expect(resolveStatus([], at('2030-06-01T10:00:00Z'))).toBe('available')
    expect(resolveStatus(blocks, at('2030-06-01T09:59:59Z'))).toBe('available')
  })

  it('el inicio es inclusivo y el fin exclusivo', () => {
    expect(resolveStatus(blocks, at('2030-06-01T10:00:00Z'))).toBe('busy')
    expect(resolveStatus(blocks, at('2030-06-01T14:00:00Z'))).toBe('available')
    expect(resolveStatus([blocks[0]!], at('2030-06-01T12:00:00Z'))).toBe('available')
  })

  it('prioriza dnd > busy > available', () => {
    expect(resolveStatus(blocks, at('2030-06-01T11:30:00Z'))).toBe('dnd')
    expect(resolveStatus(blocks, at('2030-06-01T13:30:00Z'))).toBe('available')
    expect(
      resolveStatus(
        [block('x', '2030-06-01T10:00:00Z', '2030-06-01T12:00:00Z', 'available'), blocks[0]!],
        at('2030-06-01T10:30:00Z'),
      ),
    ).toBe('busy')
  })
})

describe('planOverlap', () => {
  const incoming = { startsAt: at('2030-06-01T10:00:00Z'), endsAt: at('2030-06-01T12:00:00Z') }

  it('ignora bloques contiguos o separados', () => {
    const plan = planOverlap(
      [
        block('before', '2030-06-01T08:00:00Z', '2030-06-01T10:00:00Z'),
        block('after', '2030-06-01T12:00:00Z', '2030-06-01T13:00:00Z'),
      ],
      incoming,
    )
    expect(plan).toEqual({ remove: [], trim: [], split: [] })
  })

  it('elimina los bloques cubiertos por completo', () => {
    const plan = planOverlap(
      [
        block('in', '2030-06-01T10:30:00Z', '2030-06-01T11:00:00Z'),
        block('same', '2030-06-01T10:00:00Z', '2030-06-01T12:00:00Z'),
      ],
      incoming,
    )
    expect(plan.remove).toEqual(['in', 'same'])
  })

  it('recorta por el extremo solapado', () => {
    const plan = planOverlap(
      [
        block('left', '2030-06-01T09:00:00Z', '2030-06-01T11:00:00Z'),
        block('right', '2030-06-01T11:00:00Z', '2030-06-01T13:00:00Z'),
      ],
      incoming,
    )
    expect(plan.trim).toEqual([
      { id: 'left', startsAt: at('2030-06-01T09:00:00Z'), endsAt: incoming.startsAt },
      { id: 'right', startsAt: incoming.endsAt, endsAt: at('2030-06-01T13:00:00Z') },
    ])
    expect(plan.remove).toEqual([])
  })

  it('parte en dos el bloque que contiene al nuevo, conservando estado y nota', () => {
    const outer = {
      ...block('outer', '2030-06-01T08:00:00Z', '2030-06-01T14:00:00Z', 'dnd'),
      note: 'x',
    }
    const plan = planOverlap([outer], incoming)
    expect(plan.trim).toEqual([
      { id: 'outer', startsAt: outer.startsAt, endsAt: incoming.startsAt },
    ])
    expect(plan.split).toEqual([
      { status: 'dnd', note: 'x', startsAt: incoming.endsAt, endsAt: outer.endsAt },
    ])
  })
})

describe('quickBlock', () => {
  const now = new Date(2030, 5, 1, 15, 30)

  it('ocupado 1 h y 3 h', () => {
    expect(quickBlock('busy1h', now)).toEqual({
      status: 'busy',
      startsAt: now,
      endsAt: new Date(2030, 5, 1, 16, 30),
    })
    expect(quickBlock('busy3h', now).endsAt).toEqual(new Date(2030, 5, 1, 18, 30))
  })

  it('hasta mañana termina a las 08:00 y "hoy" a medianoche', () => {
    expect(quickBlock('busyTomorrow', now).endsAt).toEqual(new Date(2030, 5, 2, 8, 0))
    expect(quickBlock('dndToday', now)).toMatchObject({
      status: 'dnd',
      endsAt: new Date(2030, 5, 2, 0, 0),
    })
    expect(quickBlock('available', now).status).toBe('available')
  })
})

describe('buildAvailabilitySchema', () => {
  const valid = { status: 'busy', startsAt: '2030-06-01T10:00:00Z', endsAt: '2030-06-01T11:00:00Z' }
  const schema = buildAvailabilitySchema()

  it('acepta una franja válida y normaliza la nota', () => {
    expect(schema.parse({ ...valid, note: '  ' }).note).toBeNull()
    expect(schema.parse({ ...valid, note: ' Dentista ' }).note).toBe('Dentista')
  })

  it('rechaza fin <= inicio, más de 31 días, estado y notas inválidos', () => {
    expect(schema.safeParse({ ...valid, endsAt: valid.startsAt }).success).toBe(false)
    expect(schema.safeParse({ ...valid, endsAt: '2030-07-02T10:00:01Z' }).success).toBe(false)
    expect(schema.safeParse({ ...valid, endsAt: '2030-07-02T10:00:00Z' }).success).toBe(true)
    expect(schema.safeParse({ ...valid, status: 'away' }).success).toBe(false)
    expect(schema.safeParse({ ...valid, note: 'x'.repeat(81) }).success).toBe(false)
    expect(schema.safeParse({ ...valid, startsAt: '2030-06-01 10:00' }).success).toBe(false)
  })
})
