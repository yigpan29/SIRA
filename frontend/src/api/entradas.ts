// Entradas de inventario leídas con IA (issue 05, specs/api.md).
import type {
  CambiosEntrada,
  CambiosLinea,
  ConteoEstadoEntrada,
  EntradaDetalle,
  EntradaManualNueva,
  EntradaResumen,
  EstadoEntrada,
  LineaNueva,
  Pagina,
  ResultadoConfirmacion,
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
/**
 * Si el mismo archivo ya está en otra entrada, el backend responde 409 sin crear nada;
 * `permitirRepetido` lo carga de todos modos, cuando la persona lo ha confirmado (RF-25).
 */
export function cargarFactura(archivo: File, permitirRepetido = false): Promise<EntradaDetalle> {
  const extra = consulta({ permitir_repetido: permitirRepetido || undefined })
  return enviarArchivo<EntradaDetalle>(`${RUTA}${extra}`, 'archivo', archivo)
}

export function sustituirArchivo(
  id: number,
  archivo: File,
  permitirRepetido = false,
): Promise<EntradaDetalle> {
  const extra = consulta({ permitir_repetido: permitirRepetido || undefined })
  return enviarArchivo<EntradaDetalle>(`${RUTA}/${id}/archivo${extra}`, 'archivo', archivo)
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

// --- Revisión, confirmación y cancelación (issue 06, RF-28 a RF-34) ------------------

/** Abre una entrada escrita a mano, sin IA (RF-31). */
export function crearEntradaManual(datos: EntradaManualNueva): Promise<EntradaDetalle> {
  return enviar<EntradaDetalle>('POST', `${RUTA}/manual`, { cuerpo: datos })
}

/** Corrige los datos generales y los de la factura (RF-28). Parcial: solo lo enviado. */
export function corregirEntrada(id: number, cambios: CambiosEntrada): Promise<EntradaDetalle> {
  return enviar<EntradaDetalle>('PATCH', `${RUTA}/${id}`, { cuerpo: cambios })
}

export function agregarLinea(id: number, datos: LineaNueva): Promise<EntradaDetalle> {
  return enviar<EntradaDetalle>('POST', `${RUTA}/${id}/lineas`, { cuerpo: datos })
}

/** Código interno que recibiría el producto propuesto para la línea. No lo reserva. */
export function consultarCodigoPrevisto(
  id: number,
  lineaId: number,
  datos: { categoria_id?: number; codigo_proveedor?: string },
  senal?: AbortSignal,
): Promise<{ codigo: string }> {
  return obtenerJson(`${RUTA}/${id}/lineas/${lineaId}/codigo-previsto${consulta(datos)}`, { senal })
}

/** Corrige una línea: producto, cantidad, factor, costo o si se incluye (RF-28, RF-30). */
export function corregirLinea(
  id: number,
  lineaId: number,
  cambios: CambiosLinea,
): Promise<EntradaDetalle> {
  return enviar<EntradaDetalle>('PATCH', `${RUTA}/${id}/lineas/${lineaId}`, { cuerpo: cambios })
}

/** Borra una línea escrita a mano. Una línea leída de la factura se excluye (RF-30). */
export function borrarLinea(id: number, lineaId: number): Promise<EntradaDetalle> {
  return enviar<EntradaDetalle>('DELETE', `${RUTA}/${id}/lineas/${lineaId}`)
}

/**
 * Confirma la entrada: mueve existencias y registra costos en una sola transacción
 * (RF-33, RN-07). Reintentarla no vuelve a sumar nada.
 */
export function confirmarEntrada(id: number): Promise<ResultadoConfirmacion> {
  return enviar<ResultadoConfirmacion>('POST', `${RUTA}/${id}/confirmar`)
}

/** Deja de mostrar una anotación de la lectura ya atendida. */
export function descartarAnotacion(id: number, mensaje: string): Promise<EntradaDetalle> {
  return enviar<EntradaDetalle>('POST', `${RUTA}/${id}/anotaciones/descartar`, { cuerpo: { mensaje } })
}

/** Cancela un borrador sin tocar inventario ni costos (RF-34). */
export function cancelarEntrada(id: number, motivo?: string): Promise<EntradaDetalle> {
  return enviar<EntradaDetalle>('POST', `${RUTA}/${id}/cancelar`, {
    cuerpo: motivo ? { motivo } : {},
  })
}
