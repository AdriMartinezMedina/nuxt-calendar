import { beforeAll, describe, expect, it } from 'vitest'
import { eq } from 'drizzle-orm'
import type { Db } from '../../server/db'
import { calendars, events, invitations, users } from '../../server/db/schema'
import {
  changePassword,
  deleteAccount,
  exportAccount,
  getAccount,
  planAccountDeletion,
  updateProfile,
} from '../../server/services/account'
import { findOrCreateOAuthUser, verifyCredentials } from '../../server/services/auth'
import { createCalendar, listCalendars, listMembers } from '../../server/services/calendars'
import { createEvent, listEvents } from '../../server/services/events'
import { acceptInvitation, createInvitation } from '../../server/services/invitations'
import { buildProfileSchema } from '../../shared/schemas/account'
import { buildEventSchema } from '../../shared/schemas/event'
import { DEFAULT_PREFERENCES } from '../../shared/constants'
import { createTestDb, createUser } from './helpers/db'

let db: Db
beforeAll(async () => {
  db = await createTestDb()
})

const event = (title: string) =>
  buildEventSchema().parse({
    title,
    start: '2026-03-10T21:00',
    end: '2026-03-10T23:00',
    timezone: 'Europe/Madrid',
  })
const march = { from: new Date('2026-03-01T00:00:00Z'), to: new Date('2026-04-01T00:00:00Z') }

async function join(ownerId: string, calendarId: string, role: 'editor' | 'viewer', name = role) {
  const user = await createUser(db, name)
  const invitation = await createInvitation(db, ownerId, calendarId, { role })
  await acceptInvitation(db, user, invitation.token)
  return user
}

describe('getAccount / updateProfile', () => {
  it('devuelve la cuenta con las preferencias por defecto', async () => {
    const user = await createUser(db, 'Ana')
    const account = await getAccount(db, user.id)
    expect(account).toMatchObject({
      id: user.id,
      email: user.email,
      timezone: 'Europe/Madrid',
      hasPassword: true,
      providers: { google: false, apple: false },
      preferences: DEFAULT_PREFERENCES,
    })
  })

  it('actualiza nombre, zona y fusiona las preferencias', async () => {
    const user = await createUser(db, 'Ana')
    await updateProfile(db, user.id, { preferences: { accent: 'indigo', weekStart: 0 } })
    const { account, session } = await updateProfile(
      db,
      user.id,
      buildProfileSchema().parse({
        name: '  Ana María ',
        timezone: 'America/Mexico_City',
        preferences: { eventColorMode: 'category', categoryColors: { work: '#AABBCC' } },
      }),
    )
    expect(account).toMatchObject({ name: 'Ana María', timezone: 'America/Mexico_City' })
    expect(account.preferences).toEqual({
      ...DEFAULT_PREFERENCES,
      accent: 'indigo',
      weekStart: 0,
      eventColorMode: 'category',
      categoryColors: { work: '#aabbcc' },
    })
    // La sesión lleva las preferencias para pintar el tema en el servidor.
    expect(session.preferences).toEqual(account.preferences)
  })

  it('dos cambios de preferencias simultáneos no se pisan', async () => {
    const user = await createUser(db, 'Race')
    await Promise.all([
      updateProfile(db, user.id, { preferences: { accent: 'teal' } }),
      updateProfile(db, user.id, { preferences: { surface: 'cool' } }),
      updateProfile(db, user.id, { preferences: { weekStart: 0 } }),
    ])
    expect((await getAccount(db, user.id)).preferences).toMatchObject({
      accent: 'teal',
      surface: 'cool',
      weekStart: 0,
    })
  })

  it('rechaza zonas horarias y valores de preferencia inválidos', () => {
    const schema = buildProfileSchema()
    expect(schema.safeParse({ timezone: 'Mars/Olympus' }).success).toBe(false)
    expect(schema.safeParse({ preferences: { accent: 'neon' } }).success).toBe(false)
    expect(schema.safeParse({ preferences: { categoryColors: { work: 'red' } } }).success).toBe(
      false,
    )
    expect(schema.safeParse({ preferences: { categoryColors: { boss: '#ffffff' } } }).success).toBe(
      false,
    )
  })
})

describe('changePassword', () => {
  it('pide la contraseña actual y permite entrar con la nueva', async () => {
    const user = await createUser(db, 'Pass')
    await expect(
      changePassword(db, user.id, { currentPassword: 'mal', newPassword: 'nueva-clave-1' }),
    ).rejects.toMatchObject({ statusCode: 403, data: { code: 'invalid_password' } })
    await changePassword(db, user.id, {
      currentPassword: 'password123',
      newPassword: 'nueva-clave-1',
    })
    await expect(verifyCredentials(db, user.email, 'nueva-clave-1')).resolves.toMatchObject({
      id: user.id,
    })
  })

  it('una cuenta solo de Apple puede crear su contraseña sin la actual', async () => {
    const user = await findOrCreateOAuthUser(db, 'apple', {
      providerId: 'apple-only',
      email: 'apple-only@example.com',
      name: '',
      emailVerified: true,
    })
    expect((await getAccount(db, user.id)).hasPassword).toBe(false)
    await changePassword(db, user.id, { newPassword: 'nueva-clave-1' })
    await expect(
      verifyCredentials(db, 'apple-only@example.com', 'nueva-clave-1'),
    ).resolves.toBeTruthy()
  })
})

