import { beforeAll, describe, expect, it } from 'vitest'
import type { Db } from '../../server/db'
import {
  createCalendar,
  deleteCalendar,
  getCalendar,
  listCalendars,
  listMembers,
  removeMember,
  requireMembership,
  updateCalendar,
  updateMember,
} from '../../server/services/calendars'
import { acceptInvitation, createInvitation } from '../../server/services/invitations'
import { createTestDb, createUser } from './helpers/db'

let db: Db
beforeAll(async () => {
  db = await createTestDb()
})

async function setup() {
  const owner = await createUser(db, 'Owner')
  const calendar = await createCalendar(db, owner.id, { name: 'Pareja' })
  return { owner, calendar }
}

async function addMember(calendarId: string, ownerId: string, role: 'editor' | 'viewer') {
  const user = await createUser(db, role)
  const invitation = await createInvitation(db, ownerId, calendarId, { role })
  await acceptInvitation(db, user, invitation.token)
  return user
}

describe('createCalendar / listCalendars', () => {
  it('el creador es propietario y aparece en su lista con su color', async () => {
    const { owner, calendar } = await setup()
    expect(calendar.role).toBe('owner')
    const list = await listCalendars(db, owner.id)
    expect(list).toEqual([
      expect.objectContaining({ id: calendar.id, name: 'Pareja', role: 'owner', memberCount: 1 }),
    ])
    expect(list[0]!.color).toMatch(/^#[0-9a-f]{6}$/)
  })

  it('no lista calendarios ajenos', async () => {
    const { calendar } = await setup()
    const stranger = await createUser(db, 'Stranger')
    expect(await listCalendars(db, stranger.id)).toEqual([])
    await expect(getCalendar(db, stranger.id, calendar.id)).rejects.toMatchObject({
      statusCode: 404,
    })
  })
})

describe('requireMembership', () => {
  it('devuelve 404 para ids que no son uuid', async () => {
    const { owner } = await setup()
    await expect(requireMembership(db, owner.id, 'no-es-uuid')).rejects.toMatchObject({
      statusCode: 404,
    })
  })

  it('devuelve 403 si el rol es insuficiente', async () => {
    const { owner, calendar } = await setup()
    const viewer = await addMember(calendar.id, owner.id, 'viewer')
    await expect(requireMembership(db, viewer.id, calendar.id, 'editor')).rejects.toMatchObject({
      statusCode: 403,
    })
  })
})

describe('updateCalendar / deleteCalendar', () => {
  it('solo el propietario edita y elimina', async () => {
    const { owner, calendar } = await setup()
    const editor = await addMember(calendar.id, owner.id, 'editor')
    await expect(
      updateCalendar(db, editor.id, calendar.id, { name: 'Hack' }),
    ).rejects.toMatchObject({ statusCode: 403 })
    await expect(deleteCalendar(db, editor.id, calendar.id)).rejects.toMatchObject({
      statusCode: 403,
    })

    const updated = await updateCalendar(db, owner.id, calendar.id, {
      name: 'Familia',
      description: 'Casa',
    })
    expect(updated).toMatchObject({ name: 'Familia', description: 'Casa' })

    await deleteCalendar(db, owner.id, calendar.id)
    await expect(getCalendar(db, owner.id, calendar.id)).rejects.toMatchObject({ statusCode: 404 })
  })
})

describe('miembros', () => {
  it('asigna colores distintos a cada miembro', async () => {
    const { owner, calendar } = await setup()
    await addMember(calendar.id, owner.id, 'editor')
    await addMember(calendar.id, owner.id, 'viewer')
    const members = await listMembers(db, owner.id, calendar.id)
    expect(new Set(members.map((m) => m.color)).size).toBe(3)
  })

  it('un viewer puede ver los miembros pero no cambiar roles', async () => {
    const { owner, calendar } = await setup()
    const viewer = await addMember(calendar.id, owner.id, 'viewer')
    expect(await listMembers(db, viewer.id, calendar.id)).toHaveLength(2)
    await expect(
      updateMember(db, viewer.id, calendar.id, viewer.id, { role: 'owner' }),
    ).rejects.toMatchObject({ statusCode: 403 })
  })

  it('el propietario cambia roles y no puede dejar el calendario sin propietario', async () => {
    const { owner, calendar } = await setup()
    const editor = await addMember(calendar.id, owner.id, 'editor')
    await updateMember(db, owner.id, calendar.id, editor.id, { role: 'viewer' })
    const members = await listMembers(db, owner.id, calendar.id)
    expect(members.find((m) => m.userId === editor.id)?.role).toBe('viewer')

    await expect(
      updateMember(db, owner.id, calendar.id, owner.id, { role: 'editor' }),
    ).rejects.toMatchObject({ statusCode: 409, data: { code: 'last_owner' } })
  })

  it('cada miembro cambia solo su propio color y no puede repetir uno en uso', async () => {
    const { owner, calendar } = await setup()
    const editor = await addMember(calendar.id, owner.id, 'editor')
    await expect(
      updateMember(db, owner.id, calendar.id, editor.id, { color: '#123456' }),
    ).rejects.toMatchObject({ statusCode: 403 })

    await updateMember(db, editor.id, calendar.id, editor.id, { color: '#123456' })
    await expect(
      updateMember(db, owner.id, calendar.id, owner.id, { color: '#123456' }),
    ).rejects.toMatchObject({ statusCode: 409, data: { code: 'color_taken' } })
  })

  it('permite salir a un miembro, pero no al último propietario', async () => {
    const { owner, calendar } = await setup()
    const editor = await addMember(calendar.id, owner.id, 'editor')
    await removeMember(db, editor.id, calendar.id, editor.id)
    expect(await listMembers(db, owner.id, calendar.id)).toHaveLength(1)
    await expect(removeMember(db, owner.id, calendar.id, owner.id)).rejects.toMatchObject({
      statusCode: 409,
      data: { code: 'last_owner' },
    })
  })

  it('solo el propietario expulsa a otros', async () => {
    const { owner, calendar } = await setup()
    const editor = await addMember(calendar.id, owner.id, 'editor')
    const viewer = await addMember(calendar.id, owner.id, 'viewer')
    await expect(removeMember(db, editor.id, calendar.id, viewer.id)).rejects.toMatchObject({
      statusCode: 403,
    })
    await removeMember(db, owner.id, calendar.id, viewer.id)
    expect(await listMembers(db, owner.id, calendar.id)).toHaveLength(2)
  })
})
