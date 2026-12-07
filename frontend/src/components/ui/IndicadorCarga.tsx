import { LoaderCircle } from 'lucide-react'
import estilos from './IndicadorCarga.module.css'

interface PropsIndicadorCarga {
  /** Texto visible que describe qué se está cargando. */
  texto?: string
}

export function IndicadorCarga({ texto = 'Cargando…' }: PropsIndicadorCarga) {
  return (
    <div className={estilos.indicador} role="status">
      <LoaderCircle className={estilos.girando} aria-hidden="true" size={20} />
      <span>{texto}</span>
    </div>
  )
}
