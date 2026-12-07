import { useCallback, useSyncExternalStore } from 'react'

/** Indica si se cumple una media query, y se actualiza cuando cambia. */
export function useConsultaMedia(consulta: string): boolean {
  // Suscripción estable: solo se rehace si cambia la consulta, no en cada renderizado.
  const suscribir = useCallback(
    (avisar: () => void) => {
      const lista = window.matchMedia(consulta)
      lista.addEventListener('change', avisar)
      return () => lista.removeEventListener('change', avisar)
    },
    [consulta],
  )
  return useSyncExternalStore(
    suscribir,
    () => window.matchMedia(consulta).matches,
    () => false,
  )
}
