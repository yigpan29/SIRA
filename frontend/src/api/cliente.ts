// Cliente HTTP mínimo para la API REST del backend (prefijo /api/v1).
// En Docker, nginx reenvía /api al backend; en desarrollo lo hace el proxy de Vite.

export const PREFIJO_API = '/api/v1'

export class ErrorApi extends Error {
  readonly estadoHttp: number | null

  constructor(mensaje: string, estadoHttp: number | null) {
    super(mensaje)
    this.name = 'ErrorApi'
    this.estadoHttp = estadoHttp
  }
}

/**
 * Obtiene un recurso JSON. Devuelve también el cuerpo de respuestas de error
 * cuando `aceptarError` lo permite (p. ej. 503 de salud con detalle por componente).
 */
export async function obtenerJson<T>(
  ruta: string,
  opciones: { aceptarEstados?: number[]; senal?: AbortSignal } = {},
): Promise<T> {
  let respuesta: Response
  try {
    respuesta = await fetch(`${PREFIJO_API}${ruta}`, {
      headers: { Accept: 'application/json' },
      signal: opciones.senal,
    })
  } catch (error) {
    if (error instanceof DOMException && error.name === 'AbortError') throw error
    throw new ErrorApi('No se pudo conectar con el servidor.', null)
  }
  const aceptados = opciones.aceptarEstados ?? []
  if (!respuesta.ok && !aceptados.includes(respuesta.status)) {
    throw new ErrorApi(`El servidor respondió con un error (${respuesta.status}).`, respuesta.status)
  }
  try {
    return (await respuesta.json()) as T
  } catch {
    throw new ErrorApi('La respuesta del servidor no es válida.', respuesta.status)
  }
}
