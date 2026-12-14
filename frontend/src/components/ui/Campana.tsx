import { useEffect, useId, useRef, useState } from 'react'
import { Bell, CircleAlert, PackageX, TriangleAlert } from 'lucide-react'
import { Link } from 'react-router'
import type { Alertas } from '../../types/alertas'
import { conUnidad } from '../../lib/cantidades'
import { Insignia } from './Insignia'
import estilos from './Campana.module.css'

interface PropsCampana {
  /**
   * Alertas vigentes calculadas por el backend (RF-08). `null` mientras se cargan o si la
   * consulta falló: entonces no hay contador y el panel lo dice. No se inventan alertas y
   * tampoco se muestra un 0 que pareciera «todo en orden».
   */
  alertas: Alertas | null
}

export const MAXIMO_CONTADOR = 99

function textoContador(cantidad: number): string {
  return cantidad > MAXIMO_CONTADOR ? `${MAXIMO_CONTADOR}+` : String(cantidad)
}

/**
 * Campana de alertas internas de existencias (RF-08).
 *
 * El contador es `total`, no la longitud de la lista: el panel muestra las más urgentes y
 * el pie lleva al listado completo con el filtro ya aplicado. Cada alerta enlaza con la
 * ficha de su producto, que es donde se registra la reposición.
 *
 * El nivel llega calculado (`services/alertas`) y se presenta con icono y texto: el estado
 * nunca depende solo del color (PRD §11, RN-25).
 */
export function Campana({ alertas }: PropsCampana) {
  const [abierta, setAbierta] = useState(false)
  const contenedor = useRef<HTMLDivElement>(null)
  const boton = useRef<HTMLButtonElement>(null)
  const idPanel = useId()
  const cantidad = alertas?.total ?? 0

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
    cantidad > 0
      ? `Alertas de existencias: ${cantidad} vigente${cantidad === 1 ? '' : 's'}`
      : 'Alertas de existencias'
  const cerrar = () => setAbierta(false)

  return (
    <div
      className={estilos.campana}
      ref={contenedor}
      onBlur={(evento) => {
        // Con teclado: si el foco sale del botón y del panel, el panel se cierra.
        if (abierta && evento.relatedTarget && !evento.currentTarget.contains(evento.relatedTarget))
          setAbierta(false)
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
            No se pudieron consultar las alertas. Vuelve a abrir la campana o recarga la página.
          </p>
        )}
        {alertas !== null && alertas.total === 0 && (
          <p className={estilos.mensaje}>
            Ningún producto está agotado ni por debajo de su punto de reorden.
          </p>
        )}
        {alertas !== null && alertas.alertas.length > 0 && (
          <>
            <ul className={estilos.lista}>
              {alertas.alertas.map((alerta) => (
                <li key={alerta.producto_id}>
                  <Link
                    to={`/productos/${alerta.producto_id}`}
                    className={estilos.alerta}
                    onClick={cerrar}
                  >
                    <span className={estilos.tituloAlerta}>{alerta.nombre}</span>
                    <span className={estilos.detalle}>
                      {alerta.estado === 'AGOTADO'
                        ? `Sin existencias · punto de reorden ${conUnidad(alerta.punto_reorden, alerta.unidad_base.abreviatura)}`
                        : `${conUnidad(alerta.existencias, alerta.unidad_base.abreviatura)} · faltan ${conUnidad(alerta.faltante, alerta.unidad_base.abreviatura)} para el punto de reorden`}
                    </span>
                    {alerta.nivel === 'CRITICA' ? (
                      <Insignia tono="critico" icono={<CircleAlert />}>
                        Crítica
                      </Insignia>
                    ) : (
                      <Insignia tono="advertencia" icono={<TriangleAlert />}>
                        Advertencia
                      </Insignia>
                    )}
                  </Link>
                </li>
              ))}
            </ul>
            <div className={estilos.pie}>
              {alertas.total > alertas.alertas.length && (
                <p className={estilos.resto}>
                  Se muestran las {alertas.alertas.length} más urgentes de {alertas.total}.
                </p>
              )}
              {alertas.criticas > 0 && (
                <Link to="/productos?existencias=AGOTADO" className={estilos.enlacePie} onClick={cerrar}>
                  <PackageX aria-hidden="true" size={14} />
                  Ver {alertas.criticas === 1 ? 'el producto agotado' : `los ${alertas.criticas} agotados`}
                </Link>
              )}
              {alertas.advertencias > 0 && (
                <Link
                  to="/productos?existencias=REABASTECER"
                  className={estilos.enlacePie}
                  onClick={cerrar}
                >
                  <TriangleAlert aria-hidden="true" size={14} />
                  Ver{' '}
                  {alertas.advertencias === 1
                    ? 'el producto por reabastecer'
                    : `los ${alertas.advertencias} por reabastecer`}
                </Link>
              )}
            </div>
          </>
        )}
      </div>
    </div>
  )
}
