import { describe, expect, it } from 'vitest'
import { anchoDeBarra, MARCA } from './escalaReorden'

/**
 * La barra solo dibuja, pero tiene que cuadrar con las cifras que lleva al lado: si la
 * línea de puntos está en el punto de reorden, un producto justo en su umbral llega
 * exactamente a la marca y uno agotado no ocupa nada.
 */
describe('anchoDeBarra', () => {
  it('justo en el punto de reorden llega a la marca', () => {
    expect(anchoDeBarra('20.0000', '20.0000')).toBe(MARCA)
  })

  it('agotado no ocupa nada', () => {
    expect(anchoDeBarra('0.0000', '20.0000')).toBe(0)
  })

  it('a la mitad del umbral ocupa la mitad de la marca', () => {
    expect(anchoDeBarra('10.0000', '20.0000')).toBe(MARCA / 2)
  })

  it('por encima del umbral pasa de la marca sin salirse del carril', () => {
    expect(anchoDeBarra('30.0000', '20.0000')).toBeGreaterThan(MARCA)
    expect(anchoDeBarra('1000.0000', '20.0000')).toBe(100)
  })

  it('con decimales no pierde la proporción', () => {
    expect(anchoDeBarra('5.5000', '11.0000')).toBe(MARCA / 2)
    expect(anchoDeBarra('0.2500', '1.0000')).toBeCloseTo(MARCA / 4, 3)
  })

  it('sin punto de reorden la barra está llena si hay algo y vacía si no', () => {
    expect(anchoDeBarra('5.0000', '0.0000')).toBe(100)
    expect(anchoDeBarra('0.0000', '0.0000')).toBe(0)
  })
})
