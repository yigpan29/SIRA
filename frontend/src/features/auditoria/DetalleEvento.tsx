import { Link } from 'react-router'
import { Alerta } from '../../components/ui/Alerta'
import { IndicadorCarga } from '../../components/ui/IndicadorCarga'
import { Insignia } from '../../components/ui/Insignia'
import { Modal } from '../../components/ui/Modal'
import { formatearFechaHora } from '../../lib/fechas'
import type { EventoAuditoriaDetalle } from '../../types/auditoria'
import {
  esValorExtenso,
  presentarAccion,
  presentarCampo,
  presentarEntidad,
  presentarValor,
} from './presentacionAuditoria'
import estilos from './PaginaAuditoria.module.css'

interface PropsDetalleEvento {
  abierto: boolean
  evento: EventoAuditoriaDetalle | null
  cargando: boolean
  error: string | null
  alCerrar: () => void
}

/** Ficha del producto afectado; el resto de entidades no tiene pantalla propia. */
function EnlaceEntidad({ evento }: { evento: EventoAuditoriaDetalle }) {
  const nombre = evento.etiqueta_entidad ?? `n.º ${evento.entidad_id}`
  if (evento.entidad === 'producto') {
    return <Link to={`/productos/${evento.entidad_id}`}>{nombre}</Link>
  }
  return <>{nombre}</>
}

/**
 * Detalle de un evento: quién, cuándo, sobre qué, y qué valía cada campo antes y después
 * (RF-50). Es solo lectura, igual que el registro: no hay nada que guardar ni deshacer.
 */
export function DetalleEvento({ abierto, evento, cargando, error, alCerrar }: PropsDetalleEvento) {
  const accion = evento ? presentarAccion(evento.accion) : null

  return (
    <Modal
      abierto={abierto}
      alCerrar={alCerrar}
      ancho="amplio"
      titulo={accion ? accion.etiqueta : 'Evento de auditoría'}
      descripcion={
        evento && (
          <span className={estilos.resumenEvento}>
            {formatearFechaHora(evento.fecha)} · {evento.actor} ·{' '}
            {presentarEntidad(evento.entidad)} <EnlaceEntidad evento={evento} />
          </span>
        )
      }
    >
      {cargando && <IndicadorCarga />}
      {error && <Alerta tono="error" titulo={error} />}
      {evento && !cargando && !error && (
        <>
          {evento.cambios.length === 0 ? (
            <p className={estilos.sinCambios}>
              Este evento deja constancia de la operación y no guarda valores de campos.
            </p>
          ) : (
            <table className={estilos.cambios}>
              <caption className={estilos.leyenda}>
                Valores anteriores y posteriores. Las filas marcadas son las que cambiaron.
              </caption>
              <thead>
                <tr>
                  <th scope="col">Campo</th>
                  <th scope="col">Antes</th>
                  <th scope="col">Después</th>
                </tr>
              </thead>
              <tbody>
                {evento.cambios.map((cambio) => (
                  <tr key={cambio.campo} data-cambio={cambio.cambio || undefined}>
                    <th scope="row">
                      {presentarCampo(cambio.campo)}
                      {cambio.cambio && (
                        <span className={estilos.marcaCambio} aria-label="Cambió en esta operación">
                          cambió
                        </span>
                      )}
                    </th>
                    <td>
                      {esValorExtenso(cambio.anterior) ? (
                        <pre className={estilos.valorExtenso}>{presentarValor(cambio.anterior)}</pre>
                      ) : (
                        <span className={cambio.anterior === null ? estilos.sinDato : undefined}>
                          {presentarValor(cambio.anterior)}
                        </span>
                      )}
                    </td>
                    <td>
                      {esValorExtenso(cambio.posterior) ? (
                        <pre className={estilos.valorExtenso}>{presentarValor(cambio.posterior)}</pre>
                      ) : (
                        <span className={cambio.posterior === null ? estilos.sinDato : undefined}>
                          {presentarValor(cambio.posterior)}
                        </span>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
          <p className={estilos.notaProteccion}>
            <Insignia tono="neutro">Solo lectura</Insignia>
            Los eventos no se editan ni se eliminan: quedan tal como se registraron.
          </p>
        </>
      )}
    </Modal>
  )
}
