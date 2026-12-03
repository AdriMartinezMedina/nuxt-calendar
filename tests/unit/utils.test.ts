import { describe, expect, it } from 'vitest'
import { hashPassword, verifyPassword } from '../../server/utils/password'
import { createRateLimiter } from '../../server/utils/rate-limit'
import { isSameOrigin, safeRedirect } from '../../shared/utils/security'
import { buildRegisterSchema, buildLoginSchema } from '../../shared/schemas/auth'
import {
  buildCalendarSchema,
  buildInvitationSchema,
  buildMemberUpdateSchema,
} from '../../shared/schemas/calendar'

describe('password', () => {
  it('verifica la contraseña correcta y rechaza la incorrecta', async () => {
    const hash = await hashPassword('secreto-123')
    expect(hash).not.toContain('secreto-123')
    expect(await verifyPassword('secreto-123', hash)).toBe(true)
    expect(await verifyPassword('otra', hash)).toBe(false)
  })

  it('usa sal distinta en cada hash y rechaza formatos inválidos', async () => {
    expect(await hashPassword('x')).not.toBe(await hashPassword('x'))
    expect(await verifyPassword('x', 'basura')).toBe(false)
  })
})

describe('createRateLimiter', () => {
  it('bloquea al superar el límite y libera al pasar la ventana', () => {
    const limiter = createRateLimiter({ limit: 2, windowMs: 1000 })
    expect(limiter.hit('ip', 0)).toBe(true)
    expect(limiter.hit('ip', 10)).toBe(true)
    expect(limiter.hit('ip', 20)).toBe(false)
    expect(limiter.hit('otra', 20)).toBe(true)
    expect(limiter.hit('ip', 1500)).toBe(true)
  })
})

describe('isSameOrigin', () => {
  it.each([
    ['http://localhost:3000', 'localhost:3000', true],
    [undefined, 'localhost:3000', true],
    ['http://evil.com', 'localhost:3000', false],
    ['not a url', 'localhost:3000', false],
    ['http://localhost:3000', undefined, false],
  ])('origin=%s host=%s → %s', (origin, host, expected) => {
    expect(isSameOrigin(origin, host)).toBe(expected)
  })
})

describe('safeRedirect', () => {
  it.each([
    ['/calendars/1', '/calendars/1'],
    ['//evil.com', '/calendars'],
    ['https://evil.com', '/calendars'],
    ['/\\evil.com', '/calendars'],
    [undefined, '/calendars'],
    [['/a'], '/calendars'],
  ])('%s → %s', (input, expected) => {
    expect(safeRedirect(input)).toBe(expected)
  })
})

describe('schemas', () => {
  it('registro: normaliza el email y exige contraseña mínima', () => {
    const schema = buildRegisterSchema()
    expect(
      schema.parse({ name: ' Ana ', email: ' ANA@Example.COM ', password: 'password123' }),
    ).toEqual({
      name: 'Ana',
      email: 'ana@example.com',
      password: 'password123',
    })
    expect(
      schema.safeParse({ name: 'Ana', email: 'ana@example.com', password: 'short' }).success,
    ).toBe(false)
    expect(
      schema.safeParse({ name: '', email: 'ana@example.com', password: 'password123' }).success,
    ).toBe(false)
    expect(
      schema.safeParse({ name: 'Ana', email: 'no-email', password: 'password123' }).success,
    ).toBe(false)
  })

  it('usa el traductor para los mensajes', () => {
    const result = buildLoginSchema((key) => `T:${key}`).safeParse({ email: 'x', password: '' })
    expect(result.success).toBe(false)
    expect(JSON.stringify(result.error?.issues)).toContain('T:validation.email')
  })

  it('calendario: nombre obligatorio y descripción vacía → undefined', () => {
    const schema = buildCalendarSchema()
    expect(schema.safeParse({ name: '  ' }).success).toBe(false)
    expect(schema.parse({ name: 'A', description: '  ' }).description).toBeUndefined()
  })

  it('miembro: exige rol o color válidos', () => {
    const schema = buildMemberUpdateSchema()
    expect(schema.safeParse({}).success).toBe(false)
    expect(schema.safeParse({ role: 'admin' }).success).toBe(false)
    expect(schema.safeParse({ color: 'red' }).success).toBe(false)
    expect(schema.safeParse({ color: '#aabbcc' }).success).toBe(true)
  })

  it('invitación: no admite el rol owner', () => {
    const schema = buildInvitationSchema()
    expect(schema.safeParse({ role: 'owner' }).success).toBe(false)
    expect(schema.safeParse({ role: 'editor', email: 'a@b.co' }).success).toBe(true)
  })
})
