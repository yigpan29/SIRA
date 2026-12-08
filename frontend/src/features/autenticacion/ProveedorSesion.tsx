import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { alSesionNoValida, ErrorApi, establecerTokenCsrf } from '../../api/cliente'
import { cerrarSesion, consultarSesion, iniciarSesion } from '../../api/sesion'
import { ContextoSesionReact, type EstadoSesion } from './contextoSesion'

function esCancelacion(error: unknown): boolean {
  return error instanceof DOMException && error.name === 'AbortError'
}

/**
 * Estado de la sesión (RF-01). La fuente de verdad es el servidor: al montar se consulta
 * GET /sesion y se vuelve a consultar cuando la ventana recupera el foco. Un 401 de
 * cualquier endpoint privado pasa a "sesión expirada".
 */
export function ProveedorSesion({ children }: { children: ReactNode }) {
  const [estado, setEstado] = useState<EstadoSesion>({ fase: 'verificando' })
  const estadoActual = useRef(estado)
  // Cambia con cada inicio o cierre de sesión: una verificación lanzada antes queda obsoleta
  // y su respuesta se descarta (p. ej. un GET en curso que llega después de cerrar sesión).
  const generacion = useRef(0)
  const revalidando = useRef(false)

  // En la fase de layout (síncrona con el commit): un foco que llegue justo después de
  // mostrar la sesión ya ve la fase nueva, no la anterior.
  useLayoutEffect(() => {
    estadoActual.current = estado
  }, [estado])

  // Las actualizaciones de estado ocurren al llegar la respuesta, nunca de forma síncrona.
  const verificar = useCallback((senal?: AbortSignal): Promise<void> => {
    const propia = generacion.current
    return consultarSesion(senal).then(
      (sesion) => {
        if (propia !== generacion.current) return
        // Recupera el token CSRF tras recargar la página (vive solo en memoria).
        establecerTokenCsrf(sesion.token_csrf)
        setEstado({ fase: 'autenticada', sesion })
      },
      (error: unknown) => {
        if (esCancelacion(error) || propia !== generacion.current) return
        if (error instanceof ErrorApi && error.estadoHttp === 401) {
          setEstado((previo) => {
            if (previo.fase === 'autenticada') return { fase: 'anonima', motivo: 'expirada' }
            if (previo.fase === 'anonima') return previo
            return { fase: 'anonima', motivo: null }
          })
          return
        }
        // Sin conexión o error del servidor: no se inventa una sesión ni se descarta la que había.
        const mensaje =
          error instanceof ErrorApi && error.estadoHttp === null
            ? 'No se pudo conectar con el servidor.'
            : 'El servidor respondió con un error. Inténtalo de nuevo en unos momentos.'
        setEstado((previo) => (previo.fase === 'autenticada' ? previo : { fase: 'error', mensaje }))
      },
    )
  }, [])

  // Verificación inicial.
  useEffect(() => {
    const controlador = new AbortController()
    void verificar(controlador.signal)
    return () => controlador.abort()
  }, [verificar])

  // Un 401 de un endpoint privado significa que la sesión expiró o se revocó.
  useEffect(
    () =>
      alSesionNoValida(() => {
        setEstado((previo) => (previo.fase === 'autenticada' ? { fase: 'anonima', motivo: 'expirada' } : previo))
      }),
    [],
  )

  // Al volver a la ventana (otra pestaña, suspensión del equipo…) se revalida la sesión.
  useEffect(() => {
    const revalidar = () => {
      if (document.visibilityState === 'hidden' || revalidando.current) return
      const { fase } = estadoActual.current
      if (fase !== 'autenticada' && fase !== 'error') return
      revalidando.current = true
      void verificar().finally(() => {
        revalidando.current = false
      })
    }
    document.addEventListener('visibilitychange', revalidar)
    window.addEventListener('focus', revalidar)
    return () => {
      document.removeEventListener('visibilitychange', revalidar)
      window.removeEventListener('focus', revalidar)
    }
  }, [verificar])

  const iniciar = useCallback(async (identificador: string, contrasena: string) => {
    const sesion = await iniciarSesion(identificador, contrasena)
    generacion.current += 1
    setEstado({ fase: 'autenticada', sesion })
  }, [])

  const cerrar = useCallback(async () => {
    try {
      await cerrarSesion()
    } catch (error) {
      // 401: la sesión ya no era válida; el aviso de sesión no válida ya pasó a "expirada".
      if (error instanceof ErrorApi && error.estadoHttp === 401) {
        generacion.current += 1
        return
      }
      throw error
    }
    generacion.current += 1
    setEstado({ fase: 'anonima', motivo: 'cerrada' })
  }, [])

  const reintentar = useCallback(() => {
    setEstado({ fase: 'verificando' })
    void verificar()
  }, [verificar])

  const valor = useMemo(() => ({ estado, iniciar, cerrar, reintentar }), [estado, iniciar, cerrar, reintentar])

  return <ContextoSesionReact.Provider value={valor}>{children}</ContextoSesionReact.Provider>
}