describe('findOrCreateOAuthUser (Apple)', () => {
  it('crea la cuenta con el nombre del email si Apple no lo envía y la reutiliza', async () => {
    const profile = {
      providerId: 'apple-1',
      email: 'Apple1@Example.com',
      name: '',
      emailVerified: true,
    }
    const first = await findOrCreateOAuthUser(db, 'apple', profile)
    expect(first).toMatchObject({ email: 'apple1@example.com', name: 'apple1' })
    // Las siguientes veces Apple no envía email verificado ni nombre: basta con el id.
    const again = await findOrCreateOAuthUser(db, 'apple', {
      ...profile,
      email: '',
      emailVerified: false,
    })
    expect(again.id).toBe(first.id)
    expect((await getAccount(db, first.id)).providers).toEqual({ google: false, apple: true })
  })

  it('enlaza con una cuenta de email existente solo si el email está verificado', async () => {
    const user = await createUser(db, 'Linked')
    await expect(
      findOrCreateOAuthUser(db, 'apple', {
        providerId: 'apple-x',
        email: user.email,
        name: 'X',
        emailVerified: false,
      }),
    ).rejects.toMatchObject({ statusCode: 403 })
    const linked = await findOrCreateOAuthUser(db, 'apple', {
      providerId: 'apple-x',
      email: user.email,
      name: 'X',
      emailVerified: true,
    })
    expect(linked.id).toBe(user.id)
  })
})

describe('deleteAccount', () => {
  it('exige escribir el email para confirmar', async () => {
    const user = await createUser(db, 'Confirm')
    await expect(deleteAccount(db, user.id, 'otro@example.com')).rejects.toMatchObject({
      statusCode: 422,
      data: { code: 'confirmation_mismatch' },
    })
  })

  it('borra los calendarios en solitario y traspasa los compartidos al miembro de mayor rol', async () => {
    const owner = await createUser(db, 'Leaving')
    const solo = await createCalendar(db, owner.id, { name: 'Solo' })
    const shared = await createCalendar(db, owner.id, { name: 'Casa' })
    const viewer = await join(owner.id, shared.id, 'viewer', 'Viewer')
    const editor = await join(owner.id, shared.id, 'editor', 'Editor')
    await createEvent(db, owner.id, shared.id, event('Mío'))
    await createEvent(db, editor.id, shared.id, event('Del editor'))
    await createInvitation(db, owner.id, shared.id, { role: 'viewer' })

    const plan = await planAccountDeletion(db, owner.id)
    expect(plan.deleted.map((c) => c.name)).toEqual(['Solo'])
    expect(plan.transferred).toEqual([
      expect.objectContaining({ name: 'Casa', to: { id: editor.id, name: editor.name } }),
    ])

    await deleteAccount(db, owner.id, owner.email.toUpperCase())

    expect(await db.query.users.findFirst({ where: eq(users.id, owner.id) })).toBeUndefined()
    expect(await db.query.calendars.findFirst({ where: eq(calendars.id, solo.id) })).toBeUndefined()
    const members = await listMembers(db, editor.id, shared.id)
    expect(members.map((m) => [m.userId, m.role])).toEqual([
      [viewer.id, 'viewer'],
      [editor.id, 'owner'],
    ])
    const remaining = await listEvents(db, editor.id, shared.id, march)
    expect(remaining.map((e) => e.title)).toEqual(['Del editor'])
    const calendar = await db.query.calendars.findFirst({ where: eq(calendars.id, shared.id) })
    expect(calendar?.createdBy).toBe(editor.id)
    expect(
      await db.select().from(invitations).where(eq(invitations.createdBy, owner.id)),
    ).toHaveLength(0)
    expect(await db.select().from(events).where(eq(events.createdBy, owner.id))).toHaveLength(0)
  })

  it('no toca los calendarios con otro propietario y quita al usuario de los ajenos', async () => {
    const owner = await createUser(db, 'Owner')
    const calendar = await createCalendar(db, owner.id, { name: 'Amigos' })
    const guest = await join(owner.id, calendar.id, 'editor', 'Guest')
    await createEvent(db, guest.id, calendar.id, event('Cena del invitado'))
    expect(await planAccountDeletion(db, guest.id)).toEqual({ deleted: [], transferred: [] })

    await deleteAccount(db, guest.id, guest.email)
    expect((await listMembers(db, owner.id, calendar.id)).map((m) => m.userId)).toEqual([owner.id])
    expect(await listEvents(db, owner.id, calendar.id, march)).toEqual([])
    expect(await listCalendars(db, owner.id)).toHaveLength(1)
  })
})

describe('exportAccount', () => {
  it('incluye la cuenta, los calendarios y los eventos propios', async () => {
    const user = await createUser(db, 'Export')
    const calendar = await createCalendar(db, user.id, { name: 'Personal' })
    await createEvent(db, user.id, calendar.id, event('Dentista'))
    const data = await exportAccount(db, user.id)
    expect(data.account.email).toBe(user.email)
    expect(data.calendars).toEqual([expect.objectContaining({ name: 'Personal', role: 'owner' })])
    expect(data.events).toEqual([expect.objectContaining({ title: 'Dentista' })])
    expect(JSON.stringify(data)).not.toContain('scrypt$')
  })
})
