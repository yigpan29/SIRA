/**
 * Primera capa de validación de la factura (RF-19, AGENTS §6).
 *
 * Comprueba lo que se puede saber antes de enviar nada: extensión, tipo declarado y
 * tamaño. Sirve para dar una respuesta inmediata y para no subir en balde un archivo
 * que el servidor rechazaría.
 *
 * **La autoridad es el backend**, que además mira el contenido real del archivo: un PDF
 * falso pasa esta comprobación y no pasa la suya.
 */

export const TIPOS_ADMITIDOS = ['application/pdf', 'image/jpeg', 'image/png'] as const
export const EXTENSIONES_ADMITIDAS = ['.pdf', '.jpg', '.jpeg', '.png'] as const

/** Lo que acepta el `<input type="file">`, con tipo y extensión por si el sistema no asigna tipo. */
export const ACEPTA = [...TIPOS_ADMITIDOS, ...EXTENSIONES_ADMITIDAS].join(',')

/** Límite inicial del PRD (RNF-04). El backend aplica el suyo, configurable. */
export const MAXIMO_MB = 20
const MAXIMO_BYTES = MAXIMO_MB * 1024 * 1024

const NOMBRES_TIPO: Record<string, string> = {
  'application/pdf': 'PDF',
  'image/jpeg': 'JPEG',
  'image/png': 'PNG',
}

/** "1.4 MB", "870 kB": tamaño legible, con el punto decimal de es-PA, como el resto de cifras. */
export function formatearTamano(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`
  if (bytes < 1024 * 1024) return `${Math.round(bytes / 1024)} kB`
  return `${(bytes / (1024 * 1024)).toLocaleString('es-PA', { maximumFractionDigits: 1 })} MB`
}

export function nombreDeTipo(tipoMime: string): string {
  return NOMBRES_TIPO[tipoMime] ?? 'documento'
}

function extensionDe(nombre: string): string {
  const punto = nombre.lastIndexOf('.')
  return punto === -1 ? '' : nombre.slice(punto).toLowerCase()
}

/** `null` si el archivo se puede enviar; si no, el motivo en español, listo para mostrar. */
export function validarArchivo(archivo: File): string | null {
  const extension = extensionDe(archivo.name)
  const extensionConocida = (EXTENSIONES_ADMITIDAS as readonly string[]).includes(extension)
  const tipoConocido = (TIPOS_ADMITIDOS as readonly string[]).includes(archivo.type)
  // Algunos sistemas no asignan tipo al arrastrar: entonces decide la extensión.
  if (!extensionConocida || (archivo.type !== '' && !tipoConocido)) {
    return `«${archivo.name}» no es una factura en PDF, JPEG o PNG.`
  }
  if (archivo.size === 0) return `«${archivo.name}» está vacío.`
  if (archivo.size > MAXIMO_BYTES) {
    return `«${archivo.name}» mide ${formatearTamano(archivo.size)} y el límite es ${MAXIMO_MB} MB.`
  }
  return null
}
