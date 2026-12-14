// Reflejo de backend/app/schemas/auditoria.py (issue 09, RF-49 a RF-51).
// El registro es de solo lectura: no hay tipos de escritura porque no hay forma de
// crear, editar ni borrar un evento.

/** Entidades que el sistema audita (`services/auditoria.ENTIDADES`). */
export type EntidadAuditada = 'producto' | 'proveedor' | 'entrada' | 'categoria' | 'unidad_medida'

/** Acciones registradas (`services/auditoria.ACCIONES_POR_ENTIDAD`). */
export type AccionAuditada =
  | 'PRODUCTO_CREADO'
  | 'PRODUCTO_ACTUALIZADO'
  | 'PRODUCTO_DESACTIVADO'
  | 'PRODUCTO_REACTIVADO'
  | 'EXISTENCIAS_INICIALES'
  | 'ENTRADA_REGISTRADA'
  | 'SALIDA_REGISTRADA'
  | 'AJUSTE_REGISTRADO'
  | 'COSTO_REGISTRADO'
  | 'PROVEEDOR_CREADO'
  | 'PROVEEDOR_ACTUALIZADO'
  | 'PROVEEDOR_DESACTIVADO'
  | 'PROVEEDOR_REACTIVADO'
  | 'ENTRADA_CREADA'
  | 'ARCHIVO_SUSTITUIDO'
  | 'FACTURA_PROCESADA'
  | 'LECTURA_FALLIDA'
  | 'ENTRADA_CORREGIDA'
  | 'ENTRADA_CONFIRMADA'
  | 'ENTRADA_CANCELADA'
  | 'CATEGORIA_CREADA'
  | 'CATEGORIA_ACTUALIZADA'
  | 'UNIDAD_CREADA'
  | 'UNIDAD_ACTUALIZADA'

/** Un campo del evento con lo que valía antes y después (RF-50). */
export interface CambioAuditoria {
  campo: string
  /** `null` cuando el campo no tenía valor anterior (un alta, por ejemplo). */
  anterior: unknown
  posterior: unknown
  /** `false`: el campo acompaña al evento pero no cambió de valor. */
  cambio: boolean
}

export interface EventoAuditoria {
  id: number
  /** Instante en UTC; se presenta en la zona local (AGENTS §9). */
  fecha: string
  /** Identificador de la cuenta que ejecutó la operación. */
  actor: string
  accion: AccionAuditada
  entidad: EntidadAuditada
  entidad_id: number
  /** Nombre actual de la entidad afectada; `null` si ya no existe. */
  etiqueta_entidad: string | null
  campos_cambiados: number
}

export interface EventoAuditoriaDetalle extends EventoAuditoria {
  cambios: CambioAuditoria[]
}

export type OrdenAuditoria = 'fecha' | '-fecha'
