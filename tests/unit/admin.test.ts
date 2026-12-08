import { describe, expect, it } from 'vitest'
import { formatEventWhen } from '../../app/utils/format'
import { isAdminUser, parseAdminEmails } from '../../shared/utils/admin'

describe('parseAdminEmails', () => {
  it('separa por comas, espacios o saltos de línea, en minúsculas y sin duplicados', () => {
    expect(parseAdminEmails(' Ana@Example.com, luis@example.com\nana@example.com;x@y.z ')).toEqual([
      'ana@example.com',
      'luis@example.com',
      'x@y.z',
    ])
  })

  it('ignora valores vacíos, no textuales o sin @', () => {
    expect(parseAdminEmails('')).toEqual([])
    expect(parseAdminEmails(undefined)).toEqual([])
    expect(parseAdminEmails(42)).toEqual([])
    expect(parseAdminEmails('admin, ,')).toEqual([])
  })
})

describe('isAdminUser', () => {
  it('es admin por rol o por email de configuración (sin distinguir mayúsculas)', () => {
    expect(isAdminUser({ role: 'admin', email: 'a@x.com' }, [])).toBe(true)
    expect(isAdminUser({ role: 'user', email: 'A@X.com' }, ['a@x.com'])).toBe(true)
    expect(isAdminUser({ role: 'user', email: 'b@x.com' }, ['a@x.com'])).toBe(false)
  })
})

describe('formatEventWhen', () => {
  it('muestra fecha y hora en la zona del evento', () => {
    const text = formatEventWhen(
      {
        allDay: false,
        startsAt: '2026-12-10T13:00:00.000Z',
        endsAt: '2026-12-10T14:00:00.000Z',
        timezone: 'Europe/Madrid',
      },
      'es-ES',
    )
    expect(text).toContain('10')
    expect(text).toContain('14:00')
  })

  it('un día completo se muestra sin hora y un rango de días como rango', () => {
    const one = formatEventWhen(
      {
        allDay: true,
        startsAt: '2026-12-10T00:00:00.000Z',
        endsAt: '2026-12-11T00:00:00.000Z',
        timezone: 'Europe/Madrid',
      },
      'es-ES',
    )
    expect(one).toMatch(/10/)
    expect(one).not.toMatch(/:/)
    const range = formatEventWhen(
      {
        allDay: true,
        startsAt: '2026-12-26T00:00:00.000Z',
        endsAt: '2026-12-30T00:00:00.000Z',
        timezone: 'Europe/Madrid',
      },
      'es-ES',
    )
    expect(range).toMatch(/26/)
    expect(range).toMatch(/29/)
    expect(range).not.toMatch(/30/)
  })
})
