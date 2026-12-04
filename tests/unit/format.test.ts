import { describe, expect, it } from 'vitest'
import { capitalizeFirst } from '../../app/utils/format'

describe('capitalizeFirst', () => {
  it('pone en mayúscula solo la primera letra', () => {
    expect(capitalizeFirst('diciembre de 2026')).toBe('Diciembre de 2026')
    expect(capitalizeFirst('ñu')).toBe('Ñu')
    expect(capitalizeFirst('30 nov – 6 dic 2026')).toBe('30 nov – 6 dic 2026')
  })

  it('devuelve la cadena vacía sin cambios', () => {
    expect(capitalizeFirst('')).toBe('')
  })
})
