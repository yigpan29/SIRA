import { useMemo, type ReactNode } from 'react'
import { consultarAlertas } from '../../api/panel'
import { useConsulta } from '../../hooks/useConsulta'
import { ContextoAlertasReact } from './contextoAlertas'

/**
 * Alertas vigentes de existencias para toda la aplicación (RF-08).
 *
 * Se consultan una vez al entrar y se vuelven a consultar cuando una operación cambia las
 * existencias: la pantalla que registra una salida, un ajuste o una entrada confirmada
 * llama a `recargar`. No hay sondeo periódico ni tarea de fondo; tampoco los necesita,
 * porque el estado de cada producto se calcula en la consulta (PRD §9) y lo único que
 * puede cambiarlo es un movimiento hecho desde aquí.
 *
 * Si la consulta falla, la campana se queda sin contador en lugar de mostrar un 0: no
 * saber cuántas alertas hay no es lo mismo que no haber ninguna.
 */
export function ProveedorAlertas({ children }: { children: ReactNode }) {
  const consulta = useConsulta((senal) => consultarAlertas(undefined, senal), [])
  const valor = useMemo(
    () => ({ alertas: consulta.datos, recargar: consulta.recargar }),
    [consulta.datos, consulta.recargar],
  )
  return <ContextoAlertasReact.Provider value={valor}>{children}</ContextoAlertasReact.Provider>
}
