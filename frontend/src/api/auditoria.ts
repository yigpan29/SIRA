// Registro de auditoría (issue 09, specs/api.md). Solo lectura: GET y nada más.
import type { EventoAuditoria, EventoAuditoriaDetalle, OrdenAuditoria } from '../types/auditoria'
import type { Pagina } from '../types/inventario'
import { obtenerJson } from './cliente'
import { consulta } from './inventario'

const RUTA = '/auditoria'

export interface FiltrosAuditoria {
  /** Instantes con zona horaria; el rango es semiabierto (`desde <= fecha < hasta`). */
  desde?: string
  hasta?: string
  entidad?: string
  entidad_id?: number
  accion?: string
  busqueda?: string
  orden?: OrdenAuditoria
  pagina?: number
  por_pagina?: number
}

export function listarEventos(
  filtros: FiltrosAuditoria,
  senal?: AbortSignal,
): Promise<Pagina<EventoAuditoria>> {
  return obtenerJson<Pagina<EventoAuditoria>>(`${RUTA}${consulta({ ...filtros })}`, { senal })
}

export function consultarEvento(
  id: number,
  senal?: AbortSignal,
): Promise<EventoAuditoriaDetalle> {
  return obtenerJson<EventoAuditoriaDetalle>(`${RUTA}/${id}`, { senal })
}
