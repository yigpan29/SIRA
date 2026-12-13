// Datos de prueba de las entradas leídas con IA (issue 05). Constructores con valores
// razonables y `cambios` para lo que cada prueba necesite, como `datosInventario.ts`.
import type {
  ArchivoFactura,
  CoincidenciaProducto,
  CoincidenciaProveedor,
  EntradaDetalle,
  EntradaResumen,
  FacturaExtraida,
  LineaAplicada,
  LineaEntrada,
  ProductoCandidato,
  ResultadoConfirmacion,
  VariacionCosto,
} from '../types/entradas'
import { proveedor } from './datosInventario'

export function archivoFactura(cambios: Partial<ArchivoFactura> = {}): ArchivoFactura {
  return {
    id: 1,
    nombre_original: 'factura-a-00123.pdf',
    tipo_mime: 'application/pdf',
    tamano_bytes: 184_320,
    creado_en: '2026-12-08T15:40:00Z',
    ...cambios,
  }
}

export function productoCandidato(cambios: Partial<ProductoCandidato> = {}): ProductoCandidato {
  return {
    id: 3,
    codigo_interno: 'CEM-001',
    nombre: 'Cemento gris 42.5 kg',
    categoria: null,
    unidad_base: { id: 2, nombre: 'Saco', abreviatura: 'sco', activo: true },
    existencias: '40.0000',
    activo: true,
    ...cambios,
  }
}

export function coincidenciaProducto(cambios: Partial<CoincidenciaProducto> = {}): CoincidenciaProducto {
  return {
    tipo: 'NUEVO',
    motivo: null,
    producto: null,
    candidatos: [],
    factor_conversion_conocido: null,
    ...cambios,
  }
}

export function coincidenciaProveedor(cambios: Partial<CoincidenciaProveedor> = {}): CoincidenciaProveedor {
  return {
    tipo: 'NUEVO',
    motivo: null,
    proveedor: null,
    candidatos: [],
    nombre_leido: 'Materiales del Istmo, S.A.',
    ruc_leido: '8-NT-2-2024',
    ...cambios,
  }
}

export function lineaEntrada(cambios: Partial<LineaEntrada> = {}): LineaEntrada {
  return {
    id: 1,
    orden: 1,
    codigo: 'CEM-42',
    descripcion: 'Cemento gris 42.5 kg',
    cantidad: '20.0000',
    unidad: 'sco',
    costo_unitario: '8.5000',
    descuento: null,
    importe: '170.00',
    promocion_sugerida: false,
    observaciones: [],
    incluido: true,
    leida: true,
    producto_id: null,
    producto: null,
    producto_nuevo: null,
    codigo_previsto: null,
    coincidencia: coincidenciaProducto(),
    factor_conversion: null,
    tipo_costo: null,
    factor_efectivo: null,
    tipo_costo_efectivo: 'NORMAL',
    cantidad_base: null,
    costo_neto: null,
    variacion: null,
    existencias_anterior: null,
    existencias_resultantes: null,
    ...cambios,
  }
}

/**
 * Línea ya revisada: producto asociado, factor confirmado y clasificación elegida, con
 * la previsualización que devuelve el backend (RF-32).
 */
export function lineaLista(cambios: Partial<LineaEntrada> = {}): LineaEntrada {
  const producto = productoCandidato()
  return lineaEntrada({
    producto_id: producto.id,
    producto,
    factor_conversion: '1.000000',
    tipo_costo: 'NORMAL',
    factor_efectivo: '1.000000',
    tipo_costo_efectivo: 'NORMAL',
    cantidad_base: '20.0000',
    costo_neto: '8.5000',
    variacion: variacionCosto(),
    existencias_anterior: '40.0000',
    existencias_resultantes: '60.0000',
    ...cambios,
  })
}

