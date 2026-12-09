// Entradas de inventario leídas con IA (issue 05, specs/api.md).
import type {
  ConteoEstadoEntrada,
  EntradaDetalle,
  EntradaResumen,
  EstadoEntrada,
  Pagina,
} from '../types/entradas'
import { enviar, enviarArchivo, obtenerJson, PREFIJO_API } from './cliente'
import { consulta } from './inventario'

const RUTA = '/entradas'

export interface FiltrosEntradas {
  estado?: EstadoEntrada
  proveedor_id?: number
  busqueda?: string
  orden?: string
  pagina?: number
  por_pagina?: number
}

export function listarEntradas(
  filtros: FiltrosEntradas,
  senal?: AbortSignal,
): Promise<Pagina<EntradaResumen>> {
  return obtenerJson<Pagina<EntradaResumen>>(`${RUTA}${consulta({ ...filtros })}`, { senal })
}

export function contarEntradasPorEstado(senal?: AbortSignal): Promise<ConteoEstadoEntrada[]> {
  return obtenerJson<ConteoEstadoEntrada[]>(`${RUTA}/conteos`, { senal })
}

export function consultarEntrada(id: number, senal?: AbortSignal): Promise<EntradaDetalle> {
  return obtenerJson<EntradaDetalle>(`${RUTA}/${id}`, { senal })
}

/** Carga la factura y abre el borrador. No dispara la lectura con IA (RNF-13). */
export function cargarFactura(archivo: File, senal?: AbortSignal): Promise<EntradaDetalle> {
  return enviarArchivo<EntradaDetalle>(RUTA, 'archivo', archivo, { senal })
}

export function sustituirArchivo(id: number, archivo: File): Promise<EntradaDetalle> {
  return enviarArchivo<EntradaDetalle>(`${RUTA}/${id}/archivo`, 'archivo', archivo)
}

/** Pide la lectura con IA. `forzar` vuelve a leer una factura ya procesada (RNF-13). */
export function procesarFactura(id: number, forzar = false): Promise<EntradaDetalle> {
  return enviar<EntradaDetalle>('POST', `${RUTA}/${id}/procesar${consulta({ forzar })}`)
}

/**
 * URL del documento original. Va al backend con la cookie de sesión: el archivo no está
 * en ninguna ruta pública (RNF-04, CP-18).
 */
export function urlDocumento(id: number, descargar = false): string {
  return `${PREFIJO_API}${RUTA}/${id}/archivo${descargar ? '?descargar=1' : ''}`
}
