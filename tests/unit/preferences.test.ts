import { describe, expect, it } from 'vitest'
import { CATEGORY_COLORS, DEFAULT_PREFERENCES } from '../../shared/constants'
import { categoryColor, eventDisplayColor, resolvePreferences } from '../../shared/utils/preferences'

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
