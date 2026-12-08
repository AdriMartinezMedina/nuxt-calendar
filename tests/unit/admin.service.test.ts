import { eq } from 'drizzle-orm'
import { beforeAll, describe, expect, it } from 'vitest'
import type { Db } from '../../server/db'
import { users } from '../../server/db/schema'
import {
  getAdminCalendar,
  getAdminStats,
  listAdminCalendars,
  listAdminEvents,
  listAdminUsers,
  requireAdminUser,
  setUserRole,
} from '../../server/services/admin'
import { createCalendar } from '../../server/services/calendars'
import { createEvent } from '../../server/services/events'
import { acceptInvitation, createInvitation } from '../../server/services/invitations'
import { adminEventsQuerySchema } from '../../shared/schemas/admin'
import { buildEventSchema } from '../../shared/schemas/event'
import { createTestDb, createUser } from './helpers/db'

let db: Db
beforeAll(async () => {
  db = await createTestDb()
})

const NOW = new Date('2030-06-01T12:00:00Z')

const eventInput = (input: Record<string, unknown>) =>
  buildEventSchema().parse({ timezone: 'Europe/Madrid', allDay: false, ...input })

const allEvents = (input: Record<string, unknown> = {}) =>
  adminEventsQuerySchema.parse({ when: 'all', ...input })

async function makeAdmin(target: Db, userId: string) {
  await target.update(users).set({ role: 'admin' }).where(eq(users.id, userId))
}

/** Calendario con propietario, una editora y tres eventos (uno privado de la editora). */
async function setup(target: Db = db) {
  const owner = await createUser(target, 'Owner')
  const calendar = await createCalendar(target, owner.id, { name: `Casa ${owner.id.slice(0, 4)}` })
  const editor = await createUser(target, 'Editor')
  const invitation = await createInvitation(target, owner.id, calendar.id, { role: 'editor' })
  await acceptInvitation(target, editor, invitation.token)
  const future = await createEvent(
    target,
    owner.id,
    calendar.id,
    eventInput({ title: 'Cena futura', start: '2030-06-10T21:00', end: '2030-06-10T23:00' }),
  )
  const past = await createEvent(
    target,
    owner.id,
    calendar.id,
    eventInput({ title: 'Comida pasada', start: '2030-05-01T14:00', end: '2030-05-01T16:00' }),
  )
  const secret = await createEvent(
    target,
    editor.id,
    calendar.id,
    eventInput({
      title: 'Médico secreto',
      start: '2030-06-05T10:00',
      end: '2030-06-05T11:00',
      private: true,
      category: 'health',
    }),
  )
  return { owner, editor, calendar, future, past, secret }
}

describe('requireAdminUser', () => {
  it('acepta a un usuario con rol admin en la base de datos', async () => {
    const user = await createUser(db, 'Root')
    await makeAdmin(db, user.id)
    await expect(requireAdminUser(db, user.id, [])).resolves.toMatchObject({ id: user.id })
  })

  it('acepta a un usuario de NUXT_ADMIN_EMAILS aunque su rol sea user', async () => {
    const user = await createUser(db, 'Config')
    await expect(requireAdminUser(db, user.id, [user.email])).resolves.toMatchObject({
      role: 'user',
    })
  })

  it('responde 404 a un usuario normal y a un id que no existe', async () => {
    const user = await createUser(db, 'Normal')
    await expect(requireAdminUser(db, user.id, [])).rejects.toMatchObject({
      statusCode: 404,
      data: { code: 'not_found' },
    })
    await expect(
      requireAdminUser(db, '00000000-0000-4000-8000-000000000000', []),
    ).rejects.toMatchObject({ statusCode: 404 })
  })

  it('los usuarios nuevos empiezan con rol user', async () => {
    const user = await createUser(db, 'Nuevo')
    const row = await db.query.users.findFirst({ where: eq(users.id, user.id) })
    expect(row!.role).toBe('user')
  })
})

describe('getAdminStats', () => {
  it('cuenta usuarios, calendarios, membresías, eventos y planes de toda la instancia', async () => {
    const fresh = await createTestDb()
    const { owner } = await setup(fresh)
    await makeAdmin(fresh, owner.id)
    const stats = await getAdminStats(fresh, NOW)
    expect(stats).toEqual({
      users: 2,
      admins: 1,
      // Los usuarios se crean «ahora», no en 2030: fuera de la semana anterior a NOW.
      newUsers: 0,
      calendars: 1,
      memberships: 2,
      events: 3,
      // Del 1 al 8 de junio solo cae el privado del día 5; la cena del 10 queda fuera.
      upcomingEvents: 1,
      openPolls: 0,
    })
    expect((await getAdminStats(fresh)).newUsers).toBe(2)
  })
})

