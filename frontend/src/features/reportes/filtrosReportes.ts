import type { FiltrosReporteEntradas, FiltrosReporteInventario, FiltrosReporteFacturas, FiltrosReporteVariaciones } from '../../api/panel'
import type { OrdenFacturas } from '../../types/facturas'
import { inicioDelDiaLocal, finDelDiaLocal } from '../../lib/fechas'
import type { OrdenTabla } from '../../components/ui/Tabla'
import { leerOrden, leerPagina, leerPorPagina, textoOrden } from '../../lib/ordenListado'
import type { EstadoEntrada, OrigenEntrada, TipoCosto } from '../../types/entradas'
import type { EstadoExistencias } from '../../types/inventario'

/**
 * Filtros de los cuatro reportes (RF-45 a RF-47), guardados en la URL.
 *
 * Que vivan en la URL es lo que hace que un reporte filtrado se pueda guardar en
 * marcadores, enviar o volver a abrir con Atrás, y es también cómo llegan los enlaces del
 * dashboard: `/reportes?tipo=variaciones` abre el reporte de variaciones de costos.
 *
 * Cada reporte lee **solo sus** parámetros, así que cambiar de pestaña no arrastra el
 * filtro de otra: la categoría del inventario no significa nada en el de facturas.
 */
export type TipoReporte = 'inventario' | 'entradas' | 'facturas' | 'variaciones'

export const TIPOS_REPORTE: readonly TipoReporte[] = ['inventario', 'entradas', 'facturas', 'variaciones']

/** El que se abre si la URL no dice otra cosa: el estado del inventario. */
export const TIPO_POR_DEFECTO: TipoReporte = 'inventario'

const PATRON_FECHA = /^\d{4}-\d{2}-\d{2}$/
const ESTADOS: readonly EstadoExistencias[] = ['AGOTADO', 'REABASTECER', 'DISPONIBLE', 'INACTIVO']
const TIPOS_COSTO: readonly TipoCosto[] = ['NORMAL', 'PROMOCIONAL']

export const CAMPOS_ORDEN_INVENTARIO = [
  'codigo',
  'nombre',
  'estado',
  'existencias',
  'punto_reorden',
] as const
export const CAMPOS_ORDEN_FACTURAS_REPORTE = ['fecha', 'numero', 'total'] as const

/** Sin `orden`, la API del reporte de inventario ordena por nombre (activos primero). */
export const ORDEN_INVENTARIO_POR_DEFECTO: OrdenTabla = { campo: 'nombre', descendente: false }
/** Sin `orden`, la factura más reciente primero. */
export const ORDEN_FACTURAS_POR_DEFECTO: OrdenTabla = { campo: 'fecha', descendente: true }

export interface FiltrosUrlReportes {
  tipo: TipoReporte
  /** Inventario: categoría y estado de existencias. */
  categoria: string
  estadoExistencias: EstadoExistencias | ''
  /** Común a los cuatro: el proveedor. */
  proveedor: string
  /** Facturas y variaciones: el producto. */
  producto: string
  /** Facturas: fecha impresa en el documento. Variaciones: fecha del registro. */
  desde: string
  hasta: string
  /** Variaciones: normal o promocional. */
  estadoEntrada: EstadoEntrada | ''
  origenEntrada: OrigenEntrada | ''
  tipoCosto: TipoCosto | ''
  orden: OrdenTabla | null
  pagina: number
  porPagina: number
}

export const FILTROS_REPORTES_VACIOS: FiltrosUrlReportes = {
  tipo: TIPO_POR_DEFECTO,
  categoria: '',
  estadoExistencias: '',
  proveedor: '',
  producto: '',
  desde: '',
  hasta: '',
  tipoCosto: '',
  estadoEntrada: '',
  origenEntrada: '',
  orden: null,
  pagina: 1,
  porPagina: 20,
}

const esId = (valor: string | null): valor is string => valor !== null && /^\d+$/.test(valor)

const leerFecha = (valor: string | null): string =>
  valor && PATRON_FECHA.test(valor) ? valor : ''

