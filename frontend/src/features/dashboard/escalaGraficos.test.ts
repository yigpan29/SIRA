import { describe, expect, it } from 'vitest'
import { anchoRelativo, maximoAbsoluto } from './escalaGraficos'

describe('escala de los gráficos de registros recientes', () => {
  it('la escala es el mayor valor absoluto de la serie', () => {
    expect(maximoAbsoluto(['10.00', '250.00', '3.50'])).toBe(maximoAbsoluto(['250.00']))
    expect(maximoAbsoluto(['-30.00', '12.00'])).toBe(maximoAbsoluto(['30.00']))
  })

  it('lo que el backend no pudo calcular no entra en la escala y no vale cero (RN-13)', () => {
    expect(maximoAbsoluto([null, undefined, '5.00'])).toBe(maximoAbsoluto(['5.00']))
    expect(maximoAbsoluto([null, null])).toBe(0n)
  })

  it('el valor que marca la escala ocupa la barra entera y los demás su proporción', () => {
    const maximo = maximoAbsoluto(['1000.00', '250.00'])
    expect(anchoRelativo('1000.00', maximo)).toBe(100)
    expect(anchoRelativo('250.00', maximo)).toBe(25)
    expect(anchoRelativo('0.00', maximo)).toBe(0)
  })

  it('una disminución se mide por su magnitud: el sentido lo dice el color, no el signo', () => {
    const maximo = maximoAbsoluto(['-20.00', '10.00'])
    expect(anchoRelativo('-20.00', maximo)).toBe(100)
    expect(anchoRelativo('-10.00', maximo)).toBe(50)
  })

  it('sin valor o sin escala no hay barra que dibujar', () => {
    expect(anchoRelativo(null, 100n)).toBe(0)
    expect(anchoRelativo('12.00', 0n)).toBe(0)
  })

  it('nunca pasa del 100 %, aunque la escala quede corta', () => {
    expect(anchoRelativo('500.00', maximoAbsoluto(['100.00']))).toBe(100)
  })
})
