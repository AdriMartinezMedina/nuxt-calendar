import { describe, expect, it } from 'vitest'
import {
  addDaysIso,
  crossesMidnight,
  dateRange,
  expandPattern,
  isIsoDate,
  parsePattern,
} from '../../shared/utils/shifts'
import { DEFAULT_SHIFT_TEMPLATES } from '../../shared/constants'
import { buildShiftBatchSchema, buildShiftTemplateSchema } from '../../shared/schemas/shift'

describe('turnos: fechas', () => {
  it('suma días cruzando mes, año y bisiesto', () => {
    expect(addDaysIso('2026-01-31', 1)).toBe('2026-02-01')
    expect(addDaysIso('2027-12-31', 1)).toBe('2028-01-01')
    expect(addDaysIso('2028-02-28', 1)).toBe('2028-02-29')
    expect(addDaysIso('2026-03-01', -1)).toBe('2026-02-28')
  })

  it('genera rangos inclusivos y valida fechas reales', () => {
    expect(dateRange('2026-03-30', '2026-04-02')).toHaveLength(4)
    expect(dateRange('2026-04-02', '2026-03-30')).toEqual([])
    expect(isIsoDate('2026-02-30')).toBe(false)
    expect(isIsoDate('2026-02-28')).toBe(true)
  })

  it('el cambio de horario no altera el recuento de días', () => {
    expect(dateRange('2026-03-28', '2026-03-31')).toEqual([
      '2026-03-28',
      '2026-03-29',
      '2026-03-30',
      '2026-03-31',
    ])
  })
})

describe('turnos: medianoche', () => {
  it('detecta los turnos que cruzan la medianoche', () => {
    expect(crossesMidnight('22:00', '06:00')).toBe(true)
    expect(crossesMidnight('06:00', '14:00')).toBe(false)
    expect(crossesMidnight('08:00', '08:00')).toBe(true)
    expect(crossesMidnight(null, null)).toBe(false)
  })
})

describe('turnos: patrones', () => {
  const codes = ['M', 'T', 'N', 'L']

  it('interpreta 2M-2T-2N-4L', () => {
    expect(parsePattern('2M-2T-2N-4L', codes)).toEqual({
      steps: [
        { code: 'M', days: 2 },
        { code: 'T', days: 2 },
        { code: 'N', days: 2 },
        { code: 'L', days: 4 },
      ],
      unknown: [],
    })
  })

  it('admite espacios, comas, minúsculas y bloques de un día', () => {
    expect(parsePattern('m, 2l t', codes).steps).toEqual([
      { code: 'M', days: 1 },
      { code: 'L', days: 2 },
      { code: 'T', days: 1 },
    ])
  })

  it('informa de los códigos desconocidos y de los tamaños no válidos', () => {
    expect(parsePattern('2M-3X-0T-999N', codes)).toEqual({
      steps: [{ code: 'M', days: 2 }],
      unknown: ['3X', '0T', '999N'],
    })
  })

  it('reparte el patrón cíclicamente sobre un rango', () => {
    const { steps } = parsePattern('2M-1L', codes)
    expect(expandPattern(steps, '2026-06-01', '2026-06-07').map((d) => d.code)).toEqual([
      'M',
      'M',
      'L',
      'M',
      'M',
      'L',
      'M',
    ])
    expect(expandPattern([], '2026-06-01', '2026-06-07')).toEqual([])
  })
})

describe('turnos: esquemas', () => {
  const base = { name: 'Mañana', code: 'M', color: '#f59e0b', startTime: '06:00', endTime: '14:00' }
  const template = buildShiftTemplateSchema()

  it('acepta turnos con horario y turnos de día completo', () => {
    expect(template.safeParse(base).success).toBe(true)
    expect(template.parse({ ...base, startTime: null, endTime: null })).toMatchObject({
      startTime: null,
      endTime: null,
    })
  })

  it('rechaza horarios incompletos, mal formados y códigos inválidos', () => {
    expect(template.safeParse({ ...base, endTime: null }).success).toBe(false)
    expect(template.safeParse({ ...base, startTime: '25:00' }).success).toBe(false)
    expect(template.safeParse({ ...base, code: '2M' }).success).toBe(false)
    expect(template.safeParse({ ...base, code: 'ABCD' }).success).toBe(false)
    expect(template.safeParse({ ...base, color: 'red' }).success).toBe(false)
  })

  it('limita el lote de asignaciones', () => {
    const batch = buildShiftBatchSchema()
    const userId = '00000000-0000-4000-8000-000000000000'
    const one = { date: '2026-06-01', templateId: null }
    expect(batch.safeParse({ userId, assignments: [one] }).success).toBe(true)
    expect(batch.safeParse({ userId, assignments: [] }).success).toBe(false)
    expect(batch.safeParse({ userId, assignments: Array(401).fill(one) }).success).toBe(false)
    expect(
      batch.safeParse({ userId, assignments: [{ date: '2026-02-30', templateId: null }] }).success,
    ).toBe(false)
  })
})

describe('plantillas: blocksTime', () => {
  const base = { name: 'Libre', code: 'L', color: '#22c55e', startTime: null, endTime: null }

  it('por defecto bloquea el tiempo y se puede desactivar', () => {
    const schema = buildShiftTemplateSchema()
    expect(schema.parse(base).blocksTime).toBe(true)
    expect(schema.parse({ ...base, blocksTime: false }).blocksTime).toBe(false)
    expect(schema.safeParse({ ...base, blocksTime: 'no' }).success).toBe(false)
  })

  it('las plantillas habituales: Libre no bloquea, Vacaciones y los turnos con horario sí', () => {
    const blocks = Object.fromEntries(
      DEFAULT_SHIFT_TEMPLATES.map((tpl) => [tpl.key, tpl.blocksTime]),
    )
    expect(blocks).toEqual({
      morning: true,
      afternoon: true,
      night: true,
      off: false,
      vacation: true,
    })
  })
})
