// Funciones por recurso de la issue 04: catálogos, proveedores y productos (specs/api.md).
import type {
  Categoria,
  Movimiento,
  MovimientoEntrada,
  Pagina,
  ProductoActualizar,
  ProductoDetalle,
  ProductoEntrada,
  ProductoResumen,
  Proveedor,
  ProveedorEntrada,
  ResultadoMovimiento,
  UnidadMedida,
  EstadoExistencias,
  HistorialCostos,
} from '../types/inventario'
import { enviar, obtenerJson } from './cliente'
import type { TipoCosto, VariacionCosto } from '../types/entradas'

type ValorParametro = string | number | boolean | null | undefined

/** "?a=1&b=x" sin los parámetros vacíos. */
export function consulta(parametros: Record<string, ValorParametro>): string {
  const busqueda = new URLSearchParams()
  for (const [clave, valor] of Object.entries(parametros)) {
    if (valor === null || valor === undefined || valor === '') continue
    busqueda.set(clave, String(valor))
  }
  const texto = busqueda.toString()
  return texto ? `?${texto}` : ''
}

// ---------- catálogos ----------

export function listarCategorias(senal?: AbortSignal): Promise<Categoria[]> {
  return obtenerJson<Categoria[]>('/categorias', { senal })
}

export function crearCategoria(nombre: string): Promise<Categoria> {
  return enviar<Categoria>('POST', '/categorias', { cuerpo: { nombre } })
}

export function actualizarCategoria(id: number, cambios: Partial<Omit<Categoria, 'id'>>): Promise<Categoria> {
  return enviar<Categoria>('PATCH', `/categorias/${id}`, { cuerpo: cambios })
}

export function listarUnidades(senal?: AbortSignal): Promise<UnidadMedida[]> {
  return obtenerJson<UnidadMedida[]>('/unidades', { senal })
}

export function crearUnidad(nombre: string, abreviatura: string): Promise<UnidadMedida> {
  return enviar<UnidadMedida>('POST', '/unidades', { cuerpo: { nombre, abreviatura } })
}

export function actualizarUnidad(id: number, cambios: Partial<Omit<UnidadMedida, 'id'>>): Promise<UnidadMedida> {
  return enviar<UnidadMedida>('PATCH', `/unidades/${id}`, { cuerpo: cambios })
}

// ---------- proveedores ----------

export interface FiltrosProveedores {
  busqueda?: string
  /** `undefined`: activos e inactivos. */
  activo?: boolean
  /** Columna de orden; con «-» delante, descendente (`nombre`, `ruc`). */
  orden?: string
  pagina?: number
  por_pagina?: number
}

export function listarProveedores(filtros: FiltrosProveedores, senal?: AbortSignal): Promise<Pagina<Proveedor>> {
  return obtenerJson<Pagina<Proveedor>>(`/proveedores${consulta({ ...filtros })}`, { senal })
}

export function crearProveedor(datos: ProveedorEntrada): Promise<Proveedor> {
  return enviar<Proveedor>('POST', '/proveedores', { cuerpo: datos })
}

export function actualizarProveedor(
  id: number,
  cambios: Partial<ProveedorEntrada> & { activo?: boolean },
): Promise<Proveedor> {
  return enviar<Proveedor>('PATCH', `/proveedores/${id}`, { cuerpo: cambios })
}

// ---------- productos ----------

export interface FiltrosProductos {
  busqueda?: string
  categoria_id?: number
  proveedor_id?: number
  activo?: boolean
  estado_existencias?: EstadoExistencias
  /** Columna de orden; con «-» delante, descendente (`codigo`, `nombre`, `estado`, `existencias`, `punto_reorden`). */
  orden?: string
  pagina?: number
  por_pagina?: number
}

export function listarProductos(filtros: FiltrosProductos, senal?: AbortSignal): Promise<Pagina<ProductoResumen>> {
  return obtenerJson<Pagina<ProductoResumen>>(`/productos${consulta({ ...filtros })}`, { senal })
}

export function consultarProducto(id: number, senal?: AbortSignal): Promise<ProductoDetalle> {
  return obtenerJson<ProductoDetalle>(`/productos/${id}`, { senal })
}

export function consultarVariacionCosto(id: number, costoNuevo: string, senal?: AbortSignal): Promise<VariacionCosto> {
  return obtenerJson<VariacionCosto>(`/productos/${id}/variacion-costo${consulta({ costo_nuevo: costoNuevo })}`, { senal })
}

export function crearProducto(datos: ProductoEntrada): Promise<ProductoDetalle> {
  return enviar<ProductoDetalle>('POST', '/productos', { cuerpo: datos })
}

export function actualizarProducto(id: number, cambios: ProductoActualizar): Promise<ProductoDetalle> {
  return enviar<ProductoDetalle>('PATCH', `/productos/${id}`, { cuerpo: cambios })
}

export function listarMovimientos(
  id: number,
  pagina: number,
  senal?: AbortSignal,
): Promise<Pagina<Movimiento>> {
  return obtenerJson<Pagina<Movimiento>>(`/productos/${id}/movimientos${consulta({ pagina })}`, { senal })
}

export function registrarMovimiento(id: number, datos: MovimientoEntrada): Promise<ResultadoMovimiento> {
  return enviar<ResultadoMovimiento>('POST', `/productos/${id}/movimientos`, { cuerpo: datos })
}

// ---------- historial de costos (RF-43, RF-44) ----------

export interface FiltrosHistorialCostos {
  /** Cadena vacía: normales y promocionales. */
  tipo?: TipoCosto | ''
  proveedor_id?: number | ''
  /** Instantes, no fechas: los calcula `lib/fechas` desde el día elegido. */
  desde?: string
  hasta?: string
  pagina?: number
  por_pagina?: number
}

export function listarHistorialCostos(
  id: number,
  filtros: FiltrosHistorialCostos,
  senal?: AbortSignal,
): Promise<HistorialCostos> {
  return obtenerJson<HistorialCostos>(`/productos/${id}/costos${consulta({ ...filtros })}`, { senal })
}
