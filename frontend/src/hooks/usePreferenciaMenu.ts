import { useCallback, useEffect, useState } from 'react'

/** Preferencia del menú lateral en escritorio. En móvil el menú siempre es un panel superpuesto. */
export interface PreferenciaMenu {
  /** Solo iconos con tooltip (64 px) en lugar de iconos y nombres (240 px). */
  contraido: boolean
  /** El menú no ocupa espacio; la hoja de trabajo usa todo el ancho. */
  oculto: boolean
}

export const CLAVE_PREFERENCIA_MENU = 'sira.preferencias.menu'

export const PREFERENCIA_MENU_INICIAL: PreferenciaMenu = { contraido: false, oculto: false }

/** Lee la preferencia guardada. Un valor ausente, ilegible o de otra forma vuelve al inicial. */
export function leerPreferenciaMenu(): PreferenciaMenu {
  try {
    const guardado: unknown = JSON.parse(window.localStorage.getItem(CLAVE_PREFERENCIA_MENU) ?? 'null')
    if (
      typeof guardado === 'object' &&
      guardado !== null &&
      'contraido' in guardado &&
      'oculto' in guardado &&
      typeof guardado.contraido === 'boolean' &&
      typeof guardado.oculto === 'boolean'
    ) {
      return { contraido: guardado.contraido, oculto: guardado.oculto }
    }
  } catch {
    // JSON inválido o almacenamiento no disponible (modo privado, cuota): se usa el inicial.
  }
  return PREFERENCIA_MENU_INICIAL
}

/** Estado del menú lateral que se conserva al recargar la página (solo en este navegador). */
export function usePreferenciaMenu() {
  const [preferencia, setPreferencia] = useState<PreferenciaMenu>(leerPreferenciaMenu)

  useEffect(() => {
    try {
      window.localStorage.setItem(CLAVE_PREFERENCIA_MENU, JSON.stringify(preferencia))
    } catch {
      // Sin almacenamiento disponible la preferencia dura solo esta sesión; no es un error para la persona.
    }
  }, [preferencia])

  const alternarContraido = useCallback(() => setPreferencia((actual) => ({ ...actual, contraido: !actual.contraido })), [])
  const alternarOculto = useCallback(() => setPreferencia((actual) => ({ ...actual, oculto: !actual.oculto })), [])

  return { ...preferencia, alternarContraido, alternarOculto }
}
