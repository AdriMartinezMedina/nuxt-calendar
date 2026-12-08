import {
  date,
  index,
  pgEnum,
  pgTable,
  primaryKey,
  text,
  timestamp,
  unique,
  uuid,
  boolean,
  jsonb,
  type AnyPgColumn,
} from 'drizzle-orm/pg-core'
import {
  ATTENDANCE_STATUSES,
  CALENDAR_ROLES,
  EVENT_CATEGORIES,
  INVITE_ROLES,
  USER_ROLES,
} from '../../shared/constants'
import type {
  ActivityAction,
  ActivityEntityType,
  ActivityMetadata,
  AvailabilityStatus,
  PollStatus,
  PollVote,
  RecurrenceRule,
  UserPreferences,
} from '../../shared/types/api'

export const calendarRole = pgEnum('calendar_role', CALENDAR_ROLES)
export const inviteRole = pgEnum('invite_role', INVITE_ROLES)
export const eventCategory = pgEnum('event_category', EVENT_CATEGORIES)
export const attendanceStatus = pgEnum('attendance_status', ATTENDANCE_STATUSES)
export const userRole = pgEnum('user_role', USER_ROLES)

export const users = pgTable('users', {
  id: uuid('id').primaryKey().defaultRandom(),
  email: text('email').notNull().unique(),
  name: text('name').notNull(),
  passwordHash: text('password_hash'),
  googleId: text('google_id').unique(),
  appleId: text('apple_id').unique(),
  timezone: text('timezone').notNull().default('Europe/Madrid'),
  /** Rol global; `NUXT_ADMIN_EMAILS` también da acceso de administración sin tocar esta columna. */
  role: userRole('role').notNull().default('user'),
  /** Preferencias de interfaz (tema, colores, vista); se completan con los valores por defecto. */
  preferences: jsonb('preferences').$type<Partial<UserPreferences>>().notNull().default({}),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
})

export const calendars = pgTable('calendars', {
  id: uuid('id').primaryKey().defaultRandom(),
  name: text('name').notNull(),
  description: text('description'),
  createdBy: uuid('created_by')
    .notNull()
    .references(() => users.id),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
})