describe('listAdminUsers', () => {
  it('lista a todos con su rol, accesos y recuentos, sin datos sensibles', async () => {
    const { owner, editor } = await setup()
    const list = await listAdminUsers(db, [editor.email])
    const ownerRow = list.find((u) => u.id === owner.id)!
    expect(ownerRow).toMatchObject({
      email: owner.email,
      role: 'user',
      isAdmin: false,
      adminByConfig: false,
      providers: { password: true, google: false, apple: false },
      calendarCount: 1,
      eventCount: 2,
    })
    expect(list.find((u) => u.id === editor.id)).toMatchObject({
      isAdmin: true,
      adminByConfig: true,
      eventCount: 1,
    })
    expect(JSON.stringify(list)).not.toMatch(/passwordHash|scrypt/)
  })
})

describe('setUserRole', () => {
  it('da y quita el rol de administrador a otro usuario', async () => {
    const admin = await createUser(db, 'Admin')
    const target = await createUser(db, 'Target')
    const promoted = await setUserRole(db, admin.id, target.id, 'admin', [])
    expect(promoted).toMatchObject({ id: target.id, role: 'admin', isAdmin: true })
    const demoted = await setUserRole(db, admin.id, target.id, 'user', [])
    expect(demoted).toMatchObject({ role: 'user', isAdmin: false })
  })

  it('impide quitarse el rol a uno mismo', async () => {
    const admin = await createUser(db, 'Self')
    await makeAdmin(db, admin.id)
    await expect(setUserRole(db, admin.id, admin.id, 'user', [])).rejects.toMatchObject({
      statusCode: 409,
      data: { code: 'admin_self_demotion' },
    })
  })

  it('no quita el rol a un administrador fijado por configuración', async () => {
    const admin = await createUser(db, 'Actor')
    const target = await createUser(db, 'Fixed')
    await expect(
      setUserRole(db, admin.id, target.id, 'user', [target.email]),
    ).rejects.toMatchObject({ statusCode: 409, data: { code: 'admin_by_config' } })
  })

  it('responde 404 si el usuario no existe o el id no es válido', async () => {
    const admin = await createUser(db, 'Actor')
    await expect(setUserRole(db, admin.id, 'nope', 'admin', [])).rejects.toMatchObject({
      statusCode: 404,
      data: { code: 'user_not_found' },
    })
    await expect(
      setUserRole(db, admin.id, '00000000-0000-4000-8000-000000000000', 'admin', []),
    ).rejects.toMatchObject({ statusCode: 404 })
  })
})

