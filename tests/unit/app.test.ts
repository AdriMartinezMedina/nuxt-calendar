import { describe, expect, it } from 'vitest'
import { readFileSync } from 'node:fs'
import { formatDate, getErrorCode, initialOf } from '../../app/utils/api-error'

const load = (lang: string) =>
  JSON.parse(readFileSync(`i18n/locales/${lang}.json`, 'utf8')) as Record<string, unknown>

function flatten(obj: Record<string, unknown>, prefix = ''): string[] {
  return Object.entries(obj).flatMap(([key, value]) =>
    typeof value === 'object' && value !== null
      ? flatten(value as Record<string, unknown>, `${prefix}${key}.`)
      : [`${prefix}${key}`],
  )
}

describe('i18n', () => {
  it('es y en tienen exactamente las mismas claves', () => {
    expect(flatten(load('en')).sort()).toEqual(flatten(load('es')).sort())
  })

  it('todos los códigos de error de la API tienen traducción', () => {
    const codes = readFileSync('server/services/errors.ts', 'utf8')
      .match(/'[a-z_]+'/g)!
      .map((c) => c.replaceAll("'", ''))
    const keys = new Set(flatten(load('es')))
    for (const code of codes) expect(keys.has(`errors.${code}`), code).toBe(true)
  })
})

describe('api-error utils', () => {
  it('extrae el código de un error de $fetch y usa unknown por defecto', () => {
    expect(getErrorCode({ data: { data: { code: 'email_taken' } } })).toBe('email_taken')
    expect(getErrorCode({ data: {} })).toBe('unknown')
    expect(getErrorCode(null)).toBe('unknown')
    expect(getErrorCode(new Error('x'))).toBe('unknown')
  })

  it('initialOf devuelve la inicial en mayúscula', () => {
    expect(initialOf(' ana')).toBe('A')
    expect(initialOf('')).toBe('?')
  })

  it('formatDate respeta el idioma', () => {
    expect(formatDate('2026-03-05T12:00:00Z', 'en-US')).toContain('2026')
  })
})
