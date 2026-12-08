import { useCallback, useEffect, useState } from 'react'
import { ErrorApi } from '../api/cliente'

interface Resultado<T> {
  /** Petición a la que corresponde este resultado. */
  clave: string
  datos: T | null
  error: string | null
  estadoError: number | null
}

export interface EstadoConsulta<T> {
  /** Últimos datos recibidos; se conservan mientras se recarga, para no vaciar la pantalla. */
  datos: T | null
  cargando: boolean
  error: string | null
  /** Estado HTTP del último error (p. ej. 404), o null. */
  estadoError: number | null
  recargar: () => void
}

/**
 * Carga datos del backend y los vuelve a cargar cuando cambian `dependencias` o al llamar a
 * `recargar`. Cancela la petición anterior (AbortController) para que una respuesta tardía
 * no pise a la más reciente.
 *
 * Decisión de la issue 04: sin biblioteca de consultas HTTP (AGENTS §13.4). `api/cliente.ts`
 * y este hook cubren los listados y detalles de los módulos.
 */
export function useConsulta<T>(
  cargar: (senal: AbortSignal) => Promise<T>,
  dependencias: readonly unknown[],
): EstadoConsulta<T> {
  const [version, setVersion] = useState(0)
  const clave = JSON.stringify([...dependencias, version])
  const [resultado, setResultado] = useState<Resultado<T>>({ clave: '', datos: null, error: null, estadoError: null })

  useEffect(() => {
    const controlador = new AbortController()
    cargar(controlador.signal)
      .then((datos) => {
        if (!controlador.signal.aborted) setResultado({ clave, datos, error: null, estadoError: null })
      })
      .catch((motivo: unknown) => {
        if (controlador.signal.aborted) return
        setResultado({
          clave,
          datos: null,
          error: motivo instanceof Error && motivo.message ? motivo.message : 'No se pudieron cargar los datos.',
          estadoError: motivo instanceof ErrorApi ? motivo.estadoHttp : null,
        })
      })
    return () => controlador.abort()
    // `cargar` es una función nueva en cada render: la consulta depende solo de `clave`.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [clave])

  const recargar = useCallback(() => setVersion((v) => v + 1), [])
  const cargando = resultado.clave !== clave
  return {
    datos: resultado.datos,
    cargando,
    // Mientras se recarga no se muestra el error anterior.
    error: cargando ? null : resultado.error,
    estadoError: cargando ? null : resultado.estadoError,
    recargar,
  }
}
