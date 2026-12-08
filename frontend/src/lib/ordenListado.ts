import type { OrdenTabla } from '../components/ui/Tabla'

/**
 * Orden y tamaño de página de un listado, guardados en la URL como los entiende la API:
 * `orden=existencias` (ascendente) u `orden=-existencias` (descendente).
 */
/** Filas por página que se ofrecen en los listados; la primera es la de la API por defecto. */
export const FILAS_POR_PAGINA = [20, 50, 100] as const

export function leerOrden(valor: string | null, campos: readonly string[]): OrdenTabla | null {
  if (!valor) return null
  const descendente = valor.startsWith('-')
  const campo = descendente ? valor.slice(1) : valor
  return campos.includes(campo) ? { campo, descendente } : null
}

export function textoOrden(orden: OrdenTabla | null): string | undefined {
  if (!orden) return undefined
  return orden.descendente ? `-${orden.campo}` : orden.campo
}

/**
 * Al pulsar un encabezado: la misma columna invierte el sentido; otra columna empieza
 * ascendente. Dos estados, sin un tercero oculto que "quite" el orden.
 */
export function siguienteOrden(actual: OrdenTabla, campo: string): OrdenTabla {
  return actual.campo === campo ? { campo, descendente: !actual.descendente } : { campo, descendente: false }
}

export function leerPorPagina(valor: string | null): number {
  const numero = Number(valor)
  return (FILAS_POR_PAGINA as readonly number[]).includes(numero) ? numero : FILAS_POR_PAGINA[0]
}

export function leerPagina(valor: string | null): number {
  const numero = Number.parseInt(valor ?? '1', 10)
  return Number.isFinite(numero) && numero > 1 ? numero : 1
}
