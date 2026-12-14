// Cómo se leen en español las acciones, las entidades y los valores del registro de
// auditoría (RF-49 a RF-51). La API devuelve los nombres técnicos con los que se guardó
// cada evento; aquí se traducen a lo que la persona usuaria entiende, sin tocar el dato.

import type { TonoInsignia } from '../../components/ui/Insignia'
import type { AccionAuditada, EntidadAuditada } from '../../types/auditoria'

interface Presentacion {
  etiqueta: string
  tono: TonoInsignia
}

/**
 * El tono dice de un vistazo qué clase de operación fue: lo que entra o se restablece en
 * verde, lo que sale o se retira en ámbar, lo que se perdió o se canceló en rojo, y en
 * azul lo que solo registra información.
 */
const ACCIONES: Record<AccionAuditada, Presentacion> = {
  PRODUCTO_CREADO: { etiqueta: 'Producto creado', tono: 'exito' },
  PRODUCTO_ACTUALIZADO: { etiqueta: 'Producto modificado', tono: 'info' },
  PRODUCTO_DESACTIVADO: { etiqueta: 'Producto desactivado', tono: 'advertencia' },
  PRODUCTO_REACTIVADO: { etiqueta: 'Producto reactivado', tono: 'exito' },
  EXISTENCIAS_INICIALES: { etiqueta: 'Existencias iniciales', tono: 'info' },
  ENTRADA_REGISTRADA: { etiqueta: 'Entrada de mercancía', tono: 'exito' },
  SALIDA_REGISTRADA: { etiqueta: 'Salida de inventario', tono: 'advertencia' },
  AJUSTE_REGISTRADO: { etiqueta: 'Ajuste por conteo', tono: 'advertencia' },
  COSTO_REGISTRADO: { etiqueta: 'Costo registrado', tono: 'info' },
  PROVEEDOR_CREADO: { etiqueta: 'Proveedor creado', tono: 'exito' },
  PROVEEDOR_ACTUALIZADO: { etiqueta: 'Proveedor modificado', tono: 'info' },
  PROVEEDOR_DESACTIVADO: { etiqueta: 'Proveedor desactivado', tono: 'advertencia' },
  PROVEEDOR_REACTIVADO: { etiqueta: 'Proveedor reactivado', tono: 'exito' },
  ENTRADA_CREADA: { etiqueta: 'Entrada creada', tono: 'info' },
  ARCHIVO_SUSTITUIDO: { etiqueta: 'Documento sustituido', tono: 'info' },
  FACTURA_PROCESADA: { etiqueta: 'Factura leída con IA', tono: 'info' },
  LECTURA_FALLIDA: { etiqueta: 'Lectura con IA fallida', tono: 'critico' },
  ENTRADA_CORREGIDA: { etiqueta: 'Entrada corregida', tono: 'info' },
  ENTRADA_CONFIRMADA: { etiqueta: 'Entrada confirmada', tono: 'exito' },
  ENTRADA_CANCELADA: { etiqueta: 'Entrada cancelada', tono: 'critico' },
  CATEGORIA_CREADA: { etiqueta: 'Categoría creada', tono: 'exito' },
  CATEGORIA_ACTUALIZADA: { etiqueta: 'Categoría modificada', tono: 'info' },
  UNIDAD_CREADA: { etiqueta: 'Unidad creada', tono: 'exito' },
  UNIDAD_ACTUALIZADA: { etiqueta: 'Unidad modificada', tono: 'info' },
}

const ENTIDADES: Record<EntidadAuditada, string> = {
  producto: 'Producto',
  proveedor: 'Proveedor',
  entrada: 'Entrada',
  categoria: 'Categoría',
  unidad_medida: 'Unidad de medida',
}

