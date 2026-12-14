// Dashboard, alertas y los tres reportes (issue 08, specs/api.md).
//
// Los reportes no tienen endpoints propios de datos: son las consultas de Productos,
// Facturas y Costos con los filtros del PRD §5.9, así que reutilizan sus tipos. Si un día
// mostraran algo distinto de su módulo, sería un error, no una función nueva.

import type { Alertas } from '../types/alertas'
import type { Dashboard } from '../types/dashboard'
import type { EstadoFactura, FacturaResumen, OrdenFacturas } from '../types/facturas'
import type { TipoCosto } from '../types/entradas'
import type {
  EstadoExistencias,
  HistorialCostos,
  Pagina,
  ProductoResumen,
} from '../types/inventario'
import { ErrorApi, obtenerArchivo, obtenerJson } from './cliente'
import { consulta } from './inventario'

export function consultarDashboard(senal?: AbortSignal): Promise<Dashboard> {
  return obtenerJson<Dashboard>('/dashboard', { senal })
}

/**
 * Alertas vigentes y su contador (RF-08). `limite` recorta la lista del panel de la
 * campana; el contador no depende de él.
 */
export function consultarAlertas(limite?: number, senal?: AbortSignal): Promise<Alertas> {
  return obtenerJson<Alertas>(`/alertas${consulta({ limite })}`, { senal })
}

// ---------- reportes (RF-45 a RF-47) ----------

export interface FiltrosReporteInventario {
  busqueda?: string
  categoria_id?: number
  proveedor_id?: number
  estado_existencias?: EstadoExistencias
  activo?: boolean
  orden?: string
  pagina?: number
  por_pagina?: number
}

export function reporteInventario(
  filtros: FiltrosReporteInventario,
  senal?: AbortSignal,
): Promise<Pagina<ProductoResumen>> {
  return obtenerJson<Pagina<ProductoResumen>>(`/reportes/inventario${consulta({ ...filtros })}`, {
    senal,
  })
}

export interface FiltrosReporteFacturas {
  busqueda?: string
  proveedor_id?: number
  producto_id?: number
  /** Fecha impresa en la factura (`AAAA-MM-DD`), inclusive. */
  desde?: string
  hasta?: string
  estado?: EstadoFactura
  orden?: OrdenFacturas
  pagina?: number
  por_pagina?: number
}

export function reporteFacturas(
  filtros: FiltrosReporteFacturas,
  senal?: AbortSignal,
): Promise<Pagina<FacturaResumen>> {
  return obtenerJson<Pagina<FacturaResumen>>(`/reportes/facturas${consulta({ ...filtros })}`, {
    senal,
  })
}

export interface FiltrosReporteVariaciones {
  producto_id?: number
  proveedor_id?: number
  tipo?: TipoCosto
  /** Instante ISO-8601 **con zona horaria**; el rango es semiabierto (AGENTS §9). */
  desde?: string
  hasta?: string
  pagina?: number
  por_pagina?: number
}

export function reporteVariaciones(
  filtros: FiltrosReporteVariaciones,
  senal?: AbortSignal,
): Promise<HistorialCostos> {
  return obtenerJson<HistorialCostos>(`/reportes/variaciones-costo${consulta({ ...filtros })}`, {
    senal,
  })
}

export type FormatoExportacion = 'pdf' | 'xlsx'

export async function exportarReporte(
  tipo: 'inventario' | 'facturas' | 'variaciones-costo',
  filtros: FiltrosReporteInventario | FiltrosReporteFacturas | FiltrosReporteVariaciones,
  formato: FormatoExportacion,
  senal?: AbortSignal,
) {
  const parametros = consulta({ ...filtros, pagina: undefined, por_pagina: undefined,
    formato, zona_horaria: Intl.DateTimeFormat().resolvedOptions().timeZone })
  const resultado = await obtenerArchivo(`/reportes/${tipo}/exportar${parametros}`, senal)
  const mime = formato === 'pdf' ? 'application/pdf' : 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
  if (resultado.archivo.type !== mime) throw new ErrorApi('El servidor no devolvió un archivo válido. Intenta exportar de nuevo.', 502)
  return { ...resultado, nombre: resultado.nombre ?? `SIRA-${tipo}.${formato}` }
}
