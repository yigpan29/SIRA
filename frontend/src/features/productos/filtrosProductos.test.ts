import { describe, expect, it } from 'vitest'
import {
  aConsulta,
  escribirFiltros,
  FILTROS_VACIOS,
  hayFiltros,
  leerFiltros,
  type FiltrosUrlProductos,
  type VistaProductos,
} from './filtrosProductos'

const leer = (texto: string) => leerFiltros(new URLSearchParams(texto))

describe('filtros de productos en la URL', () => {
  it('sin parámetros, quedan los filtros vacíos (activos, página 1, 20 filas)', () => {
    expect(leer('')).toEqual(FILTROS_VACIOS)
    expect(escribirFiltros(FILTROS_VACIOS).toString()).toBe('')
    expect(hayFiltros(FILTROS_VACIOS)).toBe(false)
  })

  it('lee todos los parámetros', () => {
    expect(leer('busqueda=cemento&categoria=3&proveedor=7&existencias=AGOTADO&orden=-existencias&por_pagina=50&pagina=2')).toEqual({
      busqueda: 'cemento',
      categoria: '3',
      proveedor: '7',
      vista: 'AGOTADO',
      orden: { campo: 'existencias', descendente: true },
      pagina: 2,
      porPagina: 50,
    })
  })

  it.each<[string, VistaProductos]>([
    ['', 'activos'],
    ['estado=activos', 'activos'],
    ['existencias=REABASTECER', 'REABASTECER'],
    // Enlaces de antes de las vistas: "todos" con un estado activo es lo mismo que ese estado.
    ['estado=todos&existencias=DISPONIBLE', 'DISPONIBLE'],
    ['estado=todos', 'todos'],
    ['estado=inactivos', 'inactivos'],
    ['existencias=INACTIVO', 'inactivos'],
    ['estado=todos&existencias=INACTIVO', 'inactivos'],
    // Combinación imposible (inactivos agotados): se queda con los inactivos.
    ['estado=inactivos&existencias=AGOTADO', 'inactivos'],
  ])('«%s» → vista %s', (url, vista) => {
    expect(leer(url).vista).toBe(vista)
  })

  it('el enlace desde Proveedores abre la vista Todos con ese proveedor', () => {
    expect(leer('proveedor=7&estado=todos')).toMatchObject({ proveedor: '7', vista: 'todos' })
  })

  it.each<VistaProductos>(['activos', 'AGOTADO', 'REABASTECER', 'DISPONIBLE', 'inactivos', 'todos'])(
    'escribir y leer la vista %s es ida y vuelta',
    (vista) => {
      const filtros: FiltrosUrlProductos = {
        busqueda: 'saco gris',
        categoria: '1',
        proveedor: '7',
        vista,
        orden: { campo: 'codigo', descendente: false },
        pagina: 3,
        porPagina: 100,
      }
      expect(leerFiltros(new URLSearchParams(escribirFiltros(filtros).toString()))).toEqual(filtros)
    },
  )

  it('no escribe los valores por defecto y recorta la búsqueda', () => {
    const url = escribirFiltros({ ...FILTROS_VACIOS, busqueda: '  cemento  ', pagina: 1 })
    expect(url.toString()).toBe('busqueda=cemento')
  })

  it('ignora los valores inválidos', () => {
    expect(
      leer('categoria=abc&proveedor=-1&estado=borrados&existencias=agotado&orden=precio&por_pagina=7&pagina=0'),
    ).toEqual(FILTROS_VACIOS)
    expect(leer('proveedor=7.5&pagina=-3').proveedor).toBe('')
    expect(leer('pagina=xyz').pagina).toBe(1)
    expect(leer('orden=--nombre').orden).toBeNull()
    expect(leer('por_pagina=1000').porPagina).toBe(20)
  })

  it('hayFiltros no cuenta la página, el orden ni las filas por página', () => {
    expect(hayFiltros({ ...FILTROS_VACIOS, pagina: 4, porPagina: 50, orden: { campo: 'codigo', descendente: true } })).toBe(
      false,
    )
    expect(hayFiltros({ ...FILTROS_VACIOS, vista: 'todos' })).toBe(true)
    expect(hayFiltros({ ...FILTROS_VACIOS, vista: 'AGOTADO' })).toBe(true)
    expect(hayFiltros({ ...FILTROS_VACIOS, proveedor: '7' })).toBe(true)
    expect(hayFiltros({ ...FILTROS_VACIOS, busqueda: 'cem' })).toBe(true)
  })
})

describe('aConsulta: parámetros de GET /productos', () => {
  it.each<[VistaProductos, { activo: boolean | undefined; estado_existencias: string | undefined }]>([
    ['activos', { activo: true, estado_existencias: undefined }],
    // Los tres estados de existencias ya implican un producto activo (services/reorden).
    ['AGOTADO', { activo: undefined, estado_existencias: 'AGOTADO' }],
    ['REABASTECER', { activo: undefined, estado_existencias: 'REABASTECER' }],
    ['DISPONIBLE', { activo: undefined, estado_existencias: 'DISPONIBLE' }],
    ['inactivos', { activo: false, estado_existencias: undefined }],
    ['todos', { activo: undefined, estado_existencias: undefined }],
  ])('vista %s', (vista, esperado) => {
    expect(aConsulta({ ...FILTROS_VACIOS, vista })).toMatchObject(esperado)
  })

  it('combina todos los filtros con los nombres del backend', () => {
    expect(
      aConsulta({
        busqueda: ' cemento ',
        categoria: '3',
        proveedor: '7',
        vista: 'AGOTADO',
        orden: { campo: 'punto_reorden', descendente: true },
        pagina: 2,
        porPagina: 50,
      }),
    ).toEqual({
      busqueda: 'cemento',
      categoria_id: 3,
      proveedor_id: 7,
      activo: undefined,
      estado_existencias: 'AGOTADO',
      orden: '-punto_reorden',
      pagina: 2,
      por_pagina: 50,
    })
  })

  it('omite los filtros vacíos', () => {
    expect(aConsulta(FILTROS_VACIOS)).toEqual({
      busqueda: undefined,
      categoria_id: undefined,
      proveedor_id: undefined,
      activo: true,
      estado_existencias: undefined,
      orden: undefined,
      pagina: 1,
      por_pagina: 20,
    })
  })
})
