import { randomBytes } from 'node:crypto'
import { and, eq } from 'drizzle-orm'
import type { Db } from '../db'
import { calendarMembers, calendars, invitations } from '../db/schema'
import { INVITATION_DEFAULT_DAYS } from '../../shared/constants'
import type { InvitationDTO, InvitationPreviewDTO, InviteRole } from '../../shared/types/api'
import { logActivity } from './activity'
import { assertUuid, pickMemberColor, requireMembership } from './calendars'
import { httpError } from './errors'

const DAY_MS = 86_400_000

const toDTO = (row: typeof invitations.$inferSelect): InvitationDTO => ({
  id: row.id,
  token: row.token,
  role: row.role,
  email: row.email,
  expiresAt: row.expiresAt.toISOString(),
})

export async function createInvitation(
  db: Db,
  actorId: string,
  calendarId: string,
  input: { role: InviteRole; email?: string },
  now = new Date(),
): Promise<InvitationDTO> {
  await requireMembership(db, actorId, calendarId, 'owner')
  const [row] = await db
    .insert(invitations)
    .values({
      calendarId,
      token: randomBytes(24).toString('base64url'),
      role: input.role,
      email: input.email?.toLowerCase() ?? null,
      createdBy: actorId,
      expiresAt: new Date(now.getTime() + INVITATION_DEFAULT_DAYS * DAY_MS),
    })
    .returning()
  return toDTO(row!)
}

export async function listInvitations(
  db: Db,
  actorId: string,
  calendarId: string,
  now = new Date(),
): Promise<InvitationDTO[]> {
  await requireMembership(db, actorId, calendarId, 'owner')
  const rows = await db.query.invitations.findMany({
    where: eq(invitations.calendarId, calendarId),
    orderBy: invitations.createdAt,
  })
  return rows.filter((row) => row.expiresAt > now).map(toDTO)
}

export async function revokeInvitation(
  db: Db,
  actorId: string,
  calendarId: string,
  invitationId: string,
): Promise<void> {
  await requireMembership(db, actorId, calendarId, 'owner')
  assertUuid(invitationId, 'invitation_not_found')
  const deleted = await db
    .delete(invitations)
    .where(and(eq(invitations.id, invitationId), eq(invitations.calendarId, calendarId)))
    .returning({ id: invitations.id })
  if (deleted.length === 0) throw httpError(404, 'invitation_not_found', 'Invitation not found')
}

async function findValidInvitation(db: Db, token: string, now: Date) {
  const invitation = await db.query.invitations.findFirst({ where: eq(invitations.token, token) })
  if (!invitation || invitation.expiresAt <= now) {
    throw httpError(404, 'invitation_not_found', 'Invitation not found')
  }
  return invitation
}

export async function previewInvitation(
  db: Db,
  token: string,
  now = new Date(),
): Promise<InvitationPreviewDTO> {
  const invitation = await findValidInvitation(db, token, now)
  const calendar = await db.query.calendars.findFirst({
    where: eq(calendars.id, invitation.calendarId),
  })
  return {
    calendarName: calendar!.name,
    role: invitation.role,
    expiresAt: invitation.expiresAt.toISOString(),
  }
}

export async function acceptInvitation(
  db: Db,
  user: { id: string; email: string },
  token: string,
  now = new Date(),
): Promise<{ calendarId: string }> {
  const invitation = await findValidInvitation(db, token, now)
  if (invitation.email && invitation.email !== user.email.toLowerCase()) {
    throw httpError(403, 'invitation_email_mismatch', 'Invitation is for another email')
  }

  const existing = await db.query.calendarMembers.findFirst({
    where: and(
      eq(calendarMembers.calendarId, invitation.calendarId),
      eq(calendarMembers.userId, user.id),
    ),
  })
  if (existing) return { calendarId: invitation.calendarId }

  await db.insert(calendarMembers).values({
    calendarId: invitation.calendarId,
    userId: user.id,
    role: invitation.role,
    color: await pickMemberColor(db, invitation.calendarId),
  })
  await logActivity(db, {
    calendarId: invitation.calendarId,
    actorId: user.id,
    entityType: 'member',
    entityId: user.id,
    action: 'joined',
    metadata: { role: invitation.role },
  })
  // Las invitaciones dirigidas a un email son de un solo uso; los enlaces abiertos se reutilizan.
  if (invitation.email) await db.delete(invitations).where(eq(invitations.id, invitation.id))
  return { calendarId: invitation.calendarId }
}