function leerTipo(valor: string | null): TipoReporte {
  return TIPOS_REPORTE.includes(valor as TipoReporte) ? (valor as TipoReporte) : TIPO_POR_DEFECTO
}

/** Los campos de orden válidos dependen del reporte: no se mezclan entre pestañas. */
function camposOrden(tipo: TipoReporte): readonly string[] {
  if (tipo === 'entradas') return ['fecha']
  if (tipo === 'inventario') return CAMPOS_ORDEN_INVENTARIO
  if (tipo === 'facturas') return CAMPOS_ORDEN_FACTURAS_REPORTE
  // Las variaciones llegan siempre de la más reciente a la más antigua.
  return []
}

export function leerFiltrosReportes(parametros: URLSearchParams): FiltrosUrlReportes {
  const tipo = leerTipo(parametros.get('tipo'))
  const estado = parametros.get('existencias')
  const tipoCosto = parametros.get('tipo_costo')
  return {
    tipo,
    estadoEntrada: tipo === 'entradas' && ['BORRADOR', 'PROCESANDO', 'PENDIENTE_REVISION', 'CONFIRMADA', 'CANCELADA', 'REVERTIDA'].includes(parametros.get('estado') ?? '') ? parametros.get('estado') as EstadoEntrada : '',
    origenEntrada: tipo === 'entradas' && ['IA', 'MANUAL'].includes(parametros.get('origen') ?? '') ? parametros.get('origen') as OrigenEntrada : '',
    categoria: esId(parametros.get('categoria')) ? parametros.get('categoria')! : '',
    estadoExistencias: ESTADOS.includes(estado as EstadoExistencias)
      ? (estado as EstadoExistencias)
      : '',
    proveedor: esId(parametros.get('proveedor')) ? parametros.get('proveedor')! : '',
    producto: esId(parametros.get('producto')) ? parametros.get('producto')! : '',
    desde: leerFecha(parametros.get('desde')),
    hasta: leerFecha(parametros.get('hasta')),
    tipoCosto: TIPOS_COSTO.includes(tipoCosto as TipoCosto) ? (tipoCosto as TipoCosto) : '',
    orden: leerOrden(parametros.get('orden'), camposOrden(tipo)),
    pagina: leerPagina(parametros.get('pagina')),
    porPagina: leerPorPagina(parametros.get('por_pagina')),
  }
}

export function escribirFiltrosReportes(filtros: FiltrosUrlReportes): URLSearchParams {
  const parametros = new URLSearchParams()
  if (filtros.tipo !== TIPO_POR_DEFECTO) parametros.set('tipo', filtros.tipo)
  if (filtros.tipo === 'entradas') {
    if (filtros.estadoEntrada) parametros.set('estado', filtros.estadoEntrada)
    if (filtros.origenEntrada) parametros.set('origen', filtros.origenEntrada)
  }
  if (filtros.tipo === 'inventario') {
    if (filtros.categoria) parametros.set('categoria', filtros.categoria)
    if (filtros.estadoExistencias) parametros.set('existencias', filtros.estadoExistencias)
  }
  if (filtros.tipo !== 'inventario' && filtros.producto) parametros.set('producto', filtros.producto)
  if (filtros.proveedor) parametros.set('proveedor', filtros.proveedor)
  if (filtros.tipo !== 'inventario') {
    if (filtros.desde) parametros.set('desde', filtros.desde)
    if (filtros.hasta) parametros.set('hasta', filtros.hasta)
  }
  if (filtros.tipo === 'variaciones' && filtros.tipoCosto) {
    parametros.set('tipo_costo', filtros.tipoCosto)
  }
  const orden = textoOrden(filtros.orden)
  if (orden) parametros.set('orden', orden)
  if (filtros.porPagina !== FILTROS_REPORTES_VACIOS.porPagina) {
    parametros.set('por_pagina', String(filtros.porPagina))
  }
  if (filtros.pagina > 1) parametros.set('pagina', String(filtros.pagina))
  return parametros
}

