import type {
  ACCENT_COLORS,
  ACTIVITY_ACTIONS,
  ACTIVITY_ENTITY_TYPES,
  ATTENDANCE_STATUSES,
  AVAILABILITY_STATUSES,
  EVENT_CATEGORIES,
  EVENT_COLOR_MODES,
  POLL_STATUSES,
  POLL_VOTES,
  RECURRENCE_FREQUENCIES,
  RECURRENCE_SCOPES,
  SURFACE_TONES,
  USER_ROLES,
  WEEK_STARTS,
} from '../constants'

export type CalendarRole = 'owner' | 'editor' | 'viewer'
export type InviteRole = 'editor' | 'viewer'
export type UserRole = (typeof USER_ROLES)[number]

export type AccentColor = (typeof ACCENT_COLORS)[number]
export type SurfaceTone = (typeof SURFACE_TONES)[number]
export type EventColorMode = (typeof EVENT_COLOR_MODES)[number]
export type WeekStart = (typeof WEEK_STARTS)[number]

export interface UserPreferences {
  accent: AccentColor
  surface: SurfaceTone
  /** 1 = lunes, 0 = domingo. */
  weekStart: WeekStart
  defaultView: 'month' | 'week' | 'day' | 'agenda'
  eventColorMode: EventColorMode
  /** Colores propios por categoría; las que faltan usan `CATEGORY_COLORS`. */
  categoryColors: Partial<Record<EventCategory, string>>
  /** Color con el que se tiñe el fondo cuando `surface` es `custom`. */
  surfaceColor: string | null
}

export interface SessionUserDTO {
  id: string
  name: string
  email: string
  /** Completas (con valores por defecto) para pintar el tema ya en el servidor. */
  preferences?: UserPreferences
  /** Se recalcula desde la base de datos en cada lectura de la sesión; solo decide qué ve la UI. */
  isAdmin?: boolean
}

export interface AccountDTO {
  id: string
  name: string
  email: string
  timezone: string
  preferences: UserPreferences
  hasPassword: boolean
  providers: { google: boolean; apple: boolean }
  createdAt: string
}

export interface CalendarSummaryDTO {
  id: string
  name: string
  description: string | null
  role: CalendarRole
  color: string
  memberCount: number
}

export interface CalendarDetailDTO {
  id: string
  name: string
  description: string | null
  role: CalendarRole
}

export interface MemberDTO {
  userId: string
  name: string
  email: string
  role: CalendarRole
  color: string
}

export interface InvitationDTO {
  id: string
  token: string
  role: InviteRole
  email: string | null
  expiresAt: string
}

export interface InvitationPreviewDTO {
  calendarName: string
  role: InviteRole
  expiresAt: string
}

export interface ApiResponse<T> {
  data: T
}

export type EventCategory = (typeof EVENT_CATEGORIES)[number]
export type AttendanceStatus = (typeof ATTENDANCE_STATUSES)[number]

export type RecurrenceFrequency = (typeof RECURRENCE_FREQUENCIES)[number]
export type RecurrenceScope = (typeof RECURRENCE_SCOPES)[number]

/** Regla de repetición en hora de pared de la zona del evento. `weekdays`: 0 = lunes ... 6 = domingo. */
export interface RecurrenceRule {
  freq: RecurrenceFrequency
  interval: number
  weekdays?: number[]
  /** Último día (`YYYY-MM-DD`, inclusivo). Excluyente con `count`. */
  until?: string
  count?: number
}

export interface AttendeeDTO {
  userId: string
  name: string
  status: AttendanceStatus
}

export interface EventDTO {
  id: string
  calendarId: string
  title: string
  description: string | null
  location: string | null
  allDay: boolean
  /** ISO UTC. En eventos de todo el día, `endsAt` es exclusivo (medianoche UTC del día siguiente al último). */
  startsAt: string
  endsAt: string
  timezone: string
  category: EventCategory
  /** Color explícito del evento o, si no tiene, el del miembro que lo creó. */
  color: string
  /** Color elegido en el evento (nulo = sin color propio). */
  customColor: string | null
  /** Color del creador en este calendario. */
  memberColor: string
  createdBy: { id: string; name: string }
  attendees: AttendeeDTO[]
  myStatus: AttendanceStatus | null
  /** Regla de la serie a la que pertenece (ocurrencias virtuales y serie base). */
  recurrence: RecurrenceRule | null
  /** Serie a la que pertenece; null si es un evento suelto. */
  seriesId: string | null
  /** Inicio original (ISO) de la ocurrencia dentro de su serie. */
  occurrenceStart: string | null
  /** Solo el creador ve el detalle de un evento privado. */
  private: boolean
  /** Redactado para este usuario: `title` va vacío y la UI muestra "Ocupado/a". */
  masked: boolean
}

export type ActivityEntityType = (typeof ACTIVITY_ENTITY_TYPES)[number]
export type ActivityAction = (typeof ACTIVITY_ACTIONS)[number]

