import { beforeAll, describe, expect, it } from 'vitest'
import { and, eq } from 'drizzle-orm'
import type { Db } from '../../server/db'
import { activityLog } from '../../server/db/schema'
import { listActivity, logActivity } from '../../server/services/activity'
import {
  createCalendar,
  removeMember,
  updateCalendar,
  updateMember,
} from '../../server/services/calendars'
import { createEvent, deleteEvent, setAttendance, updateEvent } from '../../server/services/events'
import { acceptInvitation, createInvitation } from '../../server/services/invitations'
import {
  createTemplate,
  deleteTemplate,
  setAssignments,
  updateTemplate,
} from '../../server/services/shifts'
import { buildEventSchema } from '../../shared/schemas/event'
import { buildShiftTemplateSchema } from '../../shared/schemas/shift'
import { createTestDb, createUser } from './helpers/db'

let db: Db
beforeAll(async () => {
  db = await createTestDb()
})

const event = (overrides: Record<string, unknown> = {}) =>
  buildEventSchema().parse({
    title: 'Cena',
    allDay: false,
    start: '2030-06-15T20:00',
    end: '2030-06-15T22:00',
    timezone: 'Europe/Madrid',
    ...overrides,
  })

async function setup() {
  const owner = await createUser(db, 'Owner')
  const calendar = await createCalendar(db, owner.id, { name: 'Actividad' })
  return { owner, calendar }
}

async function join(calendarId: string, ownerId: string, role: 'editor' | 'viewer') {
  const user = await createUser(db, role)
  const invitation = await createInvitation(db, ownerId, calendarId, { role })
  await acceptInvitation(db, user, invitation.token)
  return user
}

async function actions(userId: string, calendarId: string) {
  const { data } = await listActivity(db, userId, calendarId, { limit: 50 })
  return data.map((entry) => `${entry.entityType}.${entry.action}`)
}

