import { ErrorApi } from '../../api/cliente'

/** Archivo que espera la respuesta de la persona porque ya está en otra entrada (RF-25). */
export interface ArchivoPendiente {
  archivo: File
  mensaje: string
}

/** El 409 de archivo repetido llega ligado al campo `archivo`; otros 409 no. */
export function esArchivoRepetido(motivo: unknown): motivo is ErrorApi {
  return (
    motivo instanceof ErrorApi &&
    motivo.estadoHttp === 409 &&
    motivo.errores.some((error) => error.campo === 'archivo')
  )
}
