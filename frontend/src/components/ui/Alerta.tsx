import type { ReactNode } from 'react'
import { CircleAlert, CircleCheck, Info, TriangleAlert, X } from 'lucide-react'
import estilos from './Alerta.module.css'

export type TonoAlerta = 'error' | 'advertencia' | 'info' | 'exito'

const ICONOS: Record<TonoAlerta, ReactNode> = {
  error: <CircleAlert aria-hidden="true" size={20} />,
  advertencia: <TriangleAlert aria-hidden="true" size={20} />,
  info: <Info aria-hidden="true" size={20} />,
  exito: <CircleCheck aria-hidden="true" size={20} />,
}

interface PropsAlerta {
  tono: TonoAlerta
  titulo: string
  children?: ReactNode
  /** Acción de recuperación, p. ej. un botón "Reintentar". */
  accion?: ReactNode
  /** Si se indica, aparece una «x» para quitar el mensaje. */
  alCerrar?: () => void
  etiquetaCerrar?: string
}

/** Mensaje en línea. Los errores se anuncian de inmediato a lectores de pantalla. */
export function Alerta({ tono, titulo, children, accion, alCerrar, etiquetaCerrar = 'Cerrar' }: PropsAlerta) {
  const clases = `${estilos.alerta} ${estilos[tono]}${alCerrar ? ` ${estilos.descartable}` : ''}`
  return (
    <div className={clases} role={tono === 'error' ? 'alert' : 'status'}>
      <span className={estilos.icono}>{ICONOS[tono]}</span>
      <div className={estilos.cuerpo}>
        <p className={estilos.titulo}>{titulo}</p>
        {children && <div className={estilos.detalle}>{children}</div>}
      </div>
      {accion && <div className={estilos.accion}>{accion}</div>}
      {alCerrar && (
        <button type="button" className={estilos.cerrar} aria-label={etiquetaCerrar} title={etiquetaCerrar} onClick={alCerrar}>
          <X aria-hidden="true" size={16} />
        </button>
      )}
    </div>
  )
}