export const calendarMembers = pgTable(
  'calendar_members',
  {
    calendarId: uuid('calendar_id')
      .notNull()
      .references(() => calendars.id, { onDelete: 'cascade' }),
    userId: uuid('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    role: calendarRole('role').notNull(),
    color: text('color').notNull(),
    joinedAt: timestamp('joined_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [primaryKey({ columns: [table.calendarId, table.userId] }), index().on(table.userId)],
)

export const invitations = pgTable('invitations', {
  id: uuid('id').primaryKey().defaultRandom(),
  calendarId: uuid('calendar_id')
    .notNull()
    .references(() => calendars.id, { onDelete: 'cascade' }),
  token: text('token').notNull().unique(),
  role: inviteRole('role').notNull(),
  email: text('email'),
  createdBy: uuid('created_by')
    .notNull()
    .references(() => users.id),
  expiresAt: timestamp('expires_at', { withTimezone: true }).notNull(),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
})

export const events = pgTable(
  'events',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    calendarId: uuid('calendar_id')
      .notNull()
      .references(() => calendars.id, { onDelete: 'cascade' }),
    createdBy: uuid('created_by')
      .notNull()
      .references(() => users.id),
    title: text('title').notNull(),
    description: text('description'),
    location: text('location'),
    allDay: boolean('all_day').notNull().default(false),
    startsAt: timestamp('starts_at', { withTimezone: true }).notNull(),
    endsAt: timestamp('ends_at', { withTimezone: true }).notNull(),
    timezone: text('timezone').notNull(),
    color: text('color'),
    category: eventCategory('category').notNull().default('other'),
    /** Solo en la serie base. */
    recurrence: jsonb('recurrence').$type<RecurrenceRule>(),
    /** Excepciones: ocurrencia de `seriesId` que empezaba en `originalStart`, modificada o cancelada. */
    seriesId: uuid('series_id').references((): AnyPgColumn => events.id, { onDelete: 'cascade' }),
    originalStart: timestamp('original_start', { withTimezone: true }),
    cancelled: boolean('cancelled').notNull().default(false),
    /** Solo el creador ve el detalle; el resto recibe un evento redactado ("Ocupado/a"). */
    private: boolean('private').notNull().default(false),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [index().on(table.calendarId, table.startsAt)],
)

export const eventAttendees = pgTable(
  'event_attendees',
  {
    eventId: uuid('event_id')
      .notNull()
      .references(() => events.id, { onDelete: 'cascade' }),
    userId: uuid('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    status: attendanceStatus('status').notNull(),
    respondedAt: timestamp('responded_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [primaryKey({ columns: [table.eventId, table.userId] })],
)

export const activityLog = pgTable(
  'activity_log',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    calendarId: uuid('calendar_id')
      .notNull()
      .references(() => calendars.id, { onDelete: 'cascade' }),
    actorId: uuid('actor_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    entityType: text('entity_type').$type<ActivityEntityType>().notNull(),
    entityId: uuid('entity_id'),
    action: text('action').$type<ActivityAction>().notNull(),
    metadata: jsonb('metadata').$type<ActivityMetadata>().notNull().default({}),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [index().on(table.calendarId, table.createdAt)],
)

export const shiftTemplates = pgTable(
  'shift_templates',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    calendarId: uuid('calendar_id')
      .notNull()
      .references(() => calendars.id, { onDelete: 'cascade' }),
    name: text('name').notNull(),
    code: text('code').notNull(),
    color: text('color').notNull(),
    startTime: text('start_time'),
    endTime: text('end_time'),
    blocksTime: boolean('blocks_time').notNull().default(true),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [unique().on(table.calendarId, table.code)],
)

export const shiftAssignments = pgTable(
  'shift_assignments',
  {
    calendarId: uuid('calendar_id')
      .notNull()
      .references(() => calendars.id, { onDelete: 'cascade' }),
    userId: uuid('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    date: date('date', { mode: 'string' }).notNull(),
    templateId: uuid('template_id')
      .notNull()
      .references(() => shiftTemplates.id, { onDelete: 'cascade' }),
  },
  (table) => [primaryKey({ columns: [table.calendarId, table.userId, table.date] })],
)

export const availabilityBlocks = pgTable(
  'availability_blocks',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    calendarId: uuid('calendar_id')
      .notNull()
      .references(() => calendars.id, { onDelete: 'cascade' }),
    userId: uuid('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    status: text('status').$type<AvailabilityStatus>().notNull(),
    startsAt: timestamp('starts_at', { withTimezone: true }).notNull(),
    endsAt: timestamp('ends_at', { withTimezone: true }).notNull(),
    /** Solo la ve su autor. */
    note: text('note'),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [index().on(table.calendarId, table.userId, table.startsAt)],
)

export const polls = pgTable(
  'polls',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    calendarId: uuid('calendar_id')
      .notNull()
      .references(() => calendars.id, { onDelete: 'cascade' }),
    createdBy: uuid('created_by')
      .notNull()
      .references(() => users.id),
    title: text('title').notNull(),
    description: text('description'),
    location: text('location'),
    status: text('status').$type<PollStatus>().notNull().default('open'),
    confirmedOptionId: uuid('confirmed_option_id'),
    eventId: uuid('event_id').references(() => events.id, { onDelete: 'set null' }),
    closesAt: timestamp('closes_at', { withTimezone: true }),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [index().on(table.calendarId, table.createdAt)],
)

export const pollOptions = pgTable(
  'poll_options',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    pollId: uuid('poll_id')
      .notNull()
      .references(() => polls.id, { onDelete: 'cascade' }),
    startsAt: timestamp('starts_at', { withTimezone: true }).notNull(),
    endsAt: timestamp('ends_at', { withTimezone: true }).notNull(),
    timezone: text('timezone').notNull(),
  },
  (table) => [index().on(table.pollId)],
)

export const pollVotes = pgTable(
  'poll_votes',
  {
    optionId: uuid('option_id')
      .notNull()
      .references(() => pollOptions.id, { onDelete: 'cascade' }),
    userId: uuid('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    vote: text('vote').$type<PollVote>().notNull(),
    votedAt: timestamp('voted_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [primaryKey({ columns: [table.optionId, table.userId] })],
)
