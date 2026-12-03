import { describe, expect, it } from 'vitest'
import { shiftBandsOnDay } from '../../shared/utils/shift-overlay'
import type { ShiftAssignmentDTO, ShiftTemplateDTO } from '../../shared/types/api'

const tpl = (
  id: string,
  code: string,
  startTime: string | null,
  endTime: string | null,
): ShiftTemplateDTO => ({
  id,
  name: code,
  code,
  color: '#3b82f6',
  startTime,
  endTime,
  crossesMidnight: !!startTime && !!endTime && endTime <= startTime,
})
const templates = [
  tpl('m', 'M', '06:00', '14:00'),
  tpl('n', 'N', '22:00', '06:00'),
  tpl('l', 'L', null, null),
]
const members = [
  { userId: 'a', name: 'Ana', color: '#ef4444' },
  { userId: 'b', name: 'Luis', color: '#22c55e' },
]
const as = (userId: string, date: string, templateId: string): ShiftAssignmentDTO => ({
  userId,
  date,
  templateId,
})

describe('shiftBandsOnDay', () => {
  it('devuelve la franja horaria de un turno diurno', () => {
    const [band] = shiftBandsOnDay('2030-06-10', [as('a', '2030-06-10', 'm')], templates, members)
    expect(band).toMatchObject({
      code: 'M',
      startMinute: 360,
      endMinute: 840,
      fullDay: false,
      continuation: false,
    })
  })

  it('el turno nocturno ocupa hasta medianoche y continúa al día siguiente', () => {
    const list = [as('a', '2030-06-10', 'n')]
    const [start] = shiftBandsOnDay('2030-06-10', list, templates, members)
    expect(start).toMatchObject({ startMinute: 1320, endMinute: 1440, continuation: false })
    const [next] = shiftBandsOnDay('2030-06-11', list, templates, members)
    expect(next).toMatchObject({ startMinute: 0, endMinute: 360, continuation: true })
    expect(shiftBandsOnDay('2030-06-12', list, templates, members)).toEqual([])
  })

  it('un turno diurno del día anterior no continúa', () => {
    expect(shiftBandsOnDay('2030-06-11', [as('a', '2030-06-10', 'm')], templates, members)).toEqual(
      [],
    )
  })

  it('un turno sin horario es de día completo', () => {
    const [band] = shiftBandsOnDay('2030-06-10', [as('a', '2030-06-10', 'l')], templates, members)
    expect(band).toMatchObject({ fullDay: true, startMinute: 0, endMinute: 1440 })
  })

  it('ordena por miembro e ignora plantillas o miembros desconocidos', () => {
    const list = [
      as('b', '2030-06-10', 'm'),
      as('a', '2030-06-10', 'm'),
      as('x', '2030-06-10', 'm'),
      as('a', '2030-06-10', 'zz'),
    ]
    const bands = shiftBandsOnDay('2030-06-10', list, templates, members)
    expect(bands.map((b) => b.userId)).toEqual(['a', 'b'])
  })
})