/** Datos mínimos y no sensibles (sin emails ni tokens) para redactar la frase en el cliente. */
export interface ActivityMetadata {
  title?: string
  name?: string
  code?: string
  memberName?: string
  status?: AttendanceStatus | AvailabilityStatus
  role?: CalendarRole
  fromRole?: CalendarRole
  scope?: RecurrenceScope
  /** Inicio (ISO) del evento antes y después de moverlo. */
  from?: string
  to?: string
  updated?: number
  cleared?: number
  private?: boolean
  /** Redactado para este usuario: es una acción sobre un evento privado ajeno. */
  masked?: boolean
}

export interface ActivityDTO {
  id: string
  /** Nulo si la acción es de un evento privado ajeno: no se revela quién lo gestionó. */
  actor: { id: string; name: string } | null
  action: ActivityAction
  entityType: ActivityEntityType
  entityId: string | null
  metadata: ActivityMetadata
  createdAt: string
}

export interface ActivityPageDTO {
  data: ActivityDTO[]
  nextCursor: string | null
}

export interface ShiftTemplateDTO {
  id: string
  name: string
  code: string
  color: string
  /** `HH:MM`; ambos nulos = turno de día completo (libre, vacaciones). */
  startTime: string | null
  endTime: string | null
  crossesMidnight: boolean
  /** Solo aplica a turnos de día completo: `false` (p. ej. "Libre") los deja disponibles. */
  blocksTime: boolean
}

export interface FreeSlotDTO {
  /** Hueco común completo, recortado a la ventana horaria. */
  startsAt: string
  endsAt: string
  /** Propuesta de evento dentro del hueco, con la duración pedida. */
  suggestedStart: string
  suggestedEnd: string
  /** 0–100; mayor es mejor. */
  score: number
}

export interface FreeSlotsDTO {
  timezone: string
  memberIds: string[]
  slots: FreeSlotDTO[]
}

export interface ShiftAssignmentDTO {
  userId: string
  /** `YYYY-MM-DD`: día en que empieza el turno. */
  date: string
  templateId: string
}

export type AvailabilityStatus = (typeof AVAILABILITY_STATUSES)[number]

export interface AvailabilityBlockDTO {
  id: string
  userId: string
  status: AvailabilityStatus
  startsAt: string
  endsAt: string
  /** Solo la recibe su autor; para el resto siempre es nula. */
  note: string | null
  createdAt: string
}

export type PollStatus = (typeof POLL_STATUSES)[number]
export type PollVote = (typeof POLL_VOTES)[number]

export interface PollVoterDTO {
  userId: string
  name: string
  vote: PollVote
}

export interface PollOptionDTO {
  id: string
  startsAt: string
  endsAt: string
  timezone: string
  counts: Record<PollVote, number>
  votes: PollVoterDTO[]
}

export interface PollDTO {
  id: string
  calendarId: string
  title: string
  description: string | null
  location: string | null
  status: PollStatus
  createdBy: { id: string; name: string }
  createdAt: string
  closesAt: string | null
  confirmedOptionId: string | null
  eventId: string | null
  options: PollOptionDTO[]
  /** Voto del usuario por opción; las opciones sin voto no aparecen. */
  myVotes: Record<string, PollVote>
  /** Mejor opción hasta ahora (más síes, luego quizás, luego la más temprana); nula si nadie ha votado sí o quizá. */
  bestOptionId: string | null
  /** Miembros que aún no han votado ninguna opción. */
  missing: { userId: string; name: string }[]
}

// --- Panel de administración --------------------------------------------------------------------

export interface AdminStatsDTO {
  users: number
  admins: number
  /** Altas en los últimos 7 días. */
  newUsers: number
  calendars: number
  memberships: number
  /** Eventos sueltos y series (sin contar excepciones ni ocurrencias). */
  events: number
  /** Eventos (o series) que empiezan en los próximos 7 días. */
  upcomingEvents: number
  openPolls: number
}

export interface AdminUserDTO {
  id: string
  name: string
  email: string
  role: UserRole
  /** Administrador por `NUXT_ADMIN_EMAILS`: no se le puede quitar el rol desde el panel. */
  adminByConfig: boolean
  isAdmin: boolean
  providers: { password: boolean; google: boolean; apple: boolean }
  calendarCount: number
  eventCount: number
  createdAt: string
}

export interface AdminMemberDTO {
  userId: string
  name: string
  email: string
  role: CalendarRole
  color: string
  joinedAt: string
}

export interface AdminCalendarDTO {
  id: string
  name: string
  description: string | null
  createdAt: string
  createdBy: { id: string; name: string }
  members: AdminMemberDTO[]
  eventCount: number
}

export interface AdminEventDTO {
  id: string
  calendar: { id: string; name: string }
  createdBy: { id: string; name: string }
  /** Vacío si el evento es privado: el panel tampoco revela su contenido. */
  title: string
  allDay: boolean
  startsAt: string
  endsAt: string
  timezone: string
  category: EventCategory
  color: string
  recurrence: RecurrenceFrequency | null
  private: boolean
  masked: boolean
  createdAt: string
}

export interface AdminCalendarDetailDTO extends AdminCalendarDTO {
  /** Enlaces de invitación sin caducar (se pueden usar varias veces). */
  pendingInvitations: number
  openPolls: number
  /** Próximos eventos (y, si no hay, los más recientes). */
  events: AdminEventDTO[]
}

export interface AdminEventsPageDTO {
  data: AdminEventDTO[]
  total: number
}
