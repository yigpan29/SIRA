// Datos de prueba de la issue 04 con la forma exacta de los esquemas del backend
// (backend/app/schemas: catalogos, proveedores, productos). Los decimales van como texto
// con escala fija, igual que los envía la API ("21.0000"). Son ficticios.
import type {
  Categoria,
  CostoHistorico,
  HistorialCostos,
  Movimiento,
  Pagina,
  ProductoDetalle,
  ProductoResumen,
  Proveedor,
  ResultadoMovimiento,
  UnidadMedida,
} from '../types/inventario'
import type { ProductoCandidato } from '../types/entradas'

export const CATEGORIA_CEMENTOS: Categoria = { id: 1, nombre: 'Cementos', activo: true }
export const CATEGORIA_PINTURAS: Categoria = { id: 2, nombre: 'Pinturas', activo: true }

export const UNIDAD_UNIDAD: UnidadMedida = { id: 1, nombre: 'Unidad', abreviatura: 'und', activo: true }
export const UNIDAD_SACO: UnidadMedida = { id: 2, nombre: 'Saco', abreviatura: 'sco', activo: true }

export function proveedor(cambios: Partial<Proveedor> = {}): Proveedor {
  return {
    id: 7,
    nombre_comercial: 'Ferretería El Clavo',
    ruc: '8-123-456',
    telefono: '6000-0000',
    correo: 'ventas@elclavo.test',
    direccion: 'Calle 50, Ciudad de Panamá',
    activo: true,
    ...cambios,
  }
}

export function productoResumen(cambios: Partial<ProductoResumen> = {}): ProductoResumen {
  return {
    id: 5,
    codigo_interno: 'CEM-001',
    nombre: 'Cemento gris 42.5 kg',
    categoria: CATEGORIA_CEMENTOS,
    unidad_base: UNIDAD_SACO,
    existencias: '21.0000',
    punto_reorden: '10.0000',
    costo_habitual: null,
    activo: true,
    estado_existencias: 'DISPONIBLE',
    ...cambios,
  }
}

export function productoDetalle(cambios: Partial<ProductoDetalle> = {}): ProductoDetalle {
  return {
    ...productoResumen(),
    descripcion: 'Saco de cemento Portland',
    codigos_proveedor: [
      {
        proveedor: { id: 7, nombre_comercial: 'Ferretería El Clavo', activo: true },
        codigo: 'FC-CEM42',
        factor_conversion: '1.000000',
      },
    ],
    creado_en: '2026-12-01T14:00:00Z',
    actualizado_en: '2026-12-07T15:30:00Z',
    ...cambios,
  }
}

export function movimiento(cambios: Partial<Movimiento> = {}): Movimiento {
  return {
    id: 1,
    tipo: 'INICIAL',
    cantidad: '21.0000',
    existencias_anterior: '0.0000',
    existencias_posterior: '21.0000',
    motivo: null,
    fecha: '2026-12-01T14:00:00Z',
    ...cambios,
  }
}

export function resultadoMovimiento(cambios: Partial<ResultadoMovimiento> = {}): ResultadoMovimiento {
  return {
    movimiento_id: 9,
    producto_id: 5,
    tipo: 'SALIDA',
    cantidad: '-1.5000',
    existencias_anterior: '21.0000',
    existencias_posterior: '19.5000',
    estado_anterior: 'DISPONIBLE',
    estado_existencias: 'DISPONIBLE',
    ...cambios,
  }
}

/**
 * Producto tal como lo lleva una variación de costo o una línea de entrada
 * (`ProductoCandidato`): lo justo para nombrarlo y enlazarlo.
 */
export function productoCandidato(cambios: Partial<ProductoCandidato> = {}): ProductoCandidato {
  return {
    id: 5,
    codigo_interno: 'CEM-425',
    nombre: 'Cemento gris 42,5 kg',
    categoria: CATEGORIA_CEMENTOS,
    unidad_base: UNIDAD_SACO,
    existencias: '21.0000',
    activo: true,
    ...cambios,
  }
}

/** Una sola página con estos elementos, como `Pagina[T]` del backend. */
export function pagina<T>(elementos: T[]): Pagina<T> {
  return { elementos, total: elementos.length, pagina: 1, por_pagina: 20, total_paginas: 1 }
}

/**
 * Fila del historial de costos (issue 07). La variación es la que calcula el backend; si una
 * prueba cambia los costos, cambia también la variación: aquí no se recalcula nada.
 */
export function costoHistorico(cambios: Partial<CostoHistorico> = {}): CostoHistorico {
  return {
    id: 1,
    fecha: '2026-12-05T15:00:00Z',
    // Solo lo trae el reporte de variaciones, donde cada fila es de un producto distinto.
    producto: null,
    tipo: 'NORMAL',
    estado: 'VIGENTE',
    moneda: 'USD',
    proveedor: { id: 7, nombre_comercial: 'Ferretería El Clavo', activo: true },
    factura: { id: 3, numero_original: 'A-00123', fecha: '2026-12-05' },
    entrada_id: 11,
    variacion: {
      costo_anterior: '10.0000',
      costo_nuevo: '12.0000',
      diferencia: '2.0000',
      porcentaje: '20.00',
      sentido: 'AUMENTO',
    },
    ...cambios,
  }
}

/** Página del historial de costos, con los proveedores que aparecen en él. */
export function historialCostos(elementos: CostoHistorico[], proveedores = [{ id: 7, nombre_comercial: 'Ferretería El Clavo', activo: true }]): HistorialCostos {
  return { ...pagina(elementos), proveedores: elementos.length === 0 ? [] : proveedores }
}