/** Hay algo que limpiar en el reporte que se está viendo (el tipo no es un filtro). */
export function hayFiltrosReportes(filtros: FiltrosUrlReportes): boolean {
  if (filtros.tipo === 'inventario') {
    return (
      filtros.categoria !== '' || filtros.estadoExistencias !== '' || filtros.proveedor !== ''
    )
  }
  if (filtros.tipo === 'facturas' || filtros.tipo === 'entradas') {
    return (
      filtros.estadoEntrada !== '' || filtros.origenEntrada !== '' ||
      filtros.proveedor !== '' ||
      filtros.producto !== '' ||
      filtros.desde !== '' ||
      filtros.hasta !== ''
    )
  }
  return (
    filtros.proveedor !== '' ||
    filtros.producto !== '' ||
    filtros.desde !== '' ||
    filtros.hasta !== '' ||
    filtros.tipoCosto !== ''
  )
}

/** Deja solo el tipo y la paginación: lo que significa «limpiar filtros» en este reporte. */
export function limpiarFiltros(filtros: FiltrosUrlReportes): FiltrosUrlReportes {
  return { ...FILTROS_REPORTES_VACIOS, tipo: filtros.tipo, porPagina: filtros.porPagina }
}

/**
 * Lo que cada reporte recibe de la pantalla que lo contiene: su estado de filtros y las
 * tres formas de cambiarlo. Vive aquí, y no en `PaginaReportes`, para que los reportes no
 * importen de la pantalla que los importa.
 */
export interface PropsReporte {
  filtros: FiltrosUrlReportes
  /** Cambia filtros y vuelve a la primera página. */
  aplicar: (cambios: Partial<FiltrosUrlReportes>) => void
  /** Cambia de página sin tocar los filtros. */
  irA: (pagina: number) => void
  limpiar: () => void
}

export function consultaInventario(filtros: FiltrosUrlReportes): FiltrosReporteInventario {
  return {
    categoria_id: filtros.categoria ? Number(filtros.categoria) : undefined,
    proveedor_id: filtros.proveedor ? Number(filtros.proveedor) : undefined,
    estado_existencias: filtros.estadoExistencias || undefined,
    orden: filtros.orden ? `${filtros.orden.descendente ? '-' : ''}${filtros.orden.campo}` : undefined,
    pagina: filtros.pagina, por_pagina: filtros.porPagina,
  }
}

export function consultaFacturas(filtros: FiltrosUrlReportes): FiltrosReporteFacturas {
  return {
    proveedor_id: filtros.proveedor ? Number(filtros.proveedor) : undefined,
    producto_id: filtros.producto ? Number(filtros.producto) : undefined,
    desde: filtros.desde || undefined, hasta: filtros.hasta || undefined,
    orden: filtros.orden ? `${filtros.orden.descendente ? '-' : ''}${filtros.orden.campo}` as OrdenFacturas : undefined,
    pagina: filtros.pagina, por_pagina: filtros.porPagina,
  }
}

export function consultaVariaciones(filtros: FiltrosUrlReportes): FiltrosReporteVariaciones {
  return {
    producto_id: filtros.producto ? Number(filtros.producto) : undefined,
    proveedor_id: filtros.proveedor ? Number(filtros.proveedor) : undefined,
    tipo: filtros.tipoCosto || undefined,
    desde: filtros.desde ? inicioDelDiaLocal(filtros.desde) : undefined,
    hasta: filtros.hasta ? finDelDiaLocal(filtros.hasta) : undefined,
    pagina: filtros.pagina, por_pagina: filtros.porPagina,
  }
}

export function consultaEntradasReporte(filtros: FiltrosUrlReportes): FiltrosReporteEntradas {
  return {
    proveedor_id: filtros.proveedor ? Number(filtros.proveedor) : undefined,
    producto_id: filtros.producto ? Number(filtros.producto) : undefined,
    desde: filtros.desde ? inicioDelDiaLocal(filtros.desde) : undefined,
    hasta: filtros.hasta ? finDelDiaLocal(filtros.hasta) : undefined,
    estado: filtros.estadoEntrada || undefined,
    origen: filtros.origenEntrada || undefined,
    orden: textoOrden(filtros.orden) as FiltrosReporteEntradas['orden'],
    pagina: filtros.pagina, por_pagina: filtros.porPagina,
  }
}
