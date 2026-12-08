import { describe, expect, it } from 'vitest'
import { aConsulta, escribirFiltros, FILTROS_VACIOS, hayFiltros, leerFiltros, type FiltrosUrlProductos } from './filtrosProductos'

const leer = (texto: string) => leerFiltros(new URLSearchParams(texto))

describe('filtros de productos en la URL', () => {
  it('sin parámetros, quedan los filtros vacíos (solo activos, página 1)', () => {
    expect(leer('')).toEqual(FILTROS_VACIOS)
    expect(escribirFiltros(FILTROS_VACIOS).toString()).toBe('')
    expect(hayFiltros(FILTROS_VACIOS)).toBe(false)
  })

  it('lee todos los filtros', () => {
    expect(leer('busqueda=cemento&categoria=3&proveedor=7&estado=todos&existencias=AGOTADO&pagina=2')).toEqual({
      busqueda: 'cemento',
      categoria: '3',
      proveedor: '7',
      estado: 'todos',
      existencias: 'AGOTADO',
      pagina: 2,
    })
  })

  it('escribir y leer es ida y vuelta', () => {
    const filtros: FiltrosUrlProductos = {
      busqueda: 'saco gris',
      categoria: '1',
      proveedor: '7',
      estado: 'inactivos',
      existencias: 'REABASTECER',
      pagina: 3,
    }
    const url = escribirFiltros(filtros)
    expect(leerFiltros(new URLSearchParams(url.toString()))).toEqual(filtros)
  })

  it('no escribe los valores por defecto y recorta la búsqueda', () => {
    const url = escribirFiltros({ ...FILTROS_VACIOS, busqueda: '  cemento  ', pagina: 1 })
    expect(url.toString()).toBe('busqueda=cemento')
  })

  it('ignora los valores inválidos', () => {
    expect(leer('categoria=abc&proveedor=-1&estado=borrados&existencias=agotado&pagina=0')).toEqual(FILTROS_VACIOS)
    expect(leer('proveedor=7.5&pagina=-3').proveedor).toBe('')
    expect(leer('pagina=xyz').pagina).toBe(1)
    expect(leer('existencias=CUALQUIERA').existencias).toBe('')
  })

  it('hayFiltros no cuenta la página', () => {
    expect(hayFiltros({ ...FILTROS_VACIOS, pagina: 4 })).toBe(false)
    expect(hayFiltros({ ...FILTROS_VACIOS, estado: 'todos' })).toBe(true)
    expect(hayFiltros({ ...FILTROS_VACIOS, proveedor: '7' })).toBe(true)
  })
})

describe('aConsulta: parámetros de GET /productos', () => {
  it('activos → activo=true', () => {
    expect(aConsulta({ ...FILTROS_VACIOS, estado: 'activos' }).activo).toBe(true)
  })

  it('inactivos → activo=false', () => {
    expect(aConsulta({ ...FILTROS_VACIOS, estado: 'inactivos' }).activo).toBe(false)
  })

  it('todos → sin el parámetro activo', () => {
    expect(aConsulta({ ...FILTROS_VACIOS, estado: 'todos' }).activo).toBeUndefined()
  })

  it('combina todos los filtros con los nombres del backend', () => {
    expect(
      aConsulta({
        busqueda: ' cemento ',
        categoria: '3',
        proveedor: '7',
        estado: 'activos',
        existencias: 'AGOTADO',
        pagina: 2,
      }),
    ).toEqual({
      busqueda: 'cemento',
      categoria_id: 3,
      proveedor_id: 7,
      activo: true,
      estado_existencias: 'AGOTADO',
      pagina: 2,
    })
  })

  it('omite los filtros vacíos', () => {
    expect(aConsulta(FILTROS_VACIOS)).toEqual({
      busqueda: undefined,
      categoria_id: undefined,
      proveedor_id: undefined,
      activo: true,
      estado_existencias: undefined,
      pagina: 1,
    })
  })
})
