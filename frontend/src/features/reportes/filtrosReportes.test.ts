import { describe, expect, it } from 'vitest'
import {
  escribirFiltrosReportes,
  FILTROS_REPORTES_VACIOS,
  hayFiltrosReportes,
  leerFiltrosReportes,
  limpiarFiltros,
} from './filtrosReportes'

const leer = (consulta: string) => leerFiltrosReportes(new URLSearchParams(consulta))
const escribir = (consulta: string) =>
  escribirFiltrosReportes(leer(consulta)).toString()

describe('filtros de los reportes en la URL', () => {
  it('sin parámetros abre el reporte de inventario sin filtros', () => {
    expect(leer('')).toEqual(FILTROS_REPORTES_VACIOS)
    expect(hayFiltrosReportes(leer(''))).toBe(false)
  })

  it('lee el tipo de reporte y descarta uno inventado', () => {
    expect(leer('tipo=variaciones').tipo).toBe('variaciones')
    expect(leer('tipo=proveedores').tipo).toBe('inventario')
  })

  it('conserva estado y origen solo en el reporte de entradas', () => {
    expect(escribir('tipo=entradas&estado=CANCELADA&origen=MANUAL&orden=-fecha')).toBe('tipo=entradas&estado=CANCELADA&origen=MANUAL&orden=-fecha')
    expect(escribir('tipo=facturas&estado=CANCELADA&origen=MANUAL')).toBe('tipo=facturas')
    expect(leer('tipo=entradas&estado=INVALIDO&origen=INVALIDO').estadoEntrada).toBe('')
    expect(leer('tipo=entradas&estado=INVALIDO&origen=INVALIDO').origenEntrada).toBe('')
  })

  it('descarta identificadores, fechas y estados que no son válidos', () => {
    const filtros = leer('categoria=abc&proveedor=-1&desde=ayer&existencias=LLENO&tipo_costo=REGALO')
    expect(filtros.categoria).toBe('')
    expect(filtros.proveedor).toBe('')
    expect(filtros.desde).toBe('')
    expect(filtros.estadoExistencias).toBe('')
    expect(filtros.tipoCosto).toBe('')
  })

  it('cada reporte solo escribe sus propios parámetros', () => {
    // El período y el tipo de costo no significan nada en el inventario.
    expect(escribir('categoria=3&desde=2026-12-01&tipo_costo=NORMAL')).toBe('categoria=3')
    // La categoría no es un filtro del reporte de facturas.
    expect(escribir('tipo=facturas&categoria=3&desde=2026-12-01')).toBe(
      'tipo=facturas&desde=2026-12-01',
    )
    expect(escribir('tipo=variaciones&producto=5&tipo_costo=PROMOCIONAL')).toBe(
      'tipo=variaciones&producto=5&tipo_costo=PROMOCIONAL',
    )
  })

  it('el orden solo se conserva si el reporte ordena por ese campo', () => {
    expect(leer('orden=-existencias').orden).toEqual({ campo: 'existencias', descendente: true })
    // El reporte de facturas no ordena por existencias; las variaciones no ordenan.
    expect(leer('tipo=facturas&orden=-existencias').orden).toBeNull()
    expect(leer('tipo=variaciones&orden=-fecha').orden).toBeNull()
  })

  it('reconoce que hay algo que limpiar en el reporte que se está viendo', () => {
    expect(hayFiltrosReportes(leer('existencias=AGOTADO'))).toBe(true)
    expect(hayFiltrosReportes(leer('tipo=facturas&desde=2026-12-01'))).toBe(true)
    expect(hayFiltrosReportes(leer('tipo=variaciones&tipo_costo=PROMOCIONAL'))).toBe(true)
    // El tipo de reporte no es un filtro: cambiar de pestaña no es "filtrar".
    expect(hayFiltrosReportes(leer('tipo=facturas'))).toBe(false)
  })

  it('limpiar conserva el reporte y las filas por página, y nada más', () => {
    const filtros = leer('tipo=facturas&proveedor=7&desde=2026-12-01&por_pagina=50&pagina=3')
    expect(limpiarFiltros(filtros)).toEqual({
      ...FILTROS_REPORTES_VACIOS,
      tipo: 'facturas',
      porPagina: 50,
    })
  })
})
