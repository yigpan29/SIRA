// Reflejo de backend/app/schemas/facturas.py (issue 06, RF-36 a RF-39).
// Mismos convenios que el resto de la API: cifras como texto decimal con escala fija y
// `null` cuando un dato no se pudo leer, nunca cero (RN-18, PRD §8.1).

import type { ProveedorBreve, TextoDecimal } from './inventario'
import type {
  ArchivoFactura,
  EstadoEntrada,
  OrigenEntrada,
  ProductoCandidato,
  TipoCosto,
} from './entradas'

/** Una factura registrada existe solo tras confirmar su entrada (RF-36). */
export type EstadoFactura = 'CONFIRMADA' | 'REVERTIDA' | 'CANCELADA'

export interface FacturaResumen {
  id: number
  entrada_id: number
  numero_original: string | null
  fecha: string | null
  proveedor: ProveedorBreve | null
  moneda: string | null
  subtotal: TextoDecimal | null
  descuento: TextoDecimal | null
  impuesto: TextoDecimal | null
  total: TextoDecimal | null
  estado: EstadoFactura
  total_lineas: number
  /** Las que movieron inventario; el resto quedó fuera de la entrada (RF-30). */
  lineas_incluidas: number
  tiene_archivo: boolean
}

export interface LineaFactura {
  id: number
  orden: number
  codigo: string | null
  descripcion: string | null
  producto: ProductoCandidato | null
  cantidad: TextoDecimal | null
  unidad: string | null
  factor_conversion: TextoDecimal | null
  /** Unidades base que movió la línea; `null` si no entró al inventario. */
  cantidad_base: TextoDecimal | null
  costo_unitario: TextoDecimal | null
  descuento: TextoDecimal | null
  importe: TextoDecimal | null
  costo_neto: TextoDecimal | null
  tipo_costo: TipoCosto | null
  /** `false`: permanece en el documento y no modificó existencias ni costos (RF-30). */
  incluido: boolean
}

export interface FacturaDetalle {
  id: number
  entrada_id: number
  numero_original: string | null
  numero_normalizado: string | null
  fecha: string | null
  proveedor: ProveedorBreve | null
  moneda: string | null
  subtotal: TextoDecimal | null
  descuento: TextoDecimal | null
  impuesto: TextoDecimal | null
  total: TextoDecimal | null
  estado: EstadoFactura
  estado_entrada: EstadoEntrada
  origen_entrada: OrigenEntrada
  fecha_confirmacion: string | null
  motivo: string | null
  lineas: LineaFactura[]
  suma_lineas: TextoDecimal | null
  archivo: ArchivoFactura | null
}

export type OrdenFacturas = 'fecha' | '-fecha' | 'numero' | '-numero' | 'total' | '-total'
