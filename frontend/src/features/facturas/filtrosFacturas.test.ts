import { describe, expect, it } from 'vitest'
import {
  consultaFacturas,
  escribirFiltrosFacturas,
  FILTROS_FACTURAS_VACIOS,
  hayFiltrosFacturas,
  leerFiltrosFacturas,
} from './filtrosFacturas'

const leer = (consulta: string) => leerFiltrosFacturas(new URLSearchParams(consulta))

describe('Filtros del listado de facturas', () => {
  it('sin parámetros no hay ningún filtro puesto', () => {
    expect(leer('')).toEqual(FILTROS_FACTURAS_VACIOS)
    expect(hayFiltrosFacturas(leer(''))).toBe(false)
  })

  it('lee búsqueda, proveedor, producto, fechas, estado, orden y página', () => {
    const filtros = leer(
      'busqueda=A-001&proveedor_id=3&producto_id=7&desde=2026-11-01&hasta=2026-11-30&estado=CANCELADA&orden=-total&pagina=2&por_pagina=50',
    )

    expect(filtros).toEqual({
      busqueda: 'A-001',
      proveedorId: 3,
      productoId: 7,
      desde: '2026-11-01',
      hasta: '2026-11-30',
      estado: 'CANCELADA',
      orden: { campo: 'total', descendente: true },
      pagina: 2,
      porPagina: 50,
    })
    expect(hayFiltrosFacturas(filtros)).toBe(true)
  })

  it('descarta valores que la API no entendería', () => {
    // Una fecha a medio escribir o un id inventado no se reenvían al backend.
    const filtros = leer('desde=2026-11&hasta=ayer&proveedor_id=0&producto_id=abc&estado=BORRADOR&orden=proveedor')

    expect(filtros.desde).toBe('')
    expect(filtros.hasta).toBe('')
    expect(filtros.proveedorId).toBeNull()
    expect(filtros.productoId).toBeNull()
    // BORRADOR no es un estado de este listado: los borradores viven en Entradas.
    expect(filtros.estado).toBeNull()
    expect(filtros.orden).toBeNull()
  })

  it('escribe en la URL solo lo que no es el valor por defecto', () => {
    expect(escribirFiltrosFacturas(FILTROS_FACTURAS_VACIOS).toString()).toBe('')

    const consulta = escribirFiltrosFacturas({
      ...FILTROS_FACTURAS_VACIOS,
      busqueda: '  A-001  ',
      proveedorId: 3,
      desde: '2026-11-01',
      estado: 'CONFIRMADA',
      pagina: 3,
    })

    expect(Object.fromEntries(consulta)).toEqual({
      busqueda: 'A-001',
      proveedor_id: '3',
      desde: '2026-11-01',
      estado: 'CONFIRMADA',
      pagina: '3',
    })
  })

  it('traduce los filtros a la consulta de la API, omitiendo los vacíos', () => {
    expect(consultaFacturas(leer(''))).toEqual({
      busqueda: undefined,
      proveedor_id: undefined,
      producto_id: undefined,
      desde: undefined,
      hasta: undefined,
      estado: undefined,
      orden: undefined,
      pagina: 1,
      por_pagina: 20,
    })
    expect(consultaFacturas(leer('producto_id=7&orden=fecha'))).toMatchObject({
      producto_id: 7,
      orden: 'fecha',
    })
  })

  it('ida y vuelta por la URL deja los mismos filtros', () => {
    const consulta = 'busqueda=A-001&proveedor_id=3&desde=2026-11-01&estado=REVERTIDA&orden=numero&pagina=4'
    expect(escribirFiltrosFacturas(leer(consulta)).toString()).toBe(consulta)
  })
})
