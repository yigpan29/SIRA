import { useCallback, useEffect, useState } from 'react'
import { RefreshCw } from 'lucide-react'
import { ErrorApi } from '../../api/cliente'
import { consultarSalud } from '../../api/salud'
import type { EstadoSalud } from '../../types/salud'
import estilos from './EstadoServicios.module.css'
import tooltip from '../ui/Tooltip.module.css'

type Estado =
  | { fase: 'cargando' }
  | { fase: 'listo'; salud: EstadoSalud }
  | { fase: 'sin-conexion' }
  | { fase: 'error-servidor' }

function describir(estado: Estado): { texto: string; correcto: boolean | null } {
  if (estado.fase === 'cargando') return { texto: 'Verificando conexión…', correcto: null }
  if (estado.fase === 'sin-conexion') return { texto: 'Sin conexión con el servidor', correcto: false }
  if (estado.fase === 'error-servidor') return { texto: 'El servidor respondió con un error', correcto: false }
  const { salud } = estado
  if (salud.base_datos === 'error') return { texto: 'Base de datos sin conexión', correcto: false }
  if (salud.archivos === 'error') return { texto: 'Almacenamiento de archivos no disponible', correcto: false }
  return { texto: 'Servicios conectados', correcto: true }
}

interface PropsEstadoServicios {
  /** Menú contraído: solo el indicador; el texto queda para lectores de pantalla y como tooltip. */
  compacto?: boolean
}

/** Estado real de la conexión con el backend (GET /api/v1/salud, issue 01). */
export function EstadoServicios({ compacto = false }: PropsEstadoServicios) {
  const [estado, setEstado] = useState<Estado>({ fase: 'cargando' })

  const consultar = useCallback((senal?: AbortSignal) => {
    consultarSalud(senal)
      .then((salud) => setEstado({ fase: 'listo', salud }))
      .catch((error: unknown) => {
        if (error instanceof DOMException && error.name === 'AbortError') return
        // Con código HTTP, el servidor respondió (500, respuesta inválida…); sin él, no hubo conexión.
        const respondio = error instanceof ErrorApi && error.estadoHttp !== null
        setEstado({ fase: respondio ? 'error-servidor' : 'sin-conexion' })
      })
  }, [])

  useEffect(() => {
    const controlador = new AbortController()
    consultar(controlador.signal)
    return () => controlador.abort()
  }, [consultar])

  const { texto, correcto } = describir(estado)
  const clase = correcto === null ? estilos.pendiente : correcto ? estilos.correcto : estilos.fallo

  return (
    <div className={estilos.estado} role="status" data-compacto={compacto || undefined}>
      {compacto ? (
        <>
          <span className={`${estilos.indicador} ${tooltip.anfitrion}`} aria-hidden="true">
            <span className={`${estilos.punto} ${clase}`} />
            <span className={`${tooltip.tooltip} ${tooltip.derecha}`}>{texto}</span>
          </span>
          <span className="solo-lectores">{texto}</span>
        </>
      ) : (
        <>
          <span className={`${estilos.punto} ${clase}`} aria-hidden="true" />
          <span className={estilos.texto}>{texto}</span>
        </>
      )}
      <button
        type="button"
        className={estilos.verificar}
        aria-label="Verificar la conexión de nuevo"
        // aria-disabled (no disabled): el botón conserva el foco del teclado mientras consulta.
        aria-disabled={estado.fase === 'cargando' || undefined}
        onClick={() => {
          if (estado.fase === 'cargando') return
          setEstado({ fase: 'cargando' })
          consultar()
        }}
      >
        <RefreshCw aria-hidden="true" size={14} />
      </button>
    </div>
  )
}
