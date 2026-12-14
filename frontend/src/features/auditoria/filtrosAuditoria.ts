import type { FiltrosAuditoria } from '../../api/auditoria'
import type { OrdenTabla } from '../../components/ui/Tabla'
import { finDelDiaLocal, inicioDelDiaLocal } from '../../lib/fechas'
import { leerOrden, leerPagina, leerPorPagina, textoOrden } from '../../lib/ordenListado'
import type { AccionAuditada, EntidadAuditada, OrdenAuditoria } from '../../types/auditoria'
import { ACCIONES_AUDITADAS, ENTIDADES_AUDITADAS } from './presentacionAuditoria'

/**
 * Filtros del registro de auditoría (RF-51), guardados en la URL: una consulta —el rastro
 * de un producto, las salidas de un día— se puede guardar, compartir y recorrer con el
 * botón Atrás del navegador.
 */

export const CAMPOS_ORDEN_AUDITORIA = ['fecha'] as const

/** Sin `orden` en la URL, la API devuelve el evento más reciente primero. */
export const ORDEN_AUDITORIA_POR_DEFECTO: OrdenTabla = { campo: 'fecha', descendente: true }

const PATRON_FECHA = /^\d{4}-\d{2}-\d{2}$/

export interface FiltrosUrlAuditoria {
  busqueda: string
  entidad: EntidadAuditada | null
  entidadId: number | null
  accion: AccionAuditada | null
  /** Días elegidos en la interfaz; a la API viajan como instantes (AGENTS §9). */
  desde: string
  hasta: string
  orden: OrdenTabla | null
  pagina: number
  porPagina: number
}

export const FILTROS_AUDITORIA_VACIOS: FiltrosUrlAuditoria = {
  busqueda: '',
  entidad: null,
  entidadId: null,
  accion: null,
  desde: '',
  hasta: '',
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

export function leerFiltrosAuditoria(parametros: URLSearchParams): FiltrosUrlAuditoria {
  const entidad = parametros.get('entidad') as EntidadAuditada | null
  const accion = parametros.get('accion') as AccionAuditada | null
  return {
    busqueda: (parametros.get('busqueda') ?? '').trim(),
    entidad: entidad && ENTIDADES_AUDITADAS.includes(entidad) ? entidad : null,
    entidadId: leerId(parametros.get('entidad_id')),
    accion: accion && ACCIONES_AUDITADAS.includes(accion) ? accion : null,
    desde: leerFecha(parametros.get('desde')),
    hasta: leerFecha(parametros.get('hasta')),
    orden: leerOrden(parametros.get('orden'), CAMPOS_ORDEN_AUDITORIA),
    pagina: leerPagina(parametros.get('pagina')),
    porPagina: leerPorPagina(parametros.get('por_pagina')),
  }
}

export function escribirFiltrosAuditoria(filtros: FiltrosUrlAuditoria): URLSearchParams {
  const parametros = new URLSearchParams()
  if (filtros.busqueda.trim()) parametros.set('busqueda', filtros.busqueda.trim())
  if (filtros.entidad) parametros.set('entidad', filtros.entidad)
  if (filtros.entidadId) parametros.set('entidad_id', String(filtros.entidadId))
  if (filtros.accion) parametros.set('accion', filtros.accion)
  if (filtros.desde) parametros.set('desde', filtros.desde)
  if (filtros.hasta) parametros.set('hasta', filtros.hasta)
  const orden = textoOrden(filtros.orden)
  if (orden) parametros.set('orden', orden)
  if (filtros.porPagina !== FILTROS_AUDITORIA_VACIOS.porPagina) {
    parametros.set('por_pagina', String(filtros.porPagina))
  }
  if (filtros.pagina > 1) parametros.set('pagina', String(filtros.pagina))
  return parametros
}

/**
 * Filtros tal como los espera la API: los días elegidos se convierten en el instante en
 * que empiezan y en que terminan en la zona local, porque `auditoria.fecha` es
 * `timestamptz` y el rango es semiabierto (`desde <= fecha < hasta`).
 */
export function consultaAuditoria(filtros: FiltrosUrlAuditoria): FiltrosAuditoria {
  return {
    busqueda: filtros.busqueda || undefined,
    entidad: filtros.entidad ?? undefined,
    entidad_id: filtros.entidadId ?? undefined,
    accion: filtros.accion ?? undefined,
    desde: filtros.desde ? inicioDelDiaLocal(filtros.desde) : undefined,
    hasta: filtros.hasta ? finDelDiaLocal(filtros.hasta) : undefined,
    orden: (textoOrden(filtros.orden) as OrdenAuditoria | undefined) ?? undefined,
    pagina: filtros.pagina,
    por_pagina: filtros.porPagina,
  }
}

/** ¿Hay algún filtro puesto, aparte del orden y la página? */
export function hayFiltrosAuditoria(filtros: FiltrosUrlAuditoria): boolean {
  return Boolean(
    filtros.busqueda || filtros.entidad || filtros.entidadId || filtros.accion || filtros.desde || filtros.hasta,
  )
}
