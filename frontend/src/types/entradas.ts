// Reflejo de los esquemas Pydantic de la issue 05 (backend/app/schemas/entradas.py).
// Si cambia el contrato, cambian ambos en el mismo PR (AGENTS §9).
//
// Dos convenios que vienen del backend y conviene no olvidar al leer estos tipos:
// - las cifras llegan como TEXTO decimal con escala fija ("40.0000", "513.60"), nunca
//   como número JSON, para que no pasen por coma flotante (RN-18);
// - `null` significa «no se pudo leer», nunca cero (PRD §8.1). La interfaz lo escribe
//   como «No legible» y jamás como 0.

import type { Categoria, Pagina, ProveedorBreve, TextoDecimal, UnidadMedida } from './inventario'

export type { Pagina }

/** Estados de una entrada (PRD §7.4). Hasta CONFIRMADA no se mueve ninguna existencia. */
export type EstadoEntrada =
  | 'BORRADOR'
  | 'PROCESANDO'
  | 'PENDIENTE_REVISION'
  | 'CONFIRMADA'
  | 'CANCELADA'
  | 'REVERTIDA'

export type OrigenEntrada = 'IA' | 'MANUAL'

/** Resultado de buscar en el catálogo lo que la factura nombra (RF-23). */
export type TipoCoincidencia = 'EXACTA' | 'AMBIGUA' | 'NUEVO'

export type TipoAviso =
  | 'DUPLICADO_REGISTRADO'
  | 'DUPLICADO_BORRADOR'
  | 'ARCHIVO_REPETIDO'
  | 'DATOS_INCOMPLETOS'
  | 'TOTALES_NO_CUADRAN'
  | 'LECTURA'
  | 'MONEDA'

export interface ArchivoFactura {
  id: number
  nombre_original: string
  tipo_mime: string
  tamano_bytes: number
  creado_en: string
}

export interface ProductoCandidato {
  id: number
  codigo_interno: string
  nombre: string
  categoria: Categoria | null
  unidad_base: UnidadMedida
  existencias: TextoDecimal
  activo: boolean
}

export interface CoincidenciaProveedor {
  tipo: TipoCoincidencia
  motivo: string | null
  /** Solo con `EXACTA`. Es una sugerencia: nadie la ha confirmado todavía (RN-01). */
  proveedor: ProveedorBreve | null
  candidatos: ProveedorBreve[]
  /** Nombre y RUC tal como vienen en la factura, estén o no en el catálogo (RF-20). */
  nombre_leido: string | null
  ruc_leido: string | null
}

export interface CoincidenciaProducto {
  tipo: TipoCoincidencia
  motivo: string | null
  producto: ProductoCandidato | null
  candidatos: ProductoCandidato[]
  /** Factor registrado para ese proveedor y código, como referencia (RN-05). */
  factor_conversion_conocido: TextoDecimal | null
}

export interface LineaEntrada {
  id: number
  orden: number
  codigo: string | null
  descripcion: string | null
  cantidad: TextoDecimal | null
  unidad: string | null
  costo_unitario: TextoDecimal | null
  descuento: TextoDecimal | null
  importe: TextoDecimal | null
  /** Sugerencia de la IA; la confirma la persona antes de registrar nada (RN-16). */
  promocion_sugerida: boolean | null
  /** Qué no se pudo leer de esta línea (RF-24). */
  observaciones: string[]
  incluido: boolean
  producto_id: number | null
  coincidencia: CoincidenciaProducto
}

export interface AvisoEntrada {
  tipo: TipoAviso
  mensaje: string
  entrada_id: number | null
  factura_id: number | null
}

export interface FacturaExtraida {
  id: number
  numero_original: string | null
  numero_normalizado: string | null
  fecha: string | null
  moneda: string | null
  subtotal: TextoDecimal | null
  descuento: TextoDecimal | null
  impuesto: TextoDecimal | null
  total: TextoDecimal | null
  estado: string
  proveedor: ProveedorBreve | null
}

export interface EntradaResumen {
  id: number
  origen: OrigenEntrada
  estado: EstadoEntrada
  fecha: string
  proveedor: ProveedorBreve | null
  numero_factura: string | null
  fecha_factura: string | null
  total: TextoDecimal | null
  nombre_archivo: string | null
  total_lineas: number
  extraccion_error: string | null
}

export interface EntradaDetalle {
  id: number
  origen: OrigenEntrada
  estado: EstadoEntrada
  fecha: string
  motivo: string | null
  factura: FacturaExtraida | null
  archivo: ArchivoFactura | null
  proveedor_sugerido: CoincidenciaProveedor
  lineas: LineaEntrada[]
  avisos: AvisoEntrada[]
  suma_lineas: TextoDecimal | null
  extraccion_modelo: string | null
  extraccion_fecha: string | null
  extraccion_error: string | null
  extraccion_intentos: number
}

export interface ConteoEstadoEntrada {
  estado: EstadoEntrada
  total: number
}
