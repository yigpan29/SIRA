import { useEffect, useId, useRef, useState } from 'react'
import { Bell, CircleAlert, TriangleAlert } from 'lucide-react'
import { Link } from 'react-router'
import type { AlertaExistencias } from '../../types/alertas'
import { Insignia } from './Insignia'
import estilos from './Campana.module.css'

interface PropsCampana {
  /**
   * Alertas vigentes calculadas por el backend (RF-08). `null` indica que la fuente de
   * alertas todavía no está disponible: no se muestra contador ni se inventan alertas.
   */
  alertas: AlertaExistencias[] | null
}

export const MAXIMO_CONTADOR = 99

function textoContador(cantidad: number): string {
  return cantidad > MAXIMO_CONTADOR ? `${MAXIMO_CONTADOR}+` : String(cantidad)
}

export function Campana({ alertas }: PropsCampana) {
  const [abierta, setAbierta] = useState(false)
  const contenedor = useRef<HTMLDivElement>(null)
  const boton = useRef<HTMLButtonElement>(null)
  const idPanel = useId()
  const cantidad = alertas?.length ?? 0

  useEffect(() => {
    if (!abierta) return
    const alPulsarTecla = (evento: KeyboardEvent) => {
      if (evento.key === 'Escape') {
        setAbierta(false)
        boton.current?.focus()
      }
    }
    const alPulsarFuera = (evento: PointerEvent) => {
      if (!contenedor.current?.contains(evento.target as Node)) setAbierta(false)
    }
    document.addEventListener('keydown', alPulsarTecla)
    document.addEventListener('pointerdown', alPulsarFuera)
    return () => {
      document.removeEventListener('keydown', alPulsarTecla)
      document.removeEventListener('pointerdown', alPulsarFuera)
    }
  }, [abierta])

  const etiqueta =
    cantidad > 0 ? `Alertas de existencias: ${cantidad} vigente${cantidad === 1 ? '' : 's'}` : 'Alertas de existencias'

  return (
    <div
      className={estilos.campana}
      ref={contenedor}
      onBlur={(evento) => {
        // Con teclado: si el foco sale del botón y del panel, el panel se cierra.
        if (abierta && evento.relatedTarget && !evento.currentTarget.contains(evento.relatedTarget)) setAbierta(false)
      }}
    >
      <button
        ref={boton}
        type="button"
        className={estilos.boton}
        aria-label={etiqueta}
        aria-expanded={abierta}
        aria-controls={idPanel}
        onClick={() => setAbierta((valor) => !valor)}
      >
        <Bell aria-hidden="true" size={22} />
        {cantidad > 0 && (
          <span className={estilos.contador} aria-hidden="true">
            {textoContador(cantidad)}
          </span>
        )}
      </button>

      <div id={idPanel} className={estilos.panel} hidden={!abierta}>
        <h2 className={estilos.tituloPanel}>Alertas de existencias</h2>
        {alertas === null && (
          <p className={estilos.mensaje}>
            Aquí aparecerán los productos agotados o por reabastecer cuando se active el control de puntos de reorden.
          </p>
        )}
        {alertas !== null && alertas.length === 0 && (
          <p className={estilos.mensaje}>Ningún producto está agotado ni por debajo de su punto de reorden.</p>
        )}
        {alertas !== null && alertas.length > 0 && (
          <ul className={estilos.lista}>
            {alertas.map((alerta) => {
              const contenido = (
                <>
                  <span className={estilos.tituloAlerta}>{alerta.titulo}</span>
                  {alerta.detalle && <span className={estilos.detalle}>{alerta.detalle}</span>}
                  {alerta.nivel === 'critica' ? (
                    <Insignia tono="critico" icono={<CircleAlert />}>
                      Crítica
                    </Insignia>
                  ) : (
                    <Insignia tono="advertencia" icono={<TriangleAlert />}>
                      Advertencia
                    </Insignia>
                  )}
                </>
              )
              return (
                <li key={alerta.id}>
                  {alerta.enlace ? (
                    <Link to={alerta.enlace} className={estilos.alerta} onClick={() => setAbierta(false)}>
                      {contenido}
                    </Link>
                  ) : (
                    <div className={estilos.alerta}>{contenido}</div>
                  )}
                </li>
              )
            })}
          </ul>
        )}
      </div>
    </div>
  )
}
