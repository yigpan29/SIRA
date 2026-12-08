// Ayudas de prueba: simulan la API del backend sin red real. Responden por método y ruta;
// lo que no está en la tabla responde 404. restoreMocks restaura fetch tras cada prueba.
import { vi } from 'vitest'
import type { SesionSalida } from '../types/sesion'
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

/** Respuesta a una petición: puede inspeccionar las opciones de fetch, devolver o rechazar. */
export type Manejador = (opciones: RequestInit | undefined) => Response | Promise<Response>

/** Clave de la tabla: "MÉTODO /api/v1/ruta", p. ej. "DELETE /api/v1/sesion". */
export type TablaApi = Record<string, Manejador>

const TABLA_POR_DEFECTO: TablaApi = {
  'GET /api/v1/salud': () => respuestaJson(SALUD_CORRECTA),
  'GET /api/v1/sesion': () => respuestaJson(SESION_VALIDA),
  'POST /api/v1/sesion': () => respuestaJson(SESION_VALIDA),
  'DELETE /api/v1/sesion': () => new Response(null, { status: 204 }),
}

function rutaDe(entrada: RequestInfo | URL): string {
  if (typeof entrada === 'string') return entrada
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
    return manejador(opciones)
  })
}

/** Simula que no hay sesión: GET /sesion responde 401. */
export function simularSinSesion(rutas: TablaApi = {}) {
  return simularApi({ 'GET /api/v1/sesion': respuestaSinSesion, ...rutas })
}

/** Cabeceras enviadas en una llamada simulada a fetch, como objeto plano. */
export function cabecerasDe(opciones: RequestInit | undefined): Record<string, string> {
  return Object.fromEntries(new Headers(opciones?.headers).entries())
}
