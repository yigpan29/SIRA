import type { FiltrosProductos } from '../../api/inventario'
import type { EstadoExistencias } from '../../types/inventario'

/**
 * Filtros del listado de productos (RF-16) guardados en la URL, para que se puedan enlazar:
 * Proveedores abre `/productos?proveedor=7&estado=todos` (PRD §5.4, CP-17), y el dashboard
 * de la issue 08 podrá abrir `/productos?existencias=AGOTADO`.
 */
export type FiltroEstadoRegistro = 'activos' | 'inactivos' | 'todos'

export interface FiltrosUrlProductos {
  busqueda: string
  categoria: string
  proveedor: string
  estado: FiltroEstadoRegistro
  existencias: EstadoExistencias | ''
  pagina: number
}

const ESTADOS_EXISTENCIAS: readonly EstadoExistencias[] = ['AGOTADO', 'REABASTECER', 'DISPONIBLE', 'INACTIVO']

export const FILTROS_VACIOS: FiltrosUrlProductos = {
  busqueda: '',
  categoria: '',
  proveedor: '',
  estado: 'activos',
  existencias: '',
  pagina: 1,
}

const esId = (valor: string | null): valor is string => valor !== null && /^\d+$/.test(valor)

export function leerFiltros(parametros: URLSearchParams): FiltrosUrlProductos {
  const estado = parametros.get('estado')
  const existencias = parametros.get('existencias')
  const pagina = Number.parseInt(parametros.get('pagina') ?? '1', 10)
  return {
    busqueda: parametros.get('busqueda') ?? '',
    categoria: esId(parametros.get('categoria')) ? parametros.get('categoria')! : '',
    proveedor: esId(parametros.get('proveedor')) ? parametros.get('proveedor')! : '',
    estado: estado === 'inactivos' || estado === 'todos' ? estado : 'activos',
    existencias: ESTADOS_EXISTENCIAS.includes(existencias as EstadoExistencias)
      ? (existencias as EstadoExistencias)
      : '',
    pagina: Number.isFinite(pagina) && pagina > 1 ? pagina : 1,
  }
}

export function escribirFiltros(filtros: FiltrosUrlProductos): URLSearchParams {
  const parametros = new URLSearchParams()
  if (filtros.busqueda.trim()) parametros.set('busqueda', filtros.busqueda.trim())
  if (filtros.categoria) parametros.set('categoria', filtros.categoria)
  if (filtros.proveedor) parametros.set('proveedor', filtros.proveedor)
  if (filtros.estado !== 'activos') parametros.set('estado', filtros.estado)
  if (filtros.existencias) parametros.set('existencias', filtros.existencias)
  if (filtros.pagina > 1) parametros.set('pagina', String(filtros.pagina))
  return parametros
}

/** Filtros de la URL → parámetros de `GET /productos`. Todos se combinan (AND). */
export function aConsulta(filtros: FiltrosUrlProductos): FiltrosProductos {
  return {
    busqueda: filtros.busqueda.trim() || undefined,
    categoria_id: filtros.categoria ? Number(filtros.categoria) : undefined,
    proveedor_id: filtros.proveedor ? Number(filtros.proveedor) : undefined,
    activo: filtros.estado === 'todos' ? undefined : filtros.estado === 'activos',
    estado_existencias: filtros.existencias || undefined,
    pagina: filtros.pagina,
  }
}

export function hayFiltros(filtros: FiltrosUrlProductos): boolean {
  const { pagina: _pagina, ...resto } = filtros
  const { pagina: _vacia, ...vacios } = FILTROS_VACIOS
  return JSON.stringify(resto) !== JSON.stringify(vacios)
}
