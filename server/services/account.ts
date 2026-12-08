import { and, asc, eq, inArray, ne, sql } from 'drizzle-orm'
import type { Db } from '../db'
import {
  calendarMembers,
  calendars,
  eventAttendees,
  events,
  invitations,
  polls,
  shiftAssignments,
  users,
} from '../db/schema'
import { ROLE_RANK } from '../../shared/constants'
import type { PasswordInput, ProfileInput } from '../../shared/schemas/account'
import type { AccountDTO, SessionUserDTO } from '../../shared/types/api'
import { resolvePreferences } from '../../shared/utils/preferences'
import { hashPassword, verifyPassword } from '../utils/password'
import { toSessionUser } from './auth'
import { httpError } from './errors'

async function findUser(db: Db, userId: string) {
  const user = await db.query.users.findFirst({ where: eq(users.id, userId) })
  if (!user) throw httpError(401, 'unauthorized', 'Unauthorized')
  return user
}

const toAccount = (user: typeof users.$inferSelect): AccountDTO => ({
  id: user.id,
  name: user.name,
  email: user.email,
  timezone: user.timezone,
  preferences: resolvePreferences(user.preferences),
  hasPassword: Boolean(user.passwordHash),
  providers: { google: Boolean(user.googleId), apple: Boolean(user.appleId) },
  createdAt: user.createdAt.toISOString(),
})

export async function getAccount(db: Db, userId: string): Promise<AccountDTO> {
  return toAccount(await findUser(db, userId))
}

/** Actualiza nombre, zona y preferencias. Las preferencias se fusionan con las guardadas. */
export async function updateProfile(
  db: Db,
  userId: string,
  input: ProfileInput,
): Promise<{ account: AccountDTO; session: SessionUserDTO }> {
  const current = await findUser(db, userId)
  const changes: Partial<Record<keyof typeof users.$inferInsert, unknown>> = {}
  if (input.name !== undefined) changes.name = input.name
  if (input.timezone !== undefined) changes.timezone = input.timezone
  if (input.preferences !== undefined) {
    const patch: Record<string, unknown> = { ...input.preferences }
    if (input.preferences.categoryColors) {
      patch.categoryColors = Object.fromEntries(
        Object.entries(input.preferences.categoryColors).map(([key, color]) => [
          key,
          color.toLowerCase(),
        ]),
      )
    }
    // Fusión atómica en la base de datos: dos cambios seguidos (p. ej. acento y tono) no se
    // pisan aunque lleguen a la vez. Cada clave se sustituye entera.
    changes.preferences = sql`${users.preferences} || ${JSON.stringify(patch)}::jsonb`
  }
  if (Object.keys(changes).length === 0) {
    return { account: toAccount(current), session: toSessionUser(current) }
  }
  const [updated] = await db
    .update(users)
    .set(changes as Partial<typeof users.$inferInsert>)
    .where(eq(users.id, userId))
    .returning()
  return { account: toAccount(updated!), session: toSessionUser(updated!) }
}

/**
 * Cambia la contraseña (pidiendo la actual) o crea una en cuentas que solo usaban Google/Apple,
 * que así pueden entrar también con email.
 */
export async function changePassword(db: Db, userId: string, input: PasswordInput) {
  const user = await findUser(db, userId)
  if (user.passwordHash) {
    const valid = await verifyPassword(input.currentPassword ?? '', user.passwordHash)
    if (!valid) throw httpError(403, 'invalid_password', 'Current password is wrong')
  }
  await db
    .update(users)
    .set({ passwordHash: await hashPassword(input.newPassword) })
    .where(eq(users.id, userId))
}

export interface DeletionPlan {
  /** Calendarios que se borran porque no queda nadie más en ellos. */
  deleted: { id: string; name: string }[]
  /** Calendarios en los que el usuario era el único propietario: pasan a otro miembro. */
  transferred: { id: string; name: string; to: { id: string; name: string } }[]
}

/**
 * Qué pasará con los calendarios del usuario si borra su cuenta. En los que es el único
 * propietario, la propiedad pasa al miembro de mayor rol y más antigüedad; si no hay más
 * miembros, el calendario se borra.
 */
