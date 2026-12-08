import { describe, expect, it } from 'vitest'
import { formatearFecha, formatearFechaHora } from './fechas'

describe('fechas', () => {
  // Mediodía UTC: el mismo día en cualquier zona horaria de América.
  const iso = '2026-12-08T17:30:00Z'

  it('la fecha con hora escribe el mes con letras, sin el formato numérico ambiguo', () => {
    const texto = formatearFechaHora(iso)
    expect(texto).toMatch(/^8 dic 2026, /)
    expect(texto).not.toContain('12/08')
  })

  it('la fecha sola usa el mes completo', () => {
    expect(formatearFecha(iso)).toBe('8 de diciembre de 2026')
  })
})
