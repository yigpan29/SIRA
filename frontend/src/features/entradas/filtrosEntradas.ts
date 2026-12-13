import type { FiltrosEntradas } from '../../api/entradas'
import type { OrdenTabla } from '../../components/ui/Tabla'
import { leerOrden, leerPagina, leerPorPagina, textoOrden } from '../../lib/ordenListado'
import type { EstadoEntrada } from '../../types/entradas'

/** Búsqueda, vista por estado, orden y página del listado de entradas, en la URL. */
export type VistaEntradas = 'pendientes' | 'sin_procesar' | 'historial'

export const CAMPOS_ORDEN_ENTRADAS = ['fecha'] as const

/** Sin `orden` en la URL, la API devuelve la entrada más reciente primero. */
export const ORDEN_ENTRADAS_POR_DEFECTO: OrdenTabla = { campo: 'fecha', descendente: true }

/**
 * Qué estado consulta cada vista. El historial son solo las confirmadas: una carga hecha
 * por error no debe quedarse en él, y las canceladas no se listan.
 */
const ESTADO_DE_VISTA: Record<VistaEntradas, EstadoEntrada> = {
  pendientes: 'PENDIENTE_REVISION',
  sin_procesar: 'BORRADOR',
  historial: 'CONFIRMADA',
}

export interface FiltrosUrlEntradas {
  busqueda: string
  vista: VistaEntradas
  orden: OrdenTabla | null
  pagina: number
  porPagina: number
}

export const FILTROS_ENTRADAS_VACIOS: FiltrosUrlEntradas = {
  busqueda: '',
  vista: 'pendientes',
  orden: null,
  pagina: 1,
  porPagina: 20,
}

export function leerFiltrosEntradas(parametros: URLSearchParams): FiltrosUrlEntradas {
  const estado = parametros.get('estado')
  return {
    busqueda: (parametros.get('busqueda') ?? '').trim(),
    vista: estado === 'sin_procesar' || estado === 'historial' ? estado : 'pendientes',
    orden: leerOrden(parametros.get('orden'), CAMPOS_ORDEN_ENTRADAS),
    pagina: leerPagina(parametros.get('pagina')),
    porPagina: leerPorPagina(parametros.get('por_pagina')),
  }
}

export function escribirFiltrosEntradas(filtros: FiltrosUrlEntradas): URLSearchParams {
  const parametros = new URLSearchParams()
  if (filtros.busqueda.trim()) parametros.set('busqueda', filtros.busqueda.trim())
  if (filtros.vista !== 'pendientes') parametros.set('estado', filtros.vista)
  const orden = textoOrden(filtros.orden)
  if (orden) parametros.set('orden', orden)
  if (filtros.porPagina !== FILTROS_ENTRADAS_VACIOS.porPagina) {
    parametros.set('por_pagina', String(filtros.porPagina))
  }
  if (filtros.pagina > 1) parametros.set('pagina', String(filtros.pagina))
  return parametros
}

export function consultaEntradas(filtros: FiltrosUrlEntradas): FiltrosEntradas {
  return {
    busqueda: filtros.busqueda || undefined,
    estado: ESTADO_DE_VISTA[filtros.vista],
    orden: textoOrden(filtros.orden),
    pagina: filtros.pagina,
    por_pagina: filtros.porPagina,
  }
}
