// Cliente HTTP mínimo para la API REST del backend (prefijo /api/v1).
// En Docker, nginx reenvía /api al backend; en desarrollo lo hace el proxy de Vite.
//
// Sesión (issue 03, specs/api.md): la cookie `sira_sesion` es HttpOnly y el navegador la
// envía sola (`credentials: 'same-origin'`); el frontend nunca la lee. Las peticiones que
// modifican datos llevan la cabecera `X-CSRF-Token` con el token de la sesión, que se
// guarda solo en memoria (este módulo) y se recupera con GET /sesion al recargar.

export const PREFIJO_API = '/api/v1'

const MENSAJE_SIN_CONEXION = 'No se pudo conectar con el servidor.'

/** Error de validación de un campo, tal como lo devuelve el backend en los 422. */
export interface ErrorCampo {
  campo: string
  mensaje: string
}

interface DatosErrorApi {
  /** `detail` del cuerpo de error del backend, si venía (ya está en español). */
  detalle?: string | null
  errores?: ErrorCampo[]
  /** Segundos de la cabecera `Retry-After` (respuestas 429). */
  reintentarEnSegundos?: number | null
}

export class ErrorApi extends Error {
  /** `null` cuando no hubo respuesta del servidor (sin conexión). */
  readonly estadoHttp: number | null
  readonly detalle: string | null
  readonly errores: ErrorCampo[]
  readonly reintentarEnSegundos: number | null

  constructor(mensaje: string, estadoHttp: number | null, datos: DatosErrorApi = {}) {
    super(mensaje)
    this.name = 'ErrorApi'
    this.estadoHttp = estadoHttp
    this.detalle = datos.detalle ?? null
    this.errores = datos.errores ?? []
    this.reintentarEnSegundos = datos.reintentarEnSegundos ?? null
  }
}

// --- Almacén del token CSRF (solo en memoria) ---------------------------------------

let tokenCsrf: string | null = null

export function establecerTokenCsrf(token: string | null): void {
  tokenCsrf = token
}

export function obtenerTokenCsrf(): string | null {
  return tokenCsrf
}

// --- Aviso de sesión no válida -------------------------------------------------------

type OyenteSesionNoValida = () => void
const oyentesSesionNoValida = new Set<OyenteSesionNoValida>()

/**
 * Registra una función que se llama cuando un endpoint privado responde 401 (sesión
 * expirada o revocada). Devuelve la función para anular el registro.
 */
export function alSesionNoValida(oyente: OyenteSesionNoValida): () => void {
  oyentesSesionNoValida.add(oyente)
  return () => {
    oyentesSesionNoValida.delete(oyente)
  }
}

export type MetodoHttp = 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE'

/**
 * Endpoints públicos (specs/api.md): un 401 en ellos no significa que la sesión expiró.
 * En POST /sesion, un 401 son credenciales incorrectas.
 */
function esPublica(metodo: MetodoHttp, ruta: string): boolean {
  return ruta === '/salud' || (metodo === 'POST' && ruta === '/sesion')
}

function leerReintentarEn(respuesta: Response): number | null {
  const valor = respuesta.headers.get('Retry-After')
  if (valor === null || !/^\d+$/.test(valor.trim())) return null
  return Number.parseInt(valor, 10)
}

function esErrorCampo(valor: unknown): valor is ErrorCampo {
  if (typeof valor !== 'object' || valor === null) return false
  const posible = valor as Record<string, unknown>
  return typeof posible.campo === 'string' && typeof posible.mensaje === 'string'
}

/** Construye el error a partir del cuerpo `{detail, errores?}` del contrato, si se puede leer. */
async function errorDeRespuesta(respuesta: Response): Promise<ErrorApi> {
  let detalle: string | null = null
  let errores: ErrorCampo[] = []
  try {
    const cuerpo: unknown = await respuesta.json()
    if (typeof cuerpo === 'object' && cuerpo !== null) {
      const { detail, errores: lista } = cuerpo as Record<string, unknown>
      if (typeof detail === 'string' && detail.trim() !== '') detalle = detail
      if (Array.isArray(lista)) errores = lista.filter(esErrorCampo)
    }
  } catch {
    // Cuerpo vacío o que no es JSON: se usa el mensaje genérico.
  }
  const mensaje = detalle ?? `El servidor respondió con un error (${respuesta.status}).`
  return new ErrorApi(mensaje, respuesta.status, {
    detalle,
    errores,
    reintentarEnSegundos: respuesta.status === 429 ? leerReintentarEn(respuesta) : null,
  })
}