describe('registro de actividad', () => {
  it('registra crear, mover, editar, responder y borrar un evento', async () => {
    const { owner, calendar } = await setup()
    const created = await createEvent(db, owner.id, calendar.id, event())
    await updateEvent(db, owner.id, calendar.id, created.id, event({ description: 'x' }))
    await updateEvent(
      db,
      owner.id,
      calendar.id,
      created.id,
      event({ start: '2030-06-16T20:00', end: '2030-06-16T22:00' }),
    )
    await setAttendance(db, owner.id, calendar.id, created.id, 'going')
    await deleteEvent(db, owner.id, calendar.id, created.id)

    expect(await actions(owner.id, calendar.id)).toEqual([
      'event.deleted',
      'event.responded',
      'event.moved',
      'event.updated',
      'event.created',
    ])
    const { data } = await listActivity(db, owner.id, calendar.id)
    const moved = data.find((entry) => entry.action === 'moved')!
    expect(moved.actor).toEqual({ id: owner.id, name: owner.name })
    expect(moved.metadata).toMatchObject({
      title: 'Cena',
      from: expect.any(String),
      to: expect.any(String),
    })
    expect(moved.metadata.from).not.toBe(moved.metadata.to)
    expect(data.find((entry) => entry.action === 'responded')!.metadata.status).toBe('going')
  })

  it('registra ediciones y borrados de ocurrencias de una serie con su alcance', async () => {
    const { owner, calendar } = await setup()
    const series = await createEvent(
      db,
      owner.id,
      calendar.id,
      event({ recurrence: { freq: 'daily', interval: 1, count: 5 } }),
    )
    const occurrence = series.id
    await updateEvent(db, owner.id, calendar.id, occurrence, event({ title: 'Otra' }), 'single')
    await deleteEvent(db, owner.id, calendar.id, occurrence, 'single')
    const { data } = await listActivity(db, owner.id, calendar.id)
    expect(data[0]).toMatchObject({ action: 'deleted', metadata: { scope: 'single' } })
    expect(data[1]).toMatchObject({
      action: 'updated',
      metadata: { title: 'Otra', scope: 'single' },
    })
  })

  it('registra plantillas, asignaciones en lote (una entrada), miembros y calendario', async () => {
    const { owner, calendar } = await setup()
    const editor = await join(calendar.id, owner.id, 'editor')
    const created = await createTemplate(
      db,
      owner.id,
      calendar.id,
      buildShiftTemplateSchema().parse({
        name: 'Mañana',
        code: 'M',
        color: '#f59e0b',
        startTime: '06:00',
        endTime: '14:00',
      }),
    )
    await updateTemplate(
      db,
      owner.id,
      calendar.id,
      created.id,
      buildShiftTemplateSchema().parse({
        name: 'Mañanas',
        code: 'M',
        color: '#f59e0b',
        startTime: '06:00',
        endTime: '14:00',
      }),
    )
    await setAssignments(db, owner.id, calendar.id, {
      userId: editor.id,
      assignments: [
        { date: '2030-06-10', templateId: created.id },
        { date: '2030-06-11', templateId: created.id },
        { date: '2030-06-12', templateId: null },
      ],
    })
    await deleteTemplate(db, owner.id, calendar.id, created.id)
    await updateMember(db, owner.id, calendar.id, editor.id, { role: 'viewer' })
    await updateCalendar(db, owner.id, calendar.id, { name: 'Nuevo nombre' })
    await removeMember(db, owner.id, calendar.id, editor.id)
    const leaver = await join(calendar.id, owner.id, 'viewer')
    await removeMember(db, leaver.id, calendar.id, leaver.id)

    const { data } = await listActivity(db, owner.id, calendar.id, { limit: 50 })
    expect(data.map((entry) => `${entry.entityType}.${entry.action}`).reverse()).toEqual([
      'member.joined',
      'shift_template.created',
      'shift_template.updated',
      'shift_assignment.assigned',
      'shift_template.deleted',
      'member.role_changed',
      'calendar.updated',
      'member.removed',
      'member.joined',
      'member.left',
    ])
    const batch = data.find((entry) => entry.action === 'assigned')!
    expect(batch.metadata).toEqual({ memberName: editor.name, updated: 2, cleared: 1 })
    expect(data.find((entry) => entry.action === 'role_changed')!.metadata).toEqual({
      memberName: editor.name,
      fromRole: 'editor',
      role: 'viewer',
    })
  })

  it('no registra nada si la operación falla por permisos', async () => {
    const { owner, calendar } = await setup()
    const viewer = await join(calendar.id, owner.id, 'viewer')
    await expect(createEvent(db, viewer.id, calendar.id, event())).rejects.toMatchObject({
      statusCode: 403,
    })
    await expect(updateCalendar(db, viewer.id, calendar.id, { name: 'X' })).rejects.toMatchObject({
      statusCode: 403,
    })
    expect(await actions(owner.id, calendar.id)).toEqual(['member.joined'])
  })
})

