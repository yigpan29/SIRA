import { createContext, useContext } from 'react'
import type { Alertas } from '../../types/alertas'

export interface ContextoAlertas {
  /**
   * Alertas vigentes y su contador. `null` mientras se carga la primera vez o si la
   * consulta falla: entonces la campana no muestra contador. Nunca se inventan alertas
   * ni se deja un cero que pareciera «todo en orden» (AGENTS §1.3).
   */
  alertas: Alertas | null
  /**
   * Vuelve a consultar `GET /alertas`. Lo llama cada operación que cambia existencias
   * —una salida, un ajuste, una entrada confirmada— para que el contador de la barra
   * corresponda a lo que acaba de pasar (RN-22).
   */
  recargar: () => void
}

export const ContextoAlertasReact = createContext<ContextoAlertas | null>(null)

/**
 * Alertas de existencias compartidas por la campana y por quien las invalida.
 *
 * Fuera del proveedor devuelve un contexto inerte en lugar de fallar: así una pantalla se
 * puede renderizar en una prueba sin montar el layout, y pedir una recarga simplemente no
 * hace nada.
 */
export function useAlertas(): ContextoAlertas {
  return useContext(ContextoAlertasReact) ?? { alertas: null, recargar: () => {} }
}