export function variacionCosto(cambios: Partial<VariacionCosto> = {}): VariacionCosto {
  return {
    costo_anterior: '8.0000',
    costo_nuevo: '8.5000',
    diferencia: '0.5000',
    porcentaje: '6.25',
    sentido: 'AUMENTO',
    ...cambios,
  }
}

export function facturaExtraida(cambios: Partial<FacturaExtraida> = {}): FacturaExtraida {
  return {
    id: 1,
    numero_original: 'A-00123',
    numero_normalizado: 'A00123',
    fecha: '2026-12-05',
    subtotal: '170.00',
    descuento: null,
    impuesto: '11.90',
    total: '181.90',
    estado: 'PENDIENTE',
    proveedor: null,
    ...cambios,
  }
}

export function entradaResumen(cambios: Partial<EntradaResumen> = {}): EntradaResumen {
  return {
    id: 1,
    origen: 'IA',
    estado: 'PENDIENTE_REVISION',
    fecha: '2026-12-08T15:40:00Z',
    proveedor: proveedor(),
    numero_factura: 'A-00123',
    fecha_factura: '2026-12-05',
    total: '181.90',
    nombre_archivo: 'factura-a-00123.pdf',
    total_lineas: 1,
    extraccion_error: null,
    ...cambios,
  }
}

/** Entrada ya leída: factura, una línea y archivo. */
export function entradaDetalle(cambios: Partial<EntradaDetalle> = {}): EntradaDetalle {
  return {
    id: 1,
    origen: 'IA',
    estado: 'PENDIENTE_REVISION',
    fecha: '2026-12-08T15:40:00Z',
    fecha_confirmacion: null,
    motivo: null,
    totales_manual: null,
    proveedor: null,
    proveedor_nuevo: null,
    factura: facturaExtraida(),
    archivo: archivoFactura(),
    proveedor_sugerido: coincidenciaProveedor(),
    lineas: [lineaEntrada()],
    avisos: [],
    suma_lineas: '170.00',
    extraccion_modelo: 'gpt-5.4-mini',
    extraccion_fecha: '2026-12-08T15:41:00Z',
    extraccion_error: null,
    extraccion_intentos: 1,
    requisitos: [],
    puede_confirmarse: false,
    ...cambios,
  }
}

/** Borrador recién cargado: documento guardado y nada leído todavía. */
export function entradaBorrador(cambios: Partial<EntradaDetalle> = {}): EntradaDetalle {
  return entradaDetalle({
    estado: 'BORRADOR',
    factura: null,
    lineas: [],
    suma_lineas: null,
    extraccion_modelo: null,
    extraccion_fecha: null,
    extraccion_intentos: 0,
    ...cambios,
  })
}

/** Entrada lista para confirmar: proveedor elegido y una línea completa. */
export function entradaLista(cambios: Partial<EntradaDetalle> = {}): EntradaDetalle {
  return entradaDetalle({
    proveedor: proveedor(),
    lineas: [lineaLista()],
    requisitos: [],
    puede_confirmarse: true,
    ...cambios,
  })
}

export function lineaAplicada(cambios: Partial<LineaAplicada> = {}): LineaAplicada {
  return {
    linea_id: 1,
    producto_id: 3,
    producto_creado: false,
    cantidad_base: '20.0000',
    existencias_anterior: '40.0000',
    existencias_posterior: '60.0000',
    estado_anterior: 'DISPONIBLE',
    estado_posterior: 'DISPONIBLE',
    costo_neto: '8.5000',
    tipo_costo: 'NORMAL',
    variacion: variacionCosto(),
    ...cambios,
  }
}

export function resultadoConfirmacion(
  cambios: Partial<ResultadoConfirmacion> = {},
): ResultadoConfirmacion {
  return {
    entrada: entradaLista({ estado: 'CONFIRMADA', fecha_confirmacion: '2026-12-09T16:00:00Z' }),
    lineas: [lineaAplicada()],
    proveedor_creado_id: null,
    productos_creados: 0,
    ya_estaba_confirmada: false,
    ...cambios,
  }
}
