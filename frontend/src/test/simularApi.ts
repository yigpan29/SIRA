// Ayudas de prueba: simulan la API del backend sin red real. Responden por método y ruta;
// lo que no está en la tabla responde 404. restoreMocks restaura fetch tras cada prueba.
import { vi } from 'vitest'
import type { SesionSalida } from '../types/sesion'
import { alertas, dashboard } from './datosPanel'
import { respuestaJson, SALUD_CORRECTA } from './simularSalud'

export const SESION_VALIDA: SesionSalida = {
  identificador: 'admin',
  expira_en: '2026-12-07T23:00:00Z',
  token_csrf: 'token-csrf-de-prueba',
}

export const DETALLE_SESION_NO_VALIDA = 'Tu sesión no es válida o expiró. Inicia sesión de nuevo.'

/** Respuesta 401 de un endpoint privado, como la devuelve el backend. */
export function respuestaSinSesion(): Response {
  return respuestaJson({ detail: DETALLE_SESION_NO_VALIDA }, 401)
}

/** Respuesta a una petición: puede inspeccionar las opciones de fetch y la consulta, devolver o rechazar. */
export type Manejador = (opciones: RequestInit | undefined, consulta: URLSearchParams) => Response | Promise<Response>

/** Clave de la tabla: "MÉTODO /api/v1/ruta", p. ej. "DELETE /api/v1/sesion". */
export type TablaApi = Record<string, Manejador>

/** Colección paginada vacía, como la devuelve el backend sin registros. */
export const PAGINA_VACIA = { elementos: [], total: 0, pagina: 1, por_pagina: 20, total_paginas: 1 }

const TABLA_POR_DEFECTO: TablaApi = {
  'GET /api/v1/salud': () => respuestaJson(SALUD_CORRECTA),
  // Módulos de la issue 04: sin registros por defecto (cada prueba añade los suyos).
  'GET /api/v1/productos': () => respuestaJson(PAGINA_VACIA),
  'GET /api/v1/proveedores': () => respuestaJson(PAGINA_VACIA),
  'GET /api/v1/categorias': () => respuestaJson([]),
  // Módulos de las issues 05 y 06: sin facturas cargadas ni registradas por defecto.
  'GET /api/v1/entradas': () => respuestaJson(PAGINA_VACIA),
  'GET /api/v1/entradas/conteos': () => respuestaJson([]),
  'GET /api/v1/facturas': () => respuestaJson(PAGINA_VACIA),
  'GET /api/v1/unidades': () => respuestaJson([]),
  // Issue 08: la campana consulta las alertas en cuanto hay sesión, y el dashboard es la
  // pantalla de inicio; sin registros, ningún producto requiere atención.
  'GET /api/v1/alertas': () => respuestaJson(alertas([])),
  'GET /api/v1/dashboard': () => respuestaJson(dashboard()),
  // Issue 09: el registro de auditoría, vacío mientras la prueba no registre eventos.
  'GET /api/v1/auditoria': () => respuestaJson(PAGINA_VACIA),
  'GET /api/v1/sesion': () => respuestaJson(SESION_VALIDA),
  'POST /api/v1/sesion': () => respuestaJson(SESION_VALIDA),
  'DELETE /api/v1/sesion': () => new Response(null, { status: 204 }),
}

/** Ruta sin la consulta (`?pagina=2`): la tabla se indexa por ruta; la consulta se lee con `consultaDe`. */
function rutaDe(entrada: RequestInfo | URL): string {
  if (typeof entrada === 'string') return entrada.split('?')[0]
  if (entrada instanceof URL) return entrada.pathname
  return new URL(entrada.url).pathname
}

/**
 * Sustituye fetch. Por defecto hay sesión válida (GET /sesion → 200) y servicios
 * conectados; `rutas` reemplaza o añade respuestas.
 */
export function simularApi(rutas: TablaApi = {}) {
  const tabla: TablaApi = { ...TABLA_POR_DEFECTO, ...rutas }
  return vi.spyOn(globalThis, 'fetch').mockImplementation(async (entrada, opciones) => {
    const metodo = (opciones?.method ?? 'GET').toUpperCase()
    const manejador = tabla[`${metodo} ${rutaDe(entrada)}`]
    if (!manejador) return respuestaJson({ detail: 'No encontrado.' }, 404)
    return manejador(opciones, consultaDe(entrada))
  })
}

/** Simula que no hay sesión: GET /sesion responde 401. */
export function simularSinSesion(rutas: TablaApi = {}) {
  return simularApi({ 'GET /api/v1/sesion': respuestaSinSesion, ...rutas })
}

/** Parámetros de consulta de una petición (`/api/v1/productos?activo=true` → `activo=true`). */
export function consultaDe(entrada: RequestInfo | URL): URLSearchParams {
  if (typeof entrada === 'string') return new URLSearchParams(entrada.split('?')[1] ?? '')
  if (entrada instanceof URL) return entrada.searchParams
  return new URL(entrada.url).searchParams
}

/** Una llamada registrada por el espía de fetch, ya interpretada. */
export interface LlamadaApi {
  consulta: URLSearchParams
  /** Cuerpo JSON enviado, ya interpretado; `undefined` si no hubo cuerpo. */
  cuerpo: unknown
  opciones: RequestInit | undefined
}

/** Llamadas a "MÉTODO /api/v1/ruta" (sin la consulta), en el orden en que se hicieron. */
export function llamadasA(espia: ReturnType<typeof simularApi>, clave: string): LlamadaApi[] {
  return espia.mock.calls
    .filter(([entrada, opciones]) => `${(opciones?.method ?? 'GET').toUpperCase()} ${rutaDe(entrada)}` === clave)
    .map(([entrada, opciones]) => ({
      consulta: consultaDe(entrada),
      cuerpo: typeof opciones?.body === 'string' ? (JSON.parse(opciones.body) as unknown) : undefined,
      opciones,
    }))
}

/** Cabeceras enviadas en una llamada simulada a fetch, como objeto plano. */
export function cabecerasDe(opciones: RequestInit | undefined): Record<string, string> {
  return Object.fromEntries(new Headers(opciones?.headers).entries())
}
