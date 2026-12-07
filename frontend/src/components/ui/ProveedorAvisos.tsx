import { useCallback, useEffect, useMemo, useRef, useState, type FocusEvent, type ReactNode } from 'react'
import { CircleAlert, CircleCheck, Info, X } from 'lucide-react'
import { ContextoAvisosReact, DURACION_AVISO_MS, type NuevoAviso, type TonoAviso } from './contextoAvisos'
import estilos from './ProveedorAvisos.module.css'

interface Aviso extends NuevoAviso {
  id: number
}

const ICONOS: Record<TonoAviso, ReactNode> = {
  exito: <CircleCheck aria-hidden="true" size={20} />,
  error: <CircleAlert aria-hidden="true" size={20} />,
  info: <Info aria-hidden="true" size={20} />,
}

interface PropsElementoAviso {
  aviso: Aviso
  alRetirar: (id: number) => void
}

/**
 * Un aviso. Los de éxito e información se retiran solos tras DURACION_AVISO_MS; el
 * plazo se detiene mientras el puntero o el foco están sobre el aviso y vuelve a empezar
 * al salir, para que dé tiempo a leerlo. Los errores solo se cierran a mano.
 */
function ElementoAviso({ aviso, alRetirar }: PropsElementoAviso) {
  const [pausado, setPausado] = useState(false)
  const { id, tono } = aviso

  useEffect(() => {
    if (tono === 'error' || pausado) return
    const temporizador = window.setTimeout(() => alRetirar(id), DURACION_AVISO_MS)
    return () => window.clearTimeout(temporizador)
  }, [id, tono, pausado, alRetirar])

  const alPerderFoco = (evento: FocusEvent<HTMLDivElement>) => {
    if (!evento.currentTarget.contains(evento.relatedTarget)) setPausado(false)
  }

  return (
    <div
      className={`${estilos.aviso} ${estilos[tono]}`}
      role={tono === 'error' ? 'alert' : undefined}
      onMouseEnter={() => setPausado(true)}
      onMouseLeave={() => setPausado(false)}
      onFocus={() => setPausado(true)}
      onBlur={alPerderFoco}
    >
      <span className={estilos.icono}>{ICONOS[tono]}</span>
      <div>
        <p className={estilos.mensaje}>{aviso.mensaje}</p>
        {aviso.detalle && <p className={estilos.detalle}>{aviso.detalle}</p>}
      </div>
      <button type="button" className={estilos.cerrar} onClick={() => alRetirar(id)} aria-label="Cerrar aviso">
        <X aria-hidden="true" size={16} />
      </button>
    </div>
  )
}

export function ProveedorAvisos({ children }: { children: ReactNode }) {
  const [avisos, setAvisos] = useState<Aviso[]>([])
  const siguienteId = useRef(1)

  const retirar = useCallback((id: number) => {
    setAvisos((actuales) => actuales.filter((aviso) => aviso.id !== id))
  }, [])

  const avisar = useCallback((nuevo: NuevoAviso) => {
    const id = siguienteId.current++
    setAvisos((actuales) => [...actuales, { ...nuevo, id }])
  }, [])

  const valor = useMemo(() => ({ avisar }), [avisar])

  const errores = avisos.filter((aviso) => aviso.tono === 'error')
  const informativos = avisos.filter((aviso) => aviso.tono !== 'error')

  return (
    <ContextoAvisosReact.Provider value={valor}>
      {children}
      <section className={estilos.region} aria-label="Avisos">
        {/* Los errores (role="alert") van fuera de la zona educada para no anunciarse dos veces. */}
        <div className={estilos.grupo}>
          {errores.map((aviso) => (
            <ElementoAviso key={aviso.id} aviso={aviso} alRetirar={retirar} />
          ))}
        </div>
        <div className={estilos.grupo} aria-live="polite">
          {informativos.map((aviso) => (
            <ElementoAviso key={aviso.id} aviso={aviso} alRetirar={retirar} />
          ))}
        </div>
      </section>
    </ContextoAvisosReact.Provider>
  )
}
