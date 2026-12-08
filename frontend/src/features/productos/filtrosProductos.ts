import type { FiltrosProductos } from '../../api/inventario'
import type { OrdenTabla } from '../../components/ui/Tabla'
import { leerOrden, leerPagina, leerPorPagina, textoOrden } from '../../lib/ordenListado'
import type { EstadoExistencias } from '../../types/inventario'

/**
 * Filtros del listado de productos (RF-16) guardados en la URL, para que se puedan enlazar:
 * Proveedores abre `/productos?proveedor=7&estado=todos` (PRD §5.4, CP-17), y el dashboard
 * de la issue 08 podrá abrir `/productos?existencias=AGOTADO`.
 *
 * El estado del registro (activo) y el de existencias se eligen juntos en una sola "vista":
 * un producto activo está agotado, por reabastecer o disponible, y uno inactivo siempre tiene
 * el estado INACTIVO. Así se alcanzan todas las combinaciones con resultados y ninguna que
 * siempre saldría vacía (como "activos" con existencias "inactivo").
 */
export type VistaProductos = 'activos' | 'AGOTADO' | 'REABASTECER' | 'DISPONIBLE' | 'inactivos' | 'todos'

/** Columnas por las que ordena `GET /productos` (parámetro `orden`). */
export const CAMPOS_ORDEN_PRODUCTOS = ['codigo', 'nombre', 'estado', 'existencias', 'punto_reorden'] as const

/** Sin `orden` en la URL, la API ordena por nombre (con los activos primero). */
export const ORDEN_PRODUCTOS_POR_DEFECTO: OrdenTabla = { campo: 'nombre', descendente: false }

export interface FiltrosUrlProductos {
  busqueda: string
  categoria: string
  proveedor: string
  vista: VistaProductos
  orden: OrdenTabla | null
  pagina: number
  porPagina: number
}

export const FILTROS_VACIOS: FiltrosUrlProductos = {
  busqueda: '',
  categoria: '',
  proveedor: '',
  vista: 'activos',
  orden: null,
  pagina: 1,
  porPagina: 20,
}

const ESTADOS_ACTIVOS: readonly string[] = ['AGOTADO', 'REABASTECER', 'DISPONIBLE']

const esId = (valor: string | null): valor is string => valor !== null && /^\d+$/.test(valor)

/** Lee la vista de los parámetros `estado` y `existencias` (también los enlaces anteriores). */
function leerVista(parametros: URLSearchParams): VistaProductos {
  const estado = parametros.get('estado')
  const existencias = parametros.get('existencias')
  if (estado === 'inactivos' || existencias === 'INACTIVO') return 'inactivos'
  if (existencias && ESTADOS_ACTIVOS.includes(existencias)) return existencias as VistaProductos
  if (estado === 'todos') return 'todos'
  return 'activos'
}

export function leerFiltros(parametros: URLSearchParams): FiltrosUrlProductos {
  return {
    busqueda: (parametros.get('busqueda') ?? '').trim(),
    categoria: esId(parametros.get('categoria')) ? parametros.get('categoria')! : '',
    proveedor: esId(parametros.get('proveedor')) ? parametros.get('proveedor')! : '',
    vista: leerVista(parametros),
    orden: leerOrden(parametros.get('orden'), CAMPOS_ORDEN_PRODUCTOS),
    pagina: leerPagina(parametros.get('pagina')),
    porPagina: leerPorPagina(parametros.get('por_pagina')),
  }
}

export function escribirFiltros(filtros: FiltrosUrlProductos): URLSearchParams {
  const parametros = new URLSearchParams()
  if (filtros.busqueda.trim()) parametros.set('busqueda', filtros.busqueda.trim())
  if (filtros.categoria) parametros.set('categoria', filtros.categoria)
  if (filtros.proveedor) parametros.set('proveedor', filtros.proveedor)
  if (filtros.vista === 'inactivos' || filtros.vista === 'todos') parametros.set('estado', filtros.vista)
  else if (filtros.vista !== 'activos') parametros.set('existencias', filtros.vista)
  const orden = textoOrden(filtros.orden)
  if (orden) parametros.set('orden', orden)
  if (filtros.porPagina !== FILTROS_VACIOS.porPagina) parametros.set('por_pagina', String(filtros.porPagina))
  if (filtros.pagina > 1) parametros.set('pagina', String(filtros.pagina))
  return parametros
}

/** Filtros de la URL → parámetros de `GET /productos`. Todos se combinan (AND). */
export function aConsulta(filtros: FiltrosUrlProductos): FiltrosProductos {
  const { vista } = filtros
  return {
    busqueda: filtros.busqueda.trim() || undefined,
    categoria_id: filtros.categoria ? Number(filtros.categoria) : undefined,
    proveedor_id: filtros.proveedor ? Number(filtros.proveedor) : undefined,
    // Agotado, por reabastecer y disponible ya implican un producto activo (services/reorden).
    activo: vista === 'activos' ? true : vista === 'inactivos' ? false : undefined,
    estado_existencias: ESTADOS_ACTIVOS.includes(vista) ? (vista as EstadoExistencias) : undefined,
    orden: textoOrden(filtros.orden),
    pagina: filtros.pagina,
    por_pagina: filtros.porPagina,
  }
}

/** Hay algo que limpiar: búsqueda, categoría, proveedor o una vista distinta de "Activos". */
export function hayFiltros(filtros: FiltrosUrlProductos): boolean {
  return (
    filtros.busqueda !== '' || filtros.categoria !== '' || filtros.proveedor !== '' || filtros.vista !== 'activos'
  )
}
