// Reflejo de los esquemas Pydantic de la issue 05 (backend/app/schemas/entradas.py).
// Si cambia el contrato, cambian ambos en el mismo PR (AGENTS §9).
//
// Dos convenios que vienen del backend y conviene no olvidar al leer estos tipos:
// - las cifras llegan como TEXTO decimal con escala fija ("40.0000", "513.60"), nunca
//   como número JSON, para que no pasen por coma flotante (RN-18);
// - `null` significa «no se pudo leer», nunca cero (PRD §8.1). La interfaz lo escribe
//   como «No legible» y jamás como 0.

import type {
  Categoria,
  EstadoExistencias,
  Pagina,
  ProveedorBreve,
  TextoDecimal,
  UnidadMedida,
} from './inventario'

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

export type TipoCosto = 'NORMAL' | 'PROMOCIONAL'

/** Hacia dónde se movió el costo frente al habitual anterior (RF-40). */
export type SentidoVariacion = 'AUMENTO' | 'DISMINUCION' | 'IGUAL' | 'SIN_REFERENCIA' | 'PROMOCIONAL'

/**
 * Comparación del costo nuevo con el habitual (RF-40, RN-13).
 *
 * `porcentaje` nulo se escribe «N/D»: o no hay costo anterior, o era cero. Nunca un 0 %
 * inventado.
 */
export interface VariacionCosto {
  costo_anterior: TextoDecimal | null
  costo_nuevo: TextoDecimal
  diferencia: TextoDecimal | null
  porcentaje: TextoDecimal | null
  sentido: SentidoVariacion
}

/** Producto que se dará de alta al confirmar la entrada (RF-29). */
export interface ProductoPropuesto {
  /** Sin él, el sistema asigna uno al confirmar. */
  codigo_interno?: string | null
  nombre: string
  descripcion?: string | null
  categoria_id?: number | null
  unidad_base_id: number
  punto_reorden?: TextoDecimal | null
  codigo_proveedor?: string | null
}

/** Proveedor que se dará de alta al confirmar la entrada (RF-29). */
export interface ProveedorPropuesto {
  nombre_comercial: string
  ruc?: string | null
  telefono?: string | null
  correo?: string | null
  direccion?: string | null
}

/** Algo que falta para poder confirmar (RF-33); `linea_id` lo sitúa en una línea. */
export interface RequisitoEntrada {
  mensaje: string
  linea_id: number | null
}

export interface LineaEntrada {
  evidencia_monetaria?: string[]
  inconsistencias_monetarias?: string[]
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
  /** `true` si la línea vino del documento: esas no se borran, se excluyen (RF-30). */
  leida: boolean
  producto_id: number | null
  /** Producto ya asociado (RF-28) y producto por crear al confirmar (RF-29). */
  producto: ProductoCandidato | null
  producto_nuevo: ProductoPropuesto | null
  /** Código interno que recibiría el producto nuevo si se confirmara ahora. */
  codigo_previsto: string | null
  coincidencia: CoincidenciaProducto
  factor_conversion: TextoDecimal | null
  /** Clasificación confirmada por la persona, no por la IA (RN-16). */
  tipo_costo: TipoCosto | null
  /**
   * Con qué se registraría la línea si se confirmara ahora, aunque nadie lo haya
   * escrito: el factor implícito cuando la factura ya viene en la unidad base del
   * producto (RN-05) y `NORMAL` cuando la línea no tiene descuento (RN-16). `null`
   * significa que falta decidirlo, y hay un requisito que lo dice. Lo calcula el
   * backend: la regla no se reimplementa aquí (AGENTS §5).
   */
  factor_efectivo: TextoDecimal | null
  tipo_costo_efectivo: TipoCosto | null
  /** Lo que entraría al confirmar: cantidad × factor (RN-05). */
  cantidad_base: TextoDecimal | null
  /** Costo neto por unidad base (RN-12) y su variación frente al habitual (RF-40). */
  costo_neto: TextoDecimal | null
  variacion: VariacionCosto | null
  existencias_anterior: TextoDecimal | null
  existencias_resultantes: TextoDecimal | null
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
  inconsistencias_monetarias?: string[]
  id: number
  origen: OrigenEntrada
  estado: EstadoEntrada
  fecha: string
  fecha_confirmacion: string | null
  motivo: string | null
  totales_manual: {
    subtotal: TextoDecimal | null
    impuesto: TextoDecimal | null
    total: TextoDecimal | null
    tasa_impuesto: TextoDecimal
  } | null
  /** Proveedor confirmado por la persona (RF-28) y proveedor por crear (RF-29). */
  proveedor: ProveedorBreve | null
  proveedor_nuevo: ProveedorPropuesto | null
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
  /**
   * Lo que falta para confirmar y si ya se puede (RF-33). Es la misma validación que
   * aplica el backend: la pantalla la muestra, no la reimplementa.
   */
  requisitos: RequisitoEntrada[]
  puede_confirmarse: boolean
}

export interface ConteoEstadoEntrada {
  estado: EstadoEntrada
  total: number
}

// --- Escritura (RF-28 a RF-34) -------------------------------------------------------
//
// Todos los cambios son parciales: se envía solo el campo que se está guardando. Un
// `null` explícito vacía el dato (una factura puede no dejar leer un importe); omitirlo
// lo deja como estaba.

export interface CambiosEntrada {
  revision_monetaria?: string
  proveedor_id?: number | null
  proveedor_nuevo?: ProveedorPropuesto | null
  motivo?: string | null
  numero?: string | null
  fecha?: string | null
  descuento?: TextoDecimal | null
}

export interface CambiosLinea {
  revision_monetaria?: string
  producto_id?: number | null
  producto_nuevo?: ProductoPropuesto | null
  codigo?: string | null
  descripcion?: string | null
  cantidad?: TextoDecimal | null
  unidad?: string | null
  factor_conversion?: TextoDecimal | null
  costo_unitario?: TextoDecimal | null
  descuento?: TextoDecimal | null
  importe?: TextoDecimal | null
  tipo_costo?: TipoCosto | null
  incluido?: boolean
}

/** Línea escrita a mano (RF-31): la cantidad es obligatoria, el resto se completa luego. */
export interface LineaNueva extends CambiosLinea {
  cantidad: TextoDecimal
}

export interface EntradaManualNueva {
  motivo?: string | null
  proveedor_id?: number | null
  proveedor_nuevo?: ProveedorPropuesto | null
  numero?: string | null
  fecha?: string | null
  lineas?: LineaNueva[]
}

/** Qué le hizo la confirmación a una línea: cuánto entró y a qué costo (RF-33). */
export interface LineaAplicada {
  linea_id: number
  producto_id: number
  producto_creado: boolean
  cantidad_base: TextoDecimal
  existencias_anterior: TextoDecimal
  existencias_posterior: TextoDecimal
  /**
   * Estado de existencias antes y después de la entrada, calculados por el backend. Si
   * difieren, la entrada acaba de resolver —o de cambiar de nivel— la alerta del producto
   * y la pantalla lo dice (RF-08, RN-24, CP-14).
   */
  estado_anterior: EstadoExistencias
  estado_posterior: EstadoExistencias
  costo_neto: TextoDecimal
  tipo_costo: TipoCosto
  variacion: VariacionCosto
}

export interface ResultadoConfirmacion {
  entrada: EntradaDetalle
  lineas: LineaAplicada[]
  proveedor_creado_id: number | null
  productos_creados: number
  /** `true` si la petición no cambió nada: ya estaba confirmada (RN-07, CP-06). */
  ya_estaba_confirmada: boolean
}
