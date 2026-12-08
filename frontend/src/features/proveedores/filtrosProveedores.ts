import type { FiltrosProveedores } from '../../api/inventario'
import type { OrdenTabla } from '../../components/ui/Tabla'
import { leerOrden, leerPagina, leerPorPagina, textoOrden } from '../../lib/ordenListado'

/** Búsqueda, vista por estado, orden y página del listado de proveedores (RF-18), en la URL. */
export type VistaProveedores = 'activos' | 'inactivos' | 'todos'

export const CAMPOS_ORDEN_PROVEEDORES = ['nombre', 'ruc'] as const

/** Sin `orden` en la URL, la API ordena por nombre (con los activos primero). */
export const ORDEN_PROVEEDORES_POR_DEFECTO: OrdenTabla = { campo: 'nombre', descendente: false }

export interface FiltrosUrlProveedores {
  busqueda: string
  vista: VistaProveedores
  orden: OrdenTabla | null
  pagina: number
  porPagina: number
}

export const FILTROS_PROVEEDORES_VACIOS: FiltrosUrlProveedores = {
  busqueda: '',
  vista: 'activos',
  orden: null,
  pagina: 1,
  porPagina: 20,
}

export function leerFiltrosProveedores(parametros: URLSearchParams): FiltrosUrlProveedores {
  const estado = parametros.get('estado')
  return {
    busqueda: (parametros.get('busqueda') ?? '').trim(),
    vista: estado === 'inactivos' || estado === 'todos' ? estado : 'activos',
    orden: leerOrden(parametros.get('orden'), CAMPOS_ORDEN_PROVEEDORES),
    pagina: leerPagina(parametros.get('pagina')),
    porPagina: leerPorPagina(parametros.get('por_pagina')),
  }
}

export function escribirFiltrosProveedores(filtros: FiltrosUrlProveedores): URLSearchParams {
  const parametros = new URLSearchParams()
  if (filtros.busqueda.trim()) parametros.set('busqueda', filtros.busqueda.trim())
  if (filtros.vista !== 'activos') parametros.set('estado', filtros.vista)
  const orden = textoOrden(filtros.orden)
  if (orden) parametros.set('orden', orden)
  if (filtros.porPagina !== FILTROS_PROVEEDORES_VACIOS.porPagina) parametros.set('por_pagina', String(filtros.porPagina))
  if (filtros.pagina > 1) parametros.set('pagina', String(filtros.pagina))
  return parametros
}

export function consultaProveedores(filtros: FiltrosUrlProveedores): FiltrosProveedores {
  return {
    busqueda: filtros.busqueda || undefined,
    activo: filtros.vista === 'todos' ? undefined : filtros.vista === 'activos',
    orden: textoOrden(filtros.orden),
    pagina: filtros.pagina,
    por_pagina: filtros.porPagina,
  }
}