export async function planAccountDeletion(db: Db, userId: string): Promise<DeletionPlan> {
  const owned = await db
    .select({ id: calendars.id, name: calendars.name })
    .from(calendarMembers)
    .innerJoin(calendars, eq(calendars.id, calendarMembers.calendarId))
    .where(and(eq(calendarMembers.userId, userId), eq(calendarMembers.role, 'owner')))
    .orderBy(calendars.name)
  const plan: DeletionPlan = { deleted: [], transferred: [] }
  if (owned.length === 0) return plan

  const others = await db
    .select({
      calendarId: calendarMembers.calendarId,
      userId: calendarMembers.userId,
      name: users.name,
      role: calendarMembers.role,
      joinedAt: calendarMembers.joinedAt,
    })
    .from(calendarMembers)
    .innerJoin(users, eq(users.id, calendarMembers.userId))
    .where(
      and(
        inArray(
          calendarMembers.calendarId,
          owned.map((c) => c.id),
        ),
        ne(calendarMembers.userId, userId),
      ),
    )
    .orderBy(asc(calendarMembers.joinedAt))

  for (const calendar of owned) {
    const candidates = others
      .filter((m) => m.calendarId === calendar.id)
      .sort((a, b) => ROLE_RANK[b.role] - ROLE_RANK[a.role])
    const next = candidates[0]
    if (!next) plan.deleted.push(calendar)
    // Si ya hay otro propietario, el calendario sigue igual: no hace falta traspasar nada.
    else if (next.role !== 'owner') {
      plan.transferred.push({ ...calendar, to: { id: next.userId, name: next.name } })
    }
  }
  return plan
}

/**
 * Borra la cuenta y todo lo que es solo del usuario: sus eventos (también en calendarios
 * compartidos), sus votaciones, invitaciones, turnos, disponibilidad y registros. Las tablas que
 * cuelgan del usuario se borran en cascada; aquí se resuelven las que no (autoría).
 */
export async function deleteAccount(db: Db, userId: string, confirm: string): Promise<void> {
  const user = await findUser(db, userId)
  if (confirm.trim().toLowerCase() !== user.email) {
    throw httpError(422, 'confirmation_mismatch', 'Confirmation does not match')
  }
  const plan = await planAccountDeletion(db, userId)
  await db.transaction(async (tx) => {
    for (const calendar of plan.transferred) {
      await tx
        .update(calendarMembers)
        .set({ role: 'owner' })
        .where(
          and(
            eq(calendarMembers.calendarId, calendar.id),
            eq(calendarMembers.userId, calendar.to.id),
          ),
        )
    }
    if (plan.deleted.length > 0) {
      await tx.delete(calendars).where(
        inArray(
          calendars.id,
          plan.deleted.map((c) => c.id),
        ),
      )
    }
    // La autoría de los calendarios que siguen vivos pasa a uno de sus propietarios.
    await tx.execute(sql`
      update ${calendars} c set created_by = (
        select m.user_id from ${calendarMembers} m
        where m.calendar_id = c.id and m.role = 'owner' and m.user_id <> ${userId}
        order by m.joined_at limit 1
      )
      where c.created_by = ${userId}
    `)
    await tx.delete(polls).where(eq(polls.createdBy, userId))
    await tx.delete(invitations).where(eq(invitations.createdBy, userId))
    await tx.delete(events).where(eq(events.createdBy, userId))
    await tx.delete(users).where(eq(users.id, userId))
  })
}

/** Copia de los datos del usuario (derecho de acceso y portabilidad). */
export async function exportAccount(db: Db, userId: string) {
  const user = await findUser(db, userId)
  const memberships = await db
    .select({
      calendarId: calendars.id,
      name: calendars.name,
      role: calendarMembers.role,
      color: calendarMembers.color,
      joinedAt: calendarMembers.joinedAt,
    })
    .from(calendarMembers)
    .innerJoin(calendars, eq(calendars.id, calendarMembers.calendarId))
    .where(eq(calendarMembers.userId, userId))
  const ownEvents = await db
    .select({
      id: events.id,
      calendarId: events.calendarId,
      title: events.title,
      description: events.description,
      location: events.location,
      allDay: events.allDay,
      startsAt: events.startsAt,
      endsAt: events.endsAt,
      timezone: events.timezone,
      category: events.category,
      color: events.color,
      recurrence: events.recurrence,
      seriesId: events.seriesId,
      originalStart: events.originalStart,
      cancelled: events.cancelled,
      private: events.private,
      createdAt: events.createdAt,
    })
    .from(events)
    .where(eq(events.createdBy, userId))
  const attendance = await db
    .select({ eventId: eventAttendees.eventId, status: eventAttendees.status })
    .from(eventAttendees)
    .where(eq(eventAttendees.userId, userId))
  const shifts = await db
    .select({
      calendarId: shiftAssignments.calendarId,
      date: shiftAssignments.date,
      templateId: shiftAssignments.templateId,
    })
    .from(shiftAssignments)
    .where(eq(shiftAssignments.userId, userId))
  return {
    exportedAt: new Date().toISOString(),
    account: toAccount(user),
    calendars: memberships,
    events: ownEvents,
    attendance,
    shifts,
  }
}
