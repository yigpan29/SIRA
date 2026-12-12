import { describe, expect, it } from 'vitest'
import { conciliarLineas } from './conciliacion'

describe('conciliarLineas', () => {
  it('cuadra cuando la suma de las líneas es el subtotal', () => {
    expect(conciliarLineas('480.00', null, '480.00')).toEqual({ diferencia: '0', cuadra: true })
  })

  it('cuadra cuando el subtotal es anterior al descuento y las líneas ya lo traen aplicado', () => {
    // La factura de Lanco del 30/08/2025: subtotal 1,717.40, descuento 171.76 y líneas
    // que suman 1,545.64. La diferencia es el descuento exacto, no un descuadre.
    expect(conciliarLineas('1717.40', '171.76', '1545.64')).toEqual({
      diferencia: '171.76',
      cuadra: true,
    })
  })

  it('absorbe el redondeo de los importes impresos, hasta cinco centavos', () => {
    expect(conciliarLineas('480.00', null, '480.04')?.cuadra).toBe(true)
    expect(conciliarLineas('480.00', null, '480.06')?.cuadra).toBe(false)
  })

  it('no cuadra cuando falta o sobra una línea', () => {
    expect(conciliarLineas('528.00', '48.00', '430.00')).toEqual({
      diferencia: '98',
      cuadra: false,
    })
  })

  it('sin subtotal o sin líneas no hay nada que cotejar', () => {
    expect(conciliarLineas(null, '10.00', '480.00')).toBeNull()
    expect(conciliarLineas('480.00', '10.00', null)).toBeNull()
  })
})
