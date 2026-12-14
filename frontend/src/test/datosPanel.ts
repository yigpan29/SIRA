// Datos de prueba del dashboard y de las alertas (issue 08). Reflejan lo que devuelve el
// backend: el estado, el nivel, el faltante y el orden vienen ya calculados por
// `services/reorden` y `services/alertas`; aquí no se deduce ninguno (RN-25).

import type { AlertaExistencias, Alertas } from '../types/alertas'
import type { Dashboard, IndicadoresInventario } from '../types/dashboard'
import { UNIDAD_SACO } from './datosInventario'

/** Producto agotado: alerta crítica, falta todo el punto de reorden. */
export function alertaAgotado(cambios: Partial<AlertaExistencias> = {}): AlertaExistencias {
  return {
    producto_id: 1,
    codigo_interno: 'CEM-425',
    nombre: 'Cemento gris 42,5 kg',
    unidad_base: UNIDAD_SACO,
    existencias: '0.0000',
    punto_reorden: '20.0000',
    faltante: '20.0000',
    estado: 'AGOTADO',
    nivel: 'CRITICA',
    ...cambios,
  }
}

/** Producto en su punto de reorden o por debajo, con existencias: advertencia. */
export function alertaPorReabastecer(cambios: Partial<AlertaExistencias> = {}): AlertaExistencias {
  return {
    producto_id: 2,
    codigo_interno: 'ARE-FIN',
    nombre: 'Arena fina',
    unidad_base: UNIDAD_SACO,
    existencias: '15.0000',
    punto_reorden: '20.0000',
    faltante: '5.0000',
    estado: 'REABASTECER',
    nivel: 'ADVERTENCIA',
    ...cambios,
  }
}

/**
 * Respuesta de `GET /alertas`. Los contadores se derivan de la lista salvo que la prueba
 * los fije, que es lo que ocurre cuando la lista viene recortada por el límite.
 */
export function alertas(lista: AlertaExistencias[], cambios: Partial<Alertas> = {}): Alertas {
  return {
    total: lista.length,
    criticas: lista.filter((alerta) => alerta.nivel === 'CRITICA').length,
    advertencias: lista.filter((alerta) => alerta.nivel === 'ADVERTENCIA').length,
    alertas: lista,
    ...cambios,
  }
}

export function indicadores(cambios: Partial<IndicadoresInventario> = {}): IndicadoresInventario {
  return {
    productos_activos: 0,
    productos_disponibles: 0,
    productos_por_reabastecer: 0,
    productos_agotados: 0,
    productos_inactivos: 0,
    proveedores_activos: 0,
    facturas_registradas: 0,
    ...cambios,
  }
}

/** Respuesta de `GET /dashboard`; por defecto, un sistema sin registros. */
export function dashboard(cambios: Partial<Dashboard> = {}): Dashboard {
  return {
    indicadores: indicadores(),
    distribucion: [],
    por_reabastecer: [],
    agotados: [],
    total_alertas: 0,
    criticas: 0,
    advertencias: 0,
    inversion_por_proveedor: [],
    facturas_recientes: [],
    variaciones_recientes: [],
    ...cambios,
  }
}