interface OpcionesSolicitud {
  aceptar?: string
  cuerpo?: unknown
  senal?: AbortSignal
  aceptarEstados?: number[]
  /** Cuerpo multiparte (carga de archivos). El navegador pone su propio Content-Type. */
  formulario?: FormData
}

/** Hace la petición y devuelve la respuesta si es correcta (o aceptada); si no, lanza ErrorApi. */
async function solicitar(metodo: MetodoHttp, ruta: string, opciones: OpcionesSolicitud): Promise<Response> {
  const cabeceras: Record<string, string> = { Accept: opciones.aceptar ?? 'application/json' }
  // Con FormData no se fija Content-Type: el navegador añade el `boundary` del multiparte.
  if (opciones.cuerpo !== undefined) cabeceras['Content-Type'] = 'application/json'
  // Token de la sesión con la que sale la petición: si cambia antes de la respuesta (se
  // inició o cerró sesión), un 401 de esta petición ya no habla de la sesión actual.
  const tokenAlEnviar = tokenCsrf
  // CSRF (RNF-02): solo en los métodos que modifican; nunca en GET.
  if (metodo !== 'GET' && tokenAlEnviar !== null) cabeceras['X-CSRF-Token'] = tokenAlEnviar

  let respuesta: Response
  try {
    respuesta = await fetch(`${PREFIJO_API}${ruta}`, {
      method: metodo,
      headers: cabeceras,
      body: opciones.formulario ?? (opciones.cuerpo === undefined ? undefined : JSON.stringify(opciones.cuerpo)),
      credentials: 'same-origin',
      signal: opciones.senal,
    })
  } catch (error) {
    if (error instanceof DOMException && error.name === 'AbortError') throw error
    throw new ErrorApi(MENSAJE_SIN_CONEXION, null)
  }

  const aceptados = opciones.aceptarEstados ?? []
  if (respuesta.ok || aceptados.includes(respuesta.status)) return respuesta

  const error = await errorDeRespuesta(respuesta)
  if (respuesta.status === 401 && !esPublica(metodo, ruta) && tokenCsrf === tokenAlEnviar) {
    tokenCsrf = null
    oyentesSesionNoValida.forEach((oyente) => oyente())
  }
  throw error
}

async function leerJson<T>(respuesta: Response): Promise<T> {
  try {
    return (await respuesta.json()) as T
  } catch {
    throw new ErrorApi('La respuesta del servidor no es válida.', respuesta.status)
  }
}

/**
 * Obtiene un recurso JSON con GET. Devuelve también el cuerpo de respuestas de error
 * cuando `aceptarEstados` lo permite (p. ej. 503 de salud con detalle por componente).
 */
export async function obtenerJson<T>(
  ruta: string,
  opciones: { aceptarEstados?: number[]; senal?: AbortSignal } = {},
): Promise<T> {
  const respuesta = await solicitar('GET', ruta, opciones)
  return leerJson<T>(respuesta)
}

/**
 * Envía una petición que modifica datos (POST, PUT, PATCH, DELETE), con cuerpo JSON
 * opcional y la cabecera `X-CSRF-Token`. Con `204 No Content` devuelve `undefined`.
 */
export async function enviar<T = void>(
  metodo: Exclude<MetodoHttp, 'GET'>,
  ruta: string,
  opciones: { cuerpo?: unknown; senal?: AbortSignal } = {},
): Promise<T> {
  const respuesta = await solicitar(metodo, ruta, opciones)
  // Sin contenido: el llamador declara T = void (o lo ignora).
  if (respuesta.status === 204) return undefined as T
  return leerJson<T>(respuesta)
}

/**
 * Envía un archivo como `multipart/form-data` (la carga de una factura, RF-19). Lleva el
 * token CSRF igual que cualquier otra petición que modifica datos.
 */
export async function enviarArchivo<T>(
  ruta: string,
  campo: string,
  archivo: File,
  opciones: { senal?: AbortSignal } = {},
): Promise<T> {
  const formulario = new FormData()
  formulario.append(campo, archivo, archivo.name)
  const respuesta = await solicitar('POST', ruta, { formulario, senal: opciones.senal })
  return leerJson<T>(respuesta)
}

export async function obtenerArchivo(ruta: string, senal?: AbortSignal): Promise<{ archivo: Blob; nombre: string | null }> {
  const respuesta = await solicitar('GET', ruta, { senal, aceptar: 'application/pdf, application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' })
  const archivo = await respuesta.blob()
  const disposicion = respuesta.headers.get('Content-Disposition') ?? ''
  const nombre = disposicion.match(/filename="([a-zA-Z0-9._-]+)"/)?.[1] ?? null
  return { archivo, nombre }
}
