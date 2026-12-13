// Facturas registradas (issue 06, specs/api.md).
import type { FacturaDetalle, FacturaResumen, OrdenFacturas } from '../types/facturas'
import type { EstadoFactura } from '../types/facturas'
import type { Pagina } from '../types/inventario'
import { obtenerJson, PREFIJO_API } from './cliente'
import { consulta } from './inventario'

const RUTA = '/facturas'

export interface FiltrosFacturas {
  busqueda?: string
  proveedor_id?: number
  producto_id?: number
  desde?: string
  hasta?: string
  estado?: EstadoFactura
  orden?: OrdenFacturas
  pagina?: number
  por_pagina?: number
}

export function listarFacturas(
  filtros: FiltrosFacturas,
  senal?: AbortSignal,
): Promise<Pagina<FacturaResumen>> {
  return obtenerJson<Pagina<FacturaResumen>>(`${RUTA}${consulta({ ...filtros })}`, { senal })
}

export function consultarFactura(id: number, senal?: AbortSignal): Promise<FacturaDetalle> {
  return obtenerJson<FacturaDetalle>(`${RUTA}/${id}`, { senal })
}

/**
 * URL del documento original. Va al backend con la cookie de sesión: el archivo no está
 * en ninguna ruta pública (RNF-04, CP-18).
 */
export function urlDocumentoFactura(id: number, descargar = false): string {
  return `${PREFIJO_API}${RUTA}/${id}/archivo${descargar ? '?descargar=1' : ''}`
}
