import { describe, expect, it } from 'vitest'
import { formatearFecha, formatearFechaHora, formatearFechaSola } from './fechas'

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

describe('formatearFechaSola: la fecha impresa en una factura', () => {
  it('no corre un día por la zona horaria', () => {
    // `new Date('2026-12-05')` sería medianoche UTC: en Panamá se vería como el 4.
    expect(formatearFechaSola('2026-12-05')).toBe('5 de diciembre de 2026')
    expect(formatearFechaSola('2026-01-01')).toBe('1 de enero de 2026')
  })

  it('devuelve el texto tal cual si no es una fecha completa', () => {
    expect(formatearFechaSola('2026-12')).toBe('2026-12')
  })
})