/** Qué acciones tiene cada entidad: al filtrar por una, solo se ofrecen las suyas. */
export const ACCIONES_POR_ENTIDAD: Record<EntidadAuditada, readonly AccionAuditada[]> = {
  producto: [
    'PRODUCTO_CREADO',
    'PRODUCTO_ACTUALIZADO',
    'PRODUCTO_DESACTIVADO',
    'PRODUCTO_REACTIVADO',
    'EXISTENCIAS_INICIALES',
    'ENTRADA_REGISTRADA',
    'SALIDA_REGISTRADA',
    'AJUSTE_REGISTRADO',
    'COSTO_REGISTRADO',
  ],
  proveedor: [
    'PROVEEDOR_CREADO',
    'PROVEEDOR_ACTUALIZADO',
    'PROVEEDOR_DESACTIVADO',
    'PROVEEDOR_REACTIVADO',
  ],
  entrada: [
    'ENTRADA_CREADA',
    'ARCHIVO_SUSTITUIDO',
    'FACTURA_PROCESADA',
    'LECTURA_FALLIDA',
    'ENTRADA_CORREGIDA',
    'ENTRADA_CONFIRMADA',
    'ENTRADA_CANCELADA',
  ],
  categoria: ['CATEGORIA_CREADA', 'CATEGORIA_ACTUALIZADA'],
  unidad_medida: ['UNIDAD_CREADA', 'UNIDAD_ACTUALIZADA'],
}

export const ENTIDADES_AUDITADAS = Object.keys(ENTIDADES) as EntidadAuditada[]
export const ACCIONES_AUDITADAS = Object.keys(ACCIONES) as AccionAuditada[]

/** Una acción que todavía no tiene traducción se muestra tal cual, no se oculta. */
export function presentarAccion(accion: string): Presentacion {
  return ACCIONES[accion as AccionAuditada] ?? { etiqueta: accion, tono: 'neutro' }
}

export function presentarEntidad(entidad: string): string {
  return ENTIDADES[entidad as EntidadAuditada] ?? entidad
}

// --- Campos y valores del evento -----------------------------------------------------

const CAMPOS: Record<string, string> = {
  codigo_interno: 'Código interno',
  nombre: 'Nombre',
  descripcion: 'Descripción',
  activo: 'Activo',
  categoria_id: 'Categoría',
  unidad_base_id: 'Unidad base',
  punto_reorden: 'Punto de reorden',
  existencias: 'Existencias',
  codigos_proveedor: 'Códigos de proveedor',
  movimiento_id: 'Movimiento',
  tipo: 'Tipo',
  cantidad: 'Cantidad',
  motivo: 'Motivo',
  estado: 'Estado',
  proveedor_id: 'Proveedor',
  proveedor_creado: 'Proveedor creado',
  nombre_comercial: 'Nombre comercial',
  razon_social: 'Razón social',
  ruc: 'RUC',
  telefono: 'Teléfono',
  correo: 'Correo',
  direccion: 'Dirección',
  abreviatura: 'Abreviatura',
  numero: 'Número de factura',
  numero_original: 'Número de factura',
  fecha: 'Fecha',
  total: 'Total',
  subtotal: 'Subtotal',
  impuesto: 'Impuesto',
  descuento: 'Descuento',
  costo_habitual: 'Costo habitual',
  costo_anterior: 'Costo anterior',
  costo_nuevo: 'Costo nuevo',
  tipo_costo: 'Tipo de costo',
  factor_conversion: 'Factor de conversión',
  modelo: 'Modelo de IA',
  duracion_ms: 'Duración (ms)',
  lineas: 'Líneas',
  archivo: 'Documento',
}

/** Nombre legible de un campo; si no está en la lista, se muestra sin el guion bajo. */
export function presentarCampo(campo: string): string {
  if (CAMPOS[campo]) return CAMPOS[campo]
  const texto = campo.replaceAll('_', ' ')
  return texto.charAt(0).toUpperCase() + texto.slice(1)
}

const PATRON_INSTANTE = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}/

/**
 * Valor de un campo, listo para leer. Los decimales llegan como texto y se muestran tal
 * cual: son la cifra exacta que se guardó (RN-18). Un dato ausente **no** se muestra como
 * cero, que significaría otra cosa.
 */
export function presentarValor(valor: unknown): string {
  if (valor === null || valor === undefined) return 'Sin valor'
  if (typeof valor === 'boolean') return valor ? 'Sí' : 'No'
  if (typeof valor === 'number') return String(valor)
  if (typeof valor === 'string') {
    if (!valor) return 'Sin valor'
    return PATRON_INSTANTE.test(valor) ? valor.replace('T', ' ').slice(0, 16) : valor
  }
  return JSON.stringify(valor, null, 2)
}

/** `true` si el valor se muestra en varias líneas (una lista o un objeto). */
export function esValorExtenso(valor: unknown): boolean {
  return typeof valor === 'object' && valor !== null
}
