// Reflejo de los esquemas Pydantic de la issue 04 (backend/app/schemas: comunes, catalogos,
// proveedores, productos). Si cambia el contrato, cambian ambos en el mismo PR (AGENTS §9).
//
// Las cantidades, costos y factores llegan como TEXTO decimal con escala fija ("21.0000"),
// nunca como número JSON: así no pasan por coma flotante (RN-18). Ver `lib/cantidades.ts`.

import type { ProductoCandidato, TipoCosto, VariacionCosto } from './entradas'

/** Texto decimal tal como lo envía el backend, p. ej. "21.0000". */
export type TextoDecimal = string

/** Colección paginada (`Pagina[T]`). */
export interface Pagina<T> {
  elementos: T[]
  total: number
  pagina: number
  por_pagina: number
  total_paginas: number
}

// ---------- catálogos (RF-10) ----------

export interface Categoria {
  id: number
  nombre: string
  activo: boolean
}

export interface UnidadMedida {
  id: number
  nombre: string
  abreviatura: string
  activo: boolean
}

// ---------- proveedores (RF-17, RF-18) ----------

export interface Proveedor {
  id: number
  nombre_comercial: string
  ruc: string | null
  telefono: string | null
  correo: string | null
  direccion: string | null
  activo: boolean
}

export interface ProveedorBreve {
  id: number
  nombre_comercial: string
  activo: boolean
}

/** Cuerpo de POST /proveedores; en PATCH, todos opcionales y `activo` además. */
export interface ProveedorEntrada {
  nombre_comercial: string
  ruc: string | null
  telefono: string | null
  correo: string | null
  direccion: string | null
}

// ---------- productos (RF-09 a RF-16) ----------

/** Estado calculado por el backend (`services/reorden`). El frontend no replica el umbral (RN-25). */
export type EstadoExistencias = 'AGOTADO' | 'REABASTECER' | 'DISPONIBLE' | 'INACTIVO'

export interface CodigoProveedorSalida {
  proveedor: ProveedorBreve
  codigo: string
  factor_conversion: TextoDecimal | null
}

export interface ProductoResumen {
  id: number
  codigo_interno: string
  nombre: string
  categoria: Categoria | null
  unidad_base: UnidadMedida
  existencias: TextoDecimal
  punto_reorden: TextoDecimal
  /** Nulo mientras no haya un costo normal confirmado (RN-15; issue 07). */
  costo_habitual: TextoDecimal | null
  activo: boolean
  estado_existencias: EstadoExistencias
}

export interface ProductoDetalle extends ProductoResumen {
  descripcion: string | null
  codigos_proveedor: CodigoProveedorSalida[]
  creado_en: string
  actualizado_en: string
}

export interface CodigoProveedorEntrada {
  proveedor_id: number
  codigo: string
  factor_conversion: TextoDecimal | null
}

/** Cuerpo de POST /productos. */
export interface ProductoEntrada {
  codigo_interno: string | null
  nombre: string
  descripcion: string | null
  categoria_id: number | null
  unidad_base_id: number
  punto_reorden: TextoDecimal
  existencias_iniciales: TextoDecimal
  codigos_proveedor: CodigoProveedorEntrada[]
}

/** Cuerpo de PATCH /productos/{id}: solo los campos que cambian. Sin existencias (RN-02). */
export type ProductoActualizar = Partial<Omit<ProductoEntrada, 'existencias_iniciales'>> & {
  activo?: boolean
}

export type TipoMovimiento = 'INICIAL' | 'ENTRADA' | 'SALIDA' | 'AJUSTE' | 'REVERSION'

/** Fila del libro mayor (RF-15). `cantidad` lleva signo. */
export interface Movimiento {
  id: number
  tipo: TipoMovimiento
  cantidad: TextoDecimal
  existencias_anterior: TextoDecimal
  existencias_posterior: TextoDecimal
  motivo: string | null
  fecha: string
}

/** Cuerpo de POST /productos/{id}/movimientos (RF-13). */
export type MovimientoEntrada =
  | { tipo: 'SALIDA'; cantidad: TextoDecimal; motivo: string }
  | { tipo: 'AJUSTE'; conteo_fisico: TextoDecimal; motivo: string }

/**
 * Lo que dejó un movimiento registrado.
 *
 * `estado_anterior` y `estado_existencias` llegan los dos calculados por el backend. Si
 * difieren, el movimiento acaba de generar o de resolver una alerta de reabastecimiento y
 * la interfaz lo anuncia (RF-08, RN-22, RN-24). El frontend no compara existencias con el
 * punto de reorden (RN-25).
 */
export interface ResultadoMovimiento {
  movimiento_id: number
  producto_id: number
  tipo: TipoMovimiento
  cantidad: TextoDecimal
  existencias_anterior: TextoDecimal
  existencias_posterior: TextoDecimal
  estado_anterior: EstadoExistencias
  estado_existencias: EstadoExistencias
}

// ---------- historial de costos (RF-40 a RF-44, issue 07) ----------

/** `REVERTIDO` queda reservado a la reversión de una entrada confirmada (RN-19). */
export type EstadoCosto = 'VIGENTE' | 'REVERTIDO'

/** Lo justo para nombrar una factura y abrirla desde otra pantalla. */
export interface FacturaBreve {
  id: number
  numero_original: string | null
  fecha: string | null
}

/**
 * Un costo real de compra ya confirmado (RF-43).
 *
 * `factura` es nula si la compra se registró como entrada manual sin documento; `entrada_id`
 * siempre lleva al origen. La variación la calcula el backend (RN-13): aquí no se resta nada.
 */
export interface CostoHistorico {
  id: number
  fecha: string
  tipo: TipoCosto
  estado: EstadoCosto
  moneda: string
  /**
   * Qué producto cambió de costo. En el historial de un producto es el de la pantalla; en
   * el reporte de variaciones (RF-47) y en el dashboard es lo que distingue una fila de
   * otra.
   */
  producto: ProductoCandidato | null
  proveedor: ProveedorBreve | null
  factura: FacturaBreve | null
  entrada_id: number | null
  variacion: VariacionCosto
}

/** Página del historial más los proveedores que aparecen en él, para su filtro. */
export interface HistorialCostos extends Pagina<CostoHistorico> {
  proveedores: ProveedorBreve[]
}
