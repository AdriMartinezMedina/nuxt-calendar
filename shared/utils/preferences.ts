import {
  ACCENT_COLORS,
  CATEGORY_COLORS,
  DEFAULT_PREFERENCES,
  EVENT_COLOR_MODES,
  SURFACE_TONES,
  WEEK_STARTS,
} from '../constants'
import type { EventDTO, UserPreferences } from '../types/api'
import { VIEW_MODES } from './calendar-view'

const HEX = /^#[0-9a-f]{6}$/i
const pick = <T>(list: readonly T[], value: unknown, fallback: T): T =>
  list.includes(value as T) ? (value as T) : fallback

/**
 * Completa unas preferencias guardadas con los valores por defecto. Tolera datos antiguos o
 * inválidos (un valor desconocido vuelve a su valor por defecto en lugar de romper la interfaz).
 */
export function resolvePreferences(stored: unknown): UserPreferences {
  const value = (stored && typeof stored === 'object' ? stored : {}) as Record<string, unknown>
  const categoryColors: UserPreferences['categoryColors'] = {}
  if (value.categoryColors && typeof value.categoryColors === 'object') {
    for (const [key, color] of Object.entries(value.categoryColors)) {
      if (key in CATEGORY_COLORS && typeof color === 'string' && HEX.test(color)) {
        categoryColors[key as keyof typeof CATEGORY_COLORS] = color.toLowerCase()
      }
    }
  }
  return {
    accent: pick(ACCENT_COLORS, value.accent, DEFAULT_PREFERENCES.accent),
    surface: pick(SURFACE_TONES, value.surface, DEFAULT_PREFERENCES.surface),
    weekStart: pick(WEEK_STARTS, value.weekStart, DEFAULT_PREFERENCES.weekStart),
    defaultView: pick(VIEW_MODES, value.defaultView, DEFAULT_PREFERENCES.defaultView),
    eventColorMode: pick(EVENT_COLOR_MODES, value.eventColorMode, DEFAULT_PREFERENCES.eventColorMode),
    categoryColors,
  }
}

/** Color de una categoría para este usuario (el suyo propio o el predeterminado). */
export function categoryColor(
  category: EventDTO['category'],
  custom: UserPreferences['categoryColors'] = {},
): string {
  return custom[category] ?? CATEGORY_COLORS[category]
}

/**
 * Color con el que se pinta un evento según el modo elegido:
 * - `event`: el color propio del evento o, si no tiene, el de su creador (comportamiento clásico).
 * - `member`: siempre el color del creador, para ver de un vistazo de quién es cada cosa.
 * - `category`: el color de su categoría (trabajo, familia...).
 * Los eventos privados ajenos no revelan nada: conservan el gris neutro de la redacción.
 */
export function eventDisplayColor(
  event: Pick<EventDTO, 'color' | 'customColor' | 'memberColor' | 'category' | 'masked'>,
  prefs: Pick<UserPreferences, 'eventColorMode' | 'categoryColors'>,
): string {
  if (event.masked) return event.color
  switch (prefs.eventColorMode) {
    case 'member':
      return event.memberColor
    case 'category':
      return categoryColor(event.category, prefs.categoryColors)
    default:
      return event.customColor ?? event.memberColor
  }
}