describe('listActivity', () => {
  it('pagina con cursor en orden cronológico inverso y sin repetir entradas', async () => {
    const { owner, calendar } = await setup()
    for (let i = 0; i < 7; i++) {
      await logActivity(db, {
        calendarId: calendar.id,
        actorId: owner.id,
        entityType: 'calendar',
        action: 'updated',
        metadata: { name: `N${i}` },
      })
    }
    const first = await listActivity(db, owner.id, calendar.id, { limit: 3 })
    const second = await listActivity(db, owner.id, calendar.id, {
      limit: 3,
      before: first.nextCursor!,
    })
    const last = await listActivity(db, owner.id, calendar.id, {
      limit: 3,
      before: second.nextCursor!,
    })
    const all = [...first.data, ...second.data, ...last.data]
    expect([first.data.length, second.data.length, last.data.length]).toEqual([3, 3, 1])
    expect(new Set(all.map((e) => e.metadata.name)).size).toBe(7)
    const times = all.map((e) => e.createdAt)
    expect(times).toEqual([...times].sort().reverse())
    expect(last.nextCursor).toBeNull()
  })

  it('limita a 50, aplica un mínimo de 1 y rechaza cursores inválidos', async () => {
    const { owner, calendar } = await setup()
    for (let i = 0; i < 55; i++) {
      await logActivity(db, {
        calendarId: calendar.id,
        actorId: owner.id,
        entityType: 'calendar',
        action: 'updated',
      })
    }
    const page = await listActivity(db, owner.id, calendar.id, { limit: 500 })
    expect(page.data).toHaveLength(50)
    expect(page.nextCursor).not.toBeNull()
    expect(
      (await listActivity(db, owner.id, calendar.id, { limit: 0 })).data.length,
    ).toBeGreaterThanOrEqual(1)
    await expect(
      listActivity(db, owner.id, calendar.id, { before: 'basura' }),
    ).rejects.toMatchObject({
      statusCode: 422,
      data: { code: 'invalid_cursor' },
    })
  })

  it('permite leer a un lector, da 404 a un no miembro y aísla calendarios', async () => {
    const { owner, calendar } = await setup()
    const other = await createCalendar(db, owner.id, { name: 'Otro' })
    const viewer = await join(calendar.id, owner.id, 'viewer')
    await updateCalendar(db, owner.id, other.id, { name: 'Otro 2' })
    expect(await actions(viewer.id, calendar.id)).toEqual(['member.joined'])
    const stranger = await createUser(db, 'Stranger')
    await expect(listActivity(db, stranger.id, calendar.id)).rejects.toMatchObject({
      statusCode: 404,
    })
    await expect(listActivity(db, owner.id, 'no-uuid')).rejects.toMatchObject({ statusCode: 404 })
  })

  it('oculta título y autor de los eventos privados ante otros miembros, pero no al creador', async () => {
    const { owner, calendar } = await setup()
    const editor = await join(calendar.id, owner.id, 'editor')
    const secret = await createEvent(
      db,
      editor.id,
      calendar.id,
      event({ title: 'Sorpresa', private: true }),
    )
    await updateEvent(
      db,
      editor.id,
      calendar.id,
      secret.id,
      event({
        title: 'Sorpresa',
        private: true,
        start: '2030-06-20T20:00',
        end: '2030-06-20T21:00',
      }),
    )
    await deleteEvent(db, editor.id, calendar.id, secret.id)

    const others = (await listActivity(db, owner.id, calendar.id, { limit: 50 })).data.filter(
      (entry) => entry.entityType === 'event',
    )
    expect(others).toHaveLength(3)
    for (const entry of others) {
      expect(entry.actor).toBeNull()
      expect(entry.metadata.masked).toBe(true)
      expect(entry.metadata.title).toBeUndefined()
    }
    expect(JSON.stringify(others)).not.toContain('Sorpresa')

    const mine = (await listActivity(db, editor.id, calendar.id, { limit: 50 })).data.filter(
      (entry) => entry.entityType === 'event',
    )
    expect(
      mine.every((entry) => entry.metadata.title === 'Sorpresa' && entry.actor?.id === editor.id),
    ).toBe(true)
  })

  it('no filtra emails, tokens ni claves ajenas a la lista blanca', async () => {
    const { owner, calendar } = await setup()
    await logActivity(db, {
      calendarId: calendar.id,
      actorId: owner.id,
      entityType: 'member',
      action: 'joined',
      metadata: { email: 'secreto@example.com', token: 'abc' } as never,
    })
    const rows = await db
      .select()
      .from(activityLog)
      .where(and(eq(activityLog.calendarId, calendar.id), eq(activityLog.action, 'joined')))
    expect(JSON.stringify(rows)).not.toContain('secreto@example.com')
    expect(JSON.stringify(await listActivity(db, owner.id, calendar.id))).not.toMatch(
      /@example\.com|token/,
    )
  })
})
