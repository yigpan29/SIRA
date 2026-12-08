import { ErrorApi } from '../api/cliente'

/**
 * Errores de un 422 del backend agrupados por campo (`{campo: mensaje}`), para mostrarlos
 * junto al control. La validación del frontend se adelanta, pero el backend es la autoridad
 * (AGENTS §6): lo que él rechace también se ve junto al campo.
 */
export function erroresPorCampo(error: unknown): Record<string, string> {
  if (!(error instanceof ErrorApi)) return {}
  const resultado: Record<string, string> = {}
  for (const { campo, mensaje } of error.errores) {
    resultado[campo] ??= mensaje
  }
  return resultado
}

/** Mensaje general de un error de la API (ya viene en español), o uno genérico. */
export function mensajeDeError(error: unknown, generico = 'No se pudo completar la operación.'): string {
  return error instanceof Error && error.message ? error.message : generico
}

/** Texto opcional de un formulario → null si quedó vacío (el backend distingue null de ""). */
export function textoOpcional(valor: string): string | null {
  const recortado = valor.trim()
  return recortado === '' ? null : recortado
}
