export const CALENDAR_ROLES = ['owner', 'editor', 'viewer'] as const
/** Rol global del usuario en la instancia; `admin` da acceso a /admin. */
export const USER_ROLES = ['user', 'admin'] as const
export const INVITE_ROLES = ['editor', 'viewer'] as const

export const ROLE_RANK = { viewer: 0, editor: 1, owner: 2 } as const

export const MEMBER_COLORS = [
  '#ef4444',
  '#3b82f6',
  '#10b981',
  '#f59e0b',
  '#8b5cf6',
  '#ec4899',
  '#14b8a6',
  '#f97316',
] as const

/** Paleta para eventos y categorías: la de miembros más tonos intermedios. */
export const EVENT_PALETTE = [
  ...MEMBER_COLORS,
  '#6366f1',
  '#0ea5e9',
  '#84cc16',
  '#64748b',
] as const

export const INVITATION_DEFAULT_DAYS = 7
export const PASSWORD_MIN_LENGTH = 8

export const EVENT_CATEGORIES = [
  'personal',
  'work',
  'family',
  'social',
  'health',
  'travel',
  'other',
] as const
export const ATTENDANCE_STATUSES = ['going', 'not_going', 'maybe'] as const
export const RECURRENCE_FREQUENCIES = ['daily', 'weekly', 'monthly', 'yearly'] as const
export const RECURRENCE_SCOPES = ['single', 'following', 'all'] as const
export const ACTIVITY_ENTITY_TYPES = [
  'event',
  'shift_template',
  'shift_assignment',
  'availability',
  'member',
  'calendar',
  'poll',
] as const
export const ACTIVITY_ACTIONS = [
  'created',
  'updated',
  'moved',
  'deleted',
  'responded',
  'assigned',
  'joined',
  'role_changed',
  'removed',
  'left',
  'confirmed',
  'cancelled',
] as const
export const ACTIVITY_DEFAULT_LIMIT = 20
export const ACTIVITY_MAX_LIMIT = 50
export const MAX_RANGE_DAYS = 100
export const MAX_SHIFT_BATCH = 400
export const MAX_SHIFT_TEMPLATES = 30
/** Plantillas sugeridas; el nombre se traduce en el cliente con `shifts.defaults.<key>`. */
export const DEFAULT_SHIFT_TEMPLATES = [
  {
    key: 'morning',
    code: 'M',
    color: '#f59e0b',
    startTime: '06:00',
    endTime: '14:00',
    blocksTime: true,
  },
  {
    key: 'afternoon',
    code: 'T',
    color: '#3b82f6',
    startTime: '14:00',
    endTime: '22:00',
    blocksTime: true,
  },
  {
    key: 'night',
    code: 'N',
    color: '#6366f1',
    startTime: '22:00',
    endTime: '06:00',
    blocksTime: true,
  },
  { key: 'off', code: 'L', color: '#22c55e', startTime: null, endTime: null, blocksTime: false },
  {
    key: 'vacation',
    code: 'V',
    color: '#ec4899',
    startTime: null,
    endTime: null,
    blocksTime: true,
  },
] as const
export const AVAILABILITY_STATUSES = ['busy', 'available', 'dnd'] as const
export const AVAILABILITY_NOTE_MAX = 80
export const AVAILABILITY_MAX_DAYS = 31
export const MAX_AVAILABILITY_BLOCKS = 200
export const FREE_SLOTS_MAX_DAYS = 31
export const FREE_SLOTS_MIN_DURATION = 30
export const FREE_SLOTS_MAX_DURATION = 720
export const FREE_SLOTS_DEFAULT_LIMIT = 10
export const FREE_SLOTS_MAX_LIMIT = 50
export const FREE_SLOTS_DEFAULT_WINDOW = { start: '08:00', end: '22:00' } as const
export const POLL_STATUSES = ['open', 'confirmed', 'cancelled'] as const
export const POLL_VOTES = ['yes', 'maybe', 'no'] as const
export const POLL_MIN_OPTIONS = 2
export const POLL_MAX_OPTIONS = 10
export const DEFAULT_EVENT_COLOR = '#64748b'

/** Color de acento de la interfaz. `ink` es el negro tinta original del design system. */
export const ACCENT_COLORS = [
  'ink',
  'indigo',
  'violet',
  'rose',
  'pink',
  'amber',
  'emerald',
  'teal',
  'sky',
] as const
/** Muestra de cada acento para los selectores (el tono que usa la interfaz en modo claro). */
export const ACCENT_SWATCHES = {
  ink: '#1c1917',
  indigo: '#4f46e5',
  violet: '#7c3aed',
  rose: '#be123c',
  pink: '#be185d',
  amber: '#b45309',
  emerald: '#047857',
  teal: '#0f766e',
  sky: '#0369a1',
} as const
/**
 * Fondo de la interfaz. Los tres primeros son grises (cálido = stone, frío = slate, neutro = zinc);
 * el resto, grises tintados de un color, y `custom` tiñe con el color que elija el usuario.
 */
export const SURFACE_TONES = [
  'warm',
  'cool',
  'neutral',
  'rose',
  'lavender',
  'mint',
  'sky',
  'peach',
  'custom',
] as const
/** Matiz (grados OKLCH) de cada fondo tintado predefinido. */
export const SURFACE_TINT_HUES = {
  rose: 350,
  lavender: 300,
  mint: 170,
  sky: 235,
  peach: 55,
} as const
/** De dónde sale el color de un evento en las vistas. */
export const EVENT_COLOR_MODES = ['event', 'member', 'category'] as const
export const WEEK_STARTS = [1, 0] as const
export const CATEGORY_COLORS = {
  personal: '#8b5cf6',
  work: '#3b82f6',
  family: '#f59e0b',
  social: '#ec4899',
  health: '#10b981',
  travel: '#14b8a6',
  other: '#64748b',
} as const
export const DEFAULT_PREFERENCES = {
  accent: 'ink',
  surface: 'warm',
  weekStart: 1,
  defaultView: 'month',
  eventColorMode: 'event',
  categoryColors: {},
  surfaceColor: null,
} as const
export const DELETE_ACCOUNT_CONFIRM_MAX = 254
export const ADMIN_EVENTS_DEFAULT_LIMIT = 50
export const ADMIN_EVENTS_MAX_LIMIT = 200
/** Eventos que se muestran en el detalle de un calendario del panel de administración. */
export const ADMIN_CALENDAR_EVENTS_LIMIT = 20
