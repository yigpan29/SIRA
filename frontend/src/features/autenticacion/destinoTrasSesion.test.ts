import { describe, expect, it } from 'vitest'
import { RUTA_INICIO } from '../../routes/modulos'
import { destinoTrasSesion, leerDesde } from './destinoTrasSesion'

describe('destinoTrasSesion', () => {
  it.each(['/productos', '/facturas?numero=001#detalle', '/ruta-que-no-existe'])('acepta la ruta interna %s', (ruta) => {
    expect(destinoTrasSesion(ruta)).toBe(ruta)
  })

  it.each([
    ['https://malicioso.example/robar'],
    ['//malicioso.example'],
    ['/\\malicioso.example'],
    ['javascript:alert(1)'],
    ['productos'],
    [''],
    ['/iniciar-sesion'],
    ['/iniciar-sesion?x=1'],
    [undefined],
    [42],
  ])('rechaza %s y lleva al inicio', (desde) => {
    expect(destinoTrasSesion(desde)).toBe(RUTA_INICIO)
  })

  it('leerDesde no supone la forma del estado de navegación', () => {
    expect(leerDesde({ desde: '/productos' })).toBe('/productos')
    expect(leerDesde(null)).toBeUndefined()
    expect(leerDesde('texto')).toBeUndefined()
  })
})
