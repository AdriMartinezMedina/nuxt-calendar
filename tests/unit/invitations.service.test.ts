import { beforeAll, describe, expect, it } from 'vitest'
import type { Db } from '../../server/db'
import { createCalendar, listMembers } from '../../server/services/calendars'
import {
  acceptInvitation,
  createInvitation,
  listInvitations,
  previewInvitation,
  revokeInvitation,
} from '../../server/services/invitations'
import { createTestDb, createUser } from './helpers/db'

let db: Db
beforeAll(async () => {
  db = await createTestDb()
})

async function setup() {
  const owner = await createUser(db, 'Owner')
  const calendar = await createCalendar(db, owner.id, { name: 'Amigos' })
  return { owner, calendar }
}

describe('createInvitation', () => {
  it('solo el propietario puede invitar', async () => {
    const { owner, calendar } = await setup()
    const editor = await createUser(db, 'Editor')
    const invitation = await createInvitation(db, owner.id, calendar.id, { role: 'editor' })
    await acceptInvitation(db, editor, invitation.token)
    await expect(
      createInvitation(db, editor.id, calendar.id, { role: 'viewer' }),
    ).rejects.toMatchObject({ statusCode: 403 })
  })

  it('genera tokens únicos con caducidad futura', async () => {
    const { owner, calendar } = await setup()
    const a = await createInvitation(db, owner.id, calendar.id, { role: 'viewer' })
    const b = await createInvitation(db, owner.id, calendar.id, { role: 'viewer' })
    expect(a.token).not.toBe(b.token)
    expect(new Date(a.expiresAt).getTime()).toBeGreaterThan(Date.now())
  })
})

describe('previewInvitation / acceptInvitation', () => {
  it('muestra datos mínimos y permite unirse con el rol invitado', async () => {
    const { owner, calendar } = await setup()
    const guest = await createUser(db, 'Guest')
    const invitation = await createInvitation(db, owner.id, calendar.id, { role: 'viewer' })

    expect(await previewInvitation(db, invitation.token)).toMatchObject({
      calendarName: 'Amigos',
      role: 'viewer',
    })
    expect(await acceptInvitation(db, guest, invitation.token)).toEqual({ calendarId: calendar.id })

    const members = await listMembers(db, owner.id, calendar.id)
    expect(members.find((m) => m.userId === guest.id)?.role).toBe('viewer')
  })

  it('es idempotente si el usuario ya es miembro y no degrada su rol', async () => {
    const { owner, calendar } = await setup()
    const invitation = await createInvitation(db, owner.id, calendar.id, { role: 'viewer' })
    await acceptInvitation(db, owner, invitation.token)
    const members = await listMembers(db, owner.id, calendar.id)
    expect(members).toHaveLength(1)
    expect(members[0]!.role).toBe('owner')
  })

  it('rechaza tokens inexistentes y caducados', async () => {
    const { owner, calendar } = await setup()
    const guest = await createUser(db, 'Late')
    await expect(previewInvitation(db, 'no-existe')).rejects.toMatchObject({ statusCode: 404 })

    const past = new Date(Date.now() - 30 * 86_400_000)
    const expired = await createInvitation(db, owner.id, calendar.id, { role: 'viewer' }, past)
    await expect(acceptInvitation(db, guest, expired.token)).rejects.toMatchObject({
      statusCode: 404,
    })
    expect(await listInvitations(db, owner.id, calendar.id)).toEqual([])
  })

  it('una invitación por email solo la acepta ese email y es de un solo uso', async () => {
    const { owner, calendar } = await setup()
    const target = await createUser(db, 'Target')
    const other = await createUser(db, 'Other')
    const invitation = await createInvitation(db, owner.id, calendar.id, {
      role: 'editor',
      email: target.email.toUpperCase(),
    })

    await expect(acceptInvitation(db, other, invitation.token)).rejects.toMatchObject({
      statusCode: 403,
      data: { code: 'invitation_email_mismatch' },
    })
    await acceptInvitation(db, target, invitation.token)
    await expect(previewInvitation(db, invitation.token)).rejects.toMatchObject({
      statusCode: 404,
    })
  })

  it('un enlace abierto se puede reutilizar', async () => {
    const { owner, calendar } = await setup()
    const invitation = await createInvitation(db, owner.id, calendar.id, { role: 'viewer' })
    await acceptInvitation(db, await createUser(db, 'One'), invitation.token)
    await acceptInvitation(db, await createUser(db, 'Two'), invitation.token)
    expect(await listMembers(db, owner.id, calendar.id)).toHaveLength(3)
  })
})

describe('revokeInvitation', () => {
  it('invalida el enlace y solo lo hace el propietario del calendario', async () => {
    const { owner, calendar } = await setup()
    const stranger = await createUser(db, 'Stranger')
    const invitation = await createInvitation(db, owner.id, calendar.id, { role: 'viewer' })

    await expect(
      revokeInvitation(db, stranger.id, calendar.id, invitation.id),
    ).rejects.toMatchObject({
      statusCode: 404,
    })
    await revokeInvitation(db, owner.id, calendar.id, invitation.id)
    await expect(previewInvitation(db, invitation.token)).rejects.toMatchObject({ statusCode: 404 })
    await expect(revokeInvitation(db, owner.id, calendar.id, invitation.id)).rejects.toMatchObject({
      statusCode: 404,
    })
  })
})
