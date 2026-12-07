// Ayudas de prueba: simulan GET /api/v1/salud sin red real.
import { vi } from 'vitest'
import type { EstadoSalud } from '../types/salud'

export const SALUD_CORRECTA: EstadoSalud = {
  estado: 'ok',
  base_datos: 'ok',
  revision_migracion: '0001',
  archivos: 'ok',
}

/** Respuesta JSON nueva en cada llamada (un cuerpo de Response solo se puede leer una vez). */
export function respuestaJson(cuerpo: unknown, estado = 200): Response {
  return new Response(JSON.stringify(cuerpo), {
    status: estado,
    headers: { 'Content-Type': 'application/json' },
  })
}

/** Sustituye fetch por una respuesta de salud fija. restoreMocks lo restaura tras cada prueba. */
export function simularSalud(cuerpo: EstadoSalud = SALUD_CORRECTA, estado = 200) {
  return vi.spyOn(globalThis, 'fetch').mockImplementation(() => Promise.resolve(respuestaJson(cuerpo, estado)))
}
