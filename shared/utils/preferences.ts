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
    surfaceColor:
      typeof value.surfaceColor === 'string' && HEX.test(value.surfaceColor)
        ? value.surfaceColor.toLowerCase()
        : null,
  }
}

/**
 * Matiz (grados OKLCH) e intensidad (0–1, la de los fondos predefinidos) con que se tiñen los grises a partir de un color.
 * Un gris da intensidad 0 (fondo neutro); un color vivo, un tinte claramente visible.
 */
export function surfaceTint(hex: string): { hue: number; strength: number } {
  const channel = (index: number) => {
    const value = parseInt(hex.slice(1 + index * 2, 3 + index * 2), 16) / 255
    return value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4
  }
  const [r, g, b] = [channel(0), channel(1), channel(2)]
  const l = Math.cbrt(0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b)
  const m = Math.cbrt(0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b)
  const s = Math.cbrt(0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b)
  const a = 1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s
  const bb = 0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s
  const chroma = Math.hypot(a, bb)
  const hue = (Math.atan2(bb, a) * 180) / Math.PI
  return {
    hue: Math.round((hue + 360) % 360),
    strength: Math.round(Math.min(1, chroma / 0.1) * 100) / 100,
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
