import type { NuevoAviso } from '../../components/ui/contextoAvisos'
import { PRESENTACION_ESTADO } from '../productos/presentacionEstado'
import type { EstadoExistencias } from '../../types/inventario'

/** Los dos estados que generan alerta; el backend decide cuál es cada producto (RN-25). */
const CON_ALERTA: readonly EstadoExistencias[] = ['AGOTADO', 'REABASTECER']

/**
 * Aviso de que una operación cambió el estado de existencias de un producto (RF-08, RN-22).
 *
 * Se redacta con los dos estados que **devuelve el backend** en la respuesta de la
 * operación, no comparando existencias con el punto de reorden (RN-25): una salida, un
 * ajuste o una entrada confirmada informan del estado anterior y del posterior.
 *
 * Solo avisa cuando el estado cambió. Si no cambió, la operación ya se confirmó con su
 * propio aviso y repetir el estado sería ruido. Cuando el producto supera su punto de
 * reorden se dice que su alerta se resolvió, porque es lo que ocurre: las alertas se
 * calculan en consulta y desaparecen solas (RN-24).
 */
export function avisoCambioEstado(
  nombre: string,
  anterior: EstadoExistencias,
  posterior: EstadoExistencias,
): NuevoAviso | null {
  if (anterior === posterior) return null

  if (posterior === 'AGOTADO') {
    return {
      tono: 'info',
      mensaje: `${nombre} quedó agotado`,
      detalle: 'Tiene una alerta crítica en la campana hasta que vuelva a haber existencias.',
    }
  }
  if (posterior === 'REABASTECER') {
    return {
      tono: 'info',
      mensaje: `${nombre} está en su punto de reorden o por debajo`,
      detalle: 'Requiere reabastecimiento: su alerta ya aparece en la campana.',
    }
  }
  if (posterior === 'DISPONIBLE' && CON_ALERTA.includes(anterior)) {
    return {
      tono: 'exito',
      mensaje: `${nombre} superó su punto de reorden`,
      detalle: 'Su alerta de reabastecimiento se resolvió y sale de la campana.',
    }
  }
  // Activación o desactivación: el cambio no viene de un movimiento, pero si llegara se
  // informa con el texto del estado en lugar de callarlo.
  return {
    tono: 'info',
    mensaje: `${nombre}: ${PRESENTACION_ESTADO[posterior].texto.toLowerCase()}`,
  }
}

/** Un producto cuyo estado pudo cambiar en una operación de varias líneas. */
export interface CambioDeEstado {
  nombre: string
  anterior: EstadoExistencias
  posterior: EstadoExistencias
}

/**
 * Aviso único para una operación que toca varios productos a la vez: una entrada
 * confirmada (RF-32, RN-22).
 *
 * Con un solo cambio se redacta como cualquier otro; con varios se resume en un aviso en
 * lugar de apilar uno por línea, que es la forma segura de que no se lea ninguno. Las
 * líneas cuyo estado no cambió no se mencionan.
 */
export function avisoCambiosEstado(cambios: CambioDeEstado[]): NuevoAviso | null {
  const reales = cambios.filter((cambio) => cambio.anterior !== cambio.posterior)
  if (reales.length === 0) return null
  if (reales.length === 1) {
    const [cambio] = reales
    return avisoCambioEstado(cambio.nombre, cambio.anterior, cambio.posterior)
  }

  const resueltos = reales.filter(
    (cambio) => CON_ALERTA.includes(cambio.anterior) && !CON_ALERTA.includes(cambio.posterior),
  )
  const conAlerta = reales.filter(
    (cambio) => !CON_ALERTA.includes(cambio.anterior) && CON_ALERTA.includes(cambio.posterior),
  )
  const partes = [
    resueltos.length > 0 &&
      `${resueltos.length} ${resueltos.length === 1 ? 'producto superó' : 'productos superaron'} su punto de reorden`,
    conAlerta.length > 0 &&
      `${conAlerta.length} ${conAlerta.length === 1 ? 'quedó' : 'quedaron'} en su punto de reorden o por debajo`,
  ].filter((parte): parte is string => Boolean(parte))

  return {
    tono: conAlerta.length > 0 ? 'info' : 'exito',
    mensaje: `Cambió el estado de ${reales.length} productos`,
    detalle: partes.length > 0 ? `${partes.join(' y ')}. La campana ya está al día.` : undefined,
  }
}
