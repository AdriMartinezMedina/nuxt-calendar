import { beforeAll, describe, expect, it } from 'vitest'
import type { Db } from '../../server/db'
import { findOrCreateGoogleUser, registerUser, verifyCredentials } from '../../server/services/auth'
import { createTestDb } from './helpers/db'

let db: Db
beforeAll(async () => {
  db = await createTestDb()
})

describe('registerUser', () => {
  it('crea el usuario con el email normalizado y sin exponer el hash', async () => {
    const user = await registerUser(db, {
      name: 'Ana',
      email: 'ANA@Example.com',
      password: 'password123',
    })
    expect(user.email).toBe('ana@example.com')
    expect(user).not.toHaveProperty('passwordHash')
  })

  it('rechaza un email ya registrado (sin distinguir mayúsculas)', async () => {
    await registerUser(db, { name: 'Luis', email: 'luis@example.com', password: 'password123' })
    await expect(
      registerUser(db, { name: 'Otro', email: 'LUIS@example.com', password: 'password123' }),
    ).rejects.toMatchObject({ statusCode: 409, data: { code: 'email_taken' } })
  })
})

describe('verifyCredentials', () => {
  it('devuelve el usuario con credenciales correctas', async () => {
    await registerUser(db, { name: 'Eva', email: 'eva@example.com', password: 'password123' })
    const user = await verifyCredentials(db, 'EVA@example.com', 'password123')
    expect(user.name).toBe('Eva')
  })

  it('rechaza contraseña incorrecta y usuario inexistente con el mismo error', async () => {
    await registerUser(db, { name: 'Pau', email: 'pau@example.com', password: 'password123' })
    for (const [email, password] of [
      ['pau@example.com', 'wrong-password'],
      ['nadie@example.com', 'password123'],
    ] as const) {
      await expect(verifyCredentials(db, email, password)).rejects.toMatchObject({
        statusCode: 401,
        data: { code: 'invalid_credentials' },
      })
    }
  })

  it('no permite entrar con contraseña a una cuenta solo de Google', async () => {
    await findOrCreateGoogleUser(db, {
      googleId: 'g-only',
      email: 'google-only@example.com',
      name: 'G',
      emailVerified: true,
    })
    await expect(verifyCredentials(db, 'google-only@example.com', '')).rejects.toMatchObject({
      statusCode: 401,
    })
  })
})

describe('findOrCreateGoogleUser', () => {
  const profile = { googleId: 'g-1', email: 'g1@example.com', name: 'G1', emailVerified: true }

  it('crea el usuario la primera vez y lo reutiliza después', async () => {
    const first = await findOrCreateGoogleUser(db, profile)
    const second = await findOrCreateGoogleUser(db, profile)
    expect(second.id).toBe(first.id)
  })

  it('vincula la cuenta existente con el mismo email verificado', async () => {
    const existing = await registerUser(db, {
      name: 'Mixta',
      email: 'mixta@example.com',
      password: 'password123',
    })
    const linked = await findOrCreateGoogleUser(db, {
      googleId: 'g-2',
      email: 'mixta@example.com',
      name: 'Mixta',
      emailVerified: true,
    })
    expect(linked.id).toBe(existing.id)
  })

  it('rechaza emails de Google sin verificar', async () => {
    await expect(
      findOrCreateGoogleUser(db, {
        googleId: 'g-3',
        email: 'unverified@example.com',
        name: 'U',
        emailVerified: false,
      }),
    ).rejects.toMatchObject({ statusCode: 403, data: { code: 'email_not_verified' } })
  })
})
