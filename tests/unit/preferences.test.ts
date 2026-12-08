import { describe, expect, it } from 'vitest'
import { CATEGORY_COLORS, DEFAULT_PREFERENCES } from '../../shared/constants'
import {
  categoryColor,
  eventDisplayColor,
  resolvePreferences,
  surfaceTint,
} from '../../shared/utils/preferences'

describe('resolvePreferences', () => {
  it('completa con los valores por defecto', () => {
    expect(resolvePreferences(undefined)).toEqual(DEFAULT_PREFERENCES)
    expect(resolvePreferences({ accent: 'rose' })).toEqual({ ...DEFAULT_PREFERENCES, accent: 'rose' })
  })

  it('descarta valores desconocidos y colores inválidos', () => {
    expect(
      resolvePreferences({
        accent: 'neon',
        weekStart: 3,
        defaultView: 'year',
        categoryColors: { work: '#ABCDEF', family: 'red', boss: '#000000' },
      }),
    ).toEqual({ ...DEFAULT_PREFERENCES, categoryColors: { work: '#abcdef' } })
  })
})

describe('eventDisplayColor', () => {
  const event = {
    color: '#10b981',
    customColor: '#10b981',
    memberColor: '#ef4444',
    category: 'work' as const,
    masked: false,
  }
  const prefs = (eventColorMode: 'event' | 'member' | 'category', categoryColors = {}) => ({
    eventColorMode,
    categoryColors,
  })

  it('modo evento: color propio o, si no tiene, el del creador', () => {
    expect(eventDisplayColor(event, prefs('event'))).toBe('#10b981')
    expect(eventDisplayColor({ ...event, customColor: null }, prefs('event'))).toBe('#ef4444')
  })

  it('modo persona: siempre el color del creador', () => {
    expect(eventDisplayColor(event, prefs('member'))).toBe('#ef4444')
  })

  it('modo categoría: el color propio del usuario o el predeterminado', () => {
    expect(eventDisplayColor(event, prefs('category'))).toBe(CATEGORY_COLORS.work)
    expect(eventDisplayColor(event, prefs('category', { work: '#123456' }))).toBe('#123456')
    expect(categoryColor('health')).toBe(CATEGORY_COLORS.health)
  })

  it('un evento privado ajeno no revela nada en ningún modo', () => {
    const masked = { ...event, masked: true, color: '#64748b', category: 'other' as const }
    for (const mode of ['event', 'member', 'category'] as const) {
      expect(eventDisplayColor(masked, prefs(mode, { other: '#ff0000' }))).toBe('#64748b')
    }
  })
})

describe('fondo personalizado', () => {
  it('guarda el color en minúsculas y descarta valores inválidos', () => {
    expect(resolvePreferences({ surface: 'custom', surfaceColor: '#F9A8D4' })).toMatchObject({
      surface: 'custom',
      surfaceColor: '#f9a8d4',
    })
    expect(resolvePreferences({ surface: 'custom', surfaceColor: 'pink' }).surfaceColor).toBeNull()
    expect(resolvePreferences({ surface: 'rose' }).surface).toBe('rose')
  })

  it('saca matiz e intensidad del color: un gris no tiñe, un rosa vivo sí', () => {
    expect(surfaceTint('#808080').strength).toBe(0)
    const pink = surfaceTint('#f472b6')
    expect(pink.hue).toBeGreaterThan(330)
    expect(pink.hue).toBeLessThan(360)
    expect(pink.strength).toBe(1)
    // Un rosa pálido tiñe menos que uno vivo.
    expect(surfaceTint('#fce7f3').strength).toBeLessThan(pink.strength)
    expect(surfaceTint('#3b82f6').hue).toBeGreaterThan(250)
  })
})
