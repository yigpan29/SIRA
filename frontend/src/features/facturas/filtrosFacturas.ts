import type { FiltrosFacturas } from '../../api/facturas'
import type { OrdenTabla } from '../../components/ui/Tabla'
import { leerOrden, leerPagina, leerPorPagina, textoOrden } from '../../lib/ordenListado'
import type { EstadoFactura, OrdenFacturas } from '../../types/facturas'

/** Búsqueda, proveedor, producto, fechas, estado, orden y página, guardados en la URL. */

export const CAMPOS_ORDEN_FACTURAS = ['fecha', 'numero', 'total'] as const

/** Sin `orden` en la URL, la API devuelve la factura más reciente primero. */
export const ORDEN_FACTURAS_POR_DEFECTO: OrdenTabla = { campo: 'fecha', descendente: true }

const ESTADOS: readonly EstadoFactura[] = ['CONFIRMADA', 'CANCELADA', 'REVERTIDA']

/** Una fecha de la URL solo se acepta con el formato que entiende la API. */
const PATRON_FECHA = /^\d{4}-\d{2}-\d{2}$/

export interface FiltrosUrlFacturas {
  busqueda: string
  proveedorId: number | null
  productoId: number | null
  desde: string
  hasta: string
  estado: EstadoFactura | null
  orden: OrdenTabla | null
  pagina: number
  porPagina: number
}

export const FILTROS_FACTURAS_VACIOS: FiltrosUrlFacturas = {
  busqueda: '',
  proveedorId: null,
  productoId: null,
  desde: '',
  hasta: '',
  estado: null,
  orden: null,
  pagina: 1,
  porPagina: 20,
}

function leerId(valor: string | null): number | null {
  const numero = Number(valor)
  return Number.isInteger(numero) && numero > 0 ? numero : null
}

function leerFecha(valor: string | null): string {
  return valor && PATRON_FECHA.test(valor) ? valor : ''
}

export function leerFiltrosFacturas(parametros: URLSearchParams): FiltrosUrlFacturas {
  const estado = parametros.get('estado') as EstadoFactura | null
  return {
    busqueda: (parametros.get('busqueda') ?? '').trim(),
    proveedorId: leerId(parametros.get('proveedor_id')),
    productoId: leerId(parametros.get('producto_id')),
    desde: leerFecha(parametros.get('desde')),
    hasta: leerFecha(parametros.get('hasta')),
    estado: estado && ESTADOS.includes(estado) ? estado : null,
    orden: leerOrden(parametros.get('orden'), CAMPOS_ORDEN_FACTURAS),
    pagina: leerPagina(parametros.get('pagina')),
    porPagina: leerPorPagina(parametros.get('por_pagina')),
  }
}

export function escribirFiltrosFacturas(filtros: FiltrosUrlFacturas): URLSearchParams {
  const parametros = new URLSearchParams()
  if (filtros.busqueda.trim()) parametros.set('busqueda', filtros.busqueda.trim())
  if (filtros.proveedorId) parametros.set('proveedor_id', String(filtros.proveedorId))
  if (filtros.productoId) parametros.set('producto_id', String(filtros.productoId))
  if (filtros.desde) parametros.set('desde', filtros.desde)
  if (filtros.hasta) parametros.set('hasta', filtros.hasta)
  if (filtros.estado) parametros.set('estado', filtros.estado)
  const orden = textoOrden(filtros.orden)
  if (orden) parametros.set('orden', orden)
  if (filtros.porPagina !== FILTROS_FACTURAS_VACIOS.porPagina) {
    parametros.set('por_pagina', String(filtros.porPagina))
  }
  if (filtros.pagina > 1) parametros.set('pagina', String(filtros.pagina))
  return parametros
}

export function consultaFacturas(filtros: FiltrosUrlFacturas): FiltrosFacturas {
  return {
    busqueda: filtros.busqueda || undefined,
    proveedor_id: filtros.proveedorId ?? undefined,
    producto_id: filtros.productoId ?? undefined,
    desde: filtros.desde || undefined,
    hasta: filtros.hasta || undefined,
    estado: filtros.estado ?? undefined,
    orden: textoOrden(filtros.orden) as OrdenFacturas | undefined,
    pagina: filtros.pagina,
    por_pagina: filtros.porPagina,
  }
}

/** ¿Hay algún filtro puesto, aparte del orden y la página? */
export function hayFiltrosFacturas(filtros: FiltrosUrlFacturas): boolean {
  return Boolean(
    filtros.busqueda ||
      filtros.proveedorId ||
      filtros.productoId ||
      filtros.desde ||
      filtros.hasta ||
      filtros.estado,
  )
}
