// Datos de prueba del módulo de facturas (issue 06), con el mismo patrón que
// `datosEntradas.ts`: valores razonables y `cambios` para lo que cada prueba necesite.
import type { FacturaDetalle, FacturaResumen, LineaFactura } from '../types/facturas'
import { productoCandidato } from './datosEntradas'
import { proveedor } from './datosInventario'

export function facturaResumen(cambios: Partial<FacturaResumen> = {}): FacturaResumen {
  return {
    id: 1,
    entrada_id: 1,
    numero_original: 'A-00123',
    fecha: '2026-12-05',
    proveedor: proveedor(),
    moneda: 'USD',
    subtotal: '170.00',
    descuento: null,
    impuesto: '11.90',
    total: '181.90',
    estado: 'CONFIRMADA',
    total_lineas: 1,
    lineas_incluidas: 1,
    tiene_archivo: true,
    ...cambios,
  }
}

export function lineaFactura(cambios: Partial<LineaFactura> = {}): LineaFactura {
  return {
    id: 1,
    orden: 1,
    codigo: 'CEM-42',
    descripcion: 'Cemento gris 42.5 kg',
    producto: productoCandidato(),
    cantidad: '20.0000',
    unidad: 'sco',
    factor_conversion: '1.000000',
    cantidad_base: '20.0000',
    costo_unitario: '8.5000',
    descuento: null,
    importe: '170.00',
    costo_neto: '8.5000',
    tipo_costo: 'NORMAL',
    incluido: true,
    ...cambios,
  }
}

export function facturaDetalle(cambios: Partial<FacturaDetalle> = {}): FacturaDetalle {
  return {
    id: 1,
    entrada_id: 1,
    numero_original: 'A-00123',
    numero_normalizado: 'A00123',
    fecha: '2026-12-05',
    proveedor: proveedor(),
    moneda: 'USD',
    subtotal: '170.00',
    descuento: null,
    impuesto: '11.90',
    total: '181.90',
    estado: 'CONFIRMADA',
    estado_entrada: 'CONFIRMADA',
    origen_entrada: 'IA',
    fecha_confirmacion: '2026-12-09T16:00:00Z',
    motivo: null,
    lineas: [lineaFactura()],
    suma_lineas: '170.00',
    archivo: {
      id: 1,
      nombre_original: 'factura-a-00123.pdf',
      tipo_mime: 'application/pdf',
      tamano_bytes: 184_320,
      creado_en: '2026-12-08T15:40:00Z',
    },
    ...cambios,
  }
}