describe('listAdminCalendars / getAdminCalendar', () => {
  it('lista los calendarios con creador, miembros (propietario primero) y recuento de eventos', async () => {
    const { owner, editor, calendar } = await setup()
    const row = (await listAdminCalendars(db)).find((c) => c.id === calendar.id)!
    expect(row.createdBy).toEqual({ id: owner.id, name: owner.name })
    expect(row.eventCount).toBe(3)
    expect(row.members.map((m) => [m.userId, m.role])).toEqual([
      [owner.id, 'owner'],
      [editor.id, 'editor'],
    ])
    expect(row.members[0]!.color).toMatch(/^#[0-9a-f]{6}$/)
  })

  it('el detalle trae invitaciones pendientes y los próximos eventos, con los privados redactados', async () => {
    const { owner, calendar, secret } = await setup()
    await createInvitation(db, owner.id, calendar.id, { role: 'viewer' })
    const admin = await createUser(db, 'Admin')
    // Los enlaces (el de la editora y el nuevo) caducan en 7 días: activos hoy, no en junio de 2030.
    expect((await getAdminCalendar(db, admin.id, calendar.id)).pendingInvitations).toBe(2)
    const detail = await getAdminCalendar(db, admin.id, calendar.id, NOW)
    expect(detail.pendingInvitations).toBe(0)
    expect(detail.openPolls).toBe(0)
    // Solo los próximos, en orden.
    expect(detail.events.map((e) => e.startsAt)).toEqual([
      '2030-06-05T08:00:00.000Z',
      '2030-06-10T19:00:00.000Z',
    ])
    const masked = detail.events.find((e) => e.id === secret.id)!
    expect(masked).toMatchObject({
      title: '',
      masked: true,
      private: true,
      category: 'other',
      createdBy: { id: '', name: '' },
    })
    expect(JSON.stringify(detail)).not.toContain('Médico secreto')
  })

  it('el detalle muestra los últimos eventos si no hay próximos', async () => {
    const { calendar } = await setup()
    const admin = await createUser(db, 'Admin')
    const later = new Date('2031-01-01T00:00:00Z')
    const detail = await getAdminCalendar(db, admin.id, calendar.id, later)
    expect(detail.events.map((e) => e.title)).toEqual(['Cena futura', '', 'Comida pasada'])
  })

  it('responde 404 si el calendario no existe', async () => {
    const admin = await createUser(db, 'Admin')
    await expect(getAdminCalendar(db, admin.id, 'x')).rejects.toMatchObject({ statusCode: 404 })
    await expect(
      getAdminCalendar(db, admin.id, '00000000-0000-4000-8000-000000000000'),
    ).rejects.toMatchObject({ statusCode: 404, data: { code: 'calendar_not_found' } })
  })
})

describe('listAdminEvents', () => {
  it('filtra por calendario y por próximos / pasados', async () => {
    const { calendar, future, past, secret } = await setup()
    const admin = await createUser(db, 'Admin')
    const ids = async (when: 'upcoming' | 'past' | 'all') =>
      (
        await listAdminEvents(db, admin.id, allEvents({ when, calendarId: calendar.id }), NOW)
      ).data.map((e) => e.id)
    expect(await ids('upcoming')).toEqual([secret.id, future.id])
    expect(await ids('past')).toEqual([past.id])
    expect(await ids('all')).toEqual([future.id, secret.id, past.id])
  })

  it('las series siguen vigentes mientras no pase su fecha final', async () => {
    const { owner, calendar } = await setup()
    const admin = await createUser(db, 'Admin')
    await createEvent(
      db,
      owner.id,
      calendar.id,
      eventInput({
        title: 'Pádel',
        start: '2030-01-02T19:00',
        end: '2030-01-02T20:00',
        recurrence: { freq: 'weekly', interval: 1 },
      }),
    )
    const page = await listAdminEvents(
      db,
      admin.id,
      allEvents({ when: 'upcoming', calendarId: calendar.id }),
      NOW,
    )
    expect(page.data.find((e) => e.title === 'Pádel')).toMatchObject({ recurrence: 'weekly' })
  })

  it('busca por título o calendario sin revelar el título de los privados ajenos', async () => {
    const { calendar, editor } = await setup()
    const admin = await createUser(db, 'Admin')
    const search = (q: string, viewer = admin.id) =>
      listAdminEvents(db, viewer, allEvents({ q, calendarId: calendar.id }), NOW)
    expect((await search('cena')).data.map((e) => e.title)).toEqual(['Cena futura'])
    expect((await search('secreto')).total).toBe(0)
    // Su autora sí lo encuentra (y lo ve sin redactar).
    expect((await search('secreto', editor.id)).data[0]).toMatchObject({
      title: 'Médico secreto',
      masked: false,
    })
    // Por nombre de calendario salen todos, el privado redactado.
    expect((await search(calendar.name)).total).toBe(3)
    // Los comodines de LIKE se buscan como texto.
    expect((await search('%')).total).toBe(0)
  })

  it('pagina con limit y offset y devuelve el total', async () => {
    const { calendar } = await setup()
    const admin = await createUser(db, 'Admin')
    const first = await listAdminEvents(
      db,
      admin.id,
      allEvents({ calendarId: calendar.id, limit: 2 }),
      NOW,
    )
    const second = await listAdminEvents(
      db,
      admin.id,
      allEvents({ calendarId: calendar.id, limit: 2, offset: 2 }),
      NOW,
    )
    expect(first.total).toBe(3)
    expect(first.data).toHaveLength(2)
    expect(second.data).toHaveLength(1)
    expect(new Set([...first.data, ...second.data].map((e) => e.id)).size).toBe(3)
  })
})

describe('adminEventsQuerySchema', () => {
  it('aplica valores por defecto y rechaza límites fuera de rango', () => {
    expect(adminEventsQuerySchema.parse({})).toEqual({ when: 'upcoming', limit: 50, offset: 0 })
    expect(adminEventsQuerySchema.parse({ limit: '10', offset: '20' })).toMatchObject({
      limit: 10,
      offset: 20,
    })
    expect(adminEventsQuerySchema.safeParse({ limit: '500' }).success).toBe(false)
    expect(adminEventsQuerySchema.safeParse({ calendarId: 'x' }).success).toBe(false)
    expect(adminEventsQuerySchema.safeParse({ when: 'soon' }).success).toBe(false)
  })
})
