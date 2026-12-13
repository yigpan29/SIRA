import { FileClock, Minus, Sparkles, TrendingDown, TrendingUp } from 'lucide-react'
import { Insignia } from '../../components/ui/Insignia'
import type { EstadoEntrada, TipoCoincidencia, VariacionCosto } from '../../types/entradas'
import { PRESENTACION_COINCIDENCIA, PRESENTACION_ESTADO_ENTRADA } from './presentacionEntrada'
import { textoPorcentaje } from './presentacionCosto'

/** Insignias de las entradas. Todas llevan texto e icono: nunca solo color (PRD §11). */

export function InsigniaEstadoEntrada({ estado }: { estado: EstadoEntrada }) {
  const { texto, tono, icono } = PRESENTACION_ESTADO_ENTRADA[estado]
  return (
    <Insignia tono={tono} icono={icono}>
      {texto}
    </Insignia>
  )
}

/** Qué encontró el catálogo para lo que nombra la factura (RF-23). */
export function InsigniaCoincidencia({ tipo, motivo }: { tipo: TipoCoincidencia; motivo?: string | null }) {
  const { texto, tono, icono } = PRESENTACION_COINCIDENCIA[tipo]
  return (
    <Insignia tono={tono} icono={icono}>
      {motivo && tipo === 'EXACTA' ? `${texto} · ${motivo}` : texto}
    </Insignia>
  )
}

/** Marca una línea que el documento presenta como promoción o bonificación (RF-41). */
export function InsigniaPromocion() {
  return (
    <Insignia tono="info" icono={<Sparkles />}>
      Promoción
    </Insignia>
  )
}

/** La factura está cargada y todavía no se ha leído. */
export function InsigniaPendienteLectura() {
  return (
    <Insignia tono="neutro" icono={<FileClock />}>
      Sin leer
    </Insignia>
  )
}

/** Insignia de la variación: siempre con texto e icono, nunca solo color (PRD §11). */
export function InsigniaVariacion({ variacion }: { variacion: VariacionCosto }) {
  if (variacion.sentido === 'PROMOCIONAL') return null
  if (variacion.sentido === 'SIN_REFERENCIA') {
    return (
      <Insignia tono="info" icono={<Minus />}>
        Primer costo
      </Insignia>
    )
  }
  if (variacion.sentido === 'IGUAL') {
    return (
      <Insignia tono="neutro" icono={<Minus />}>
        Sin cambio
      </Insignia>
    )
  }
  const sube = variacion.sentido === 'AUMENTO'
  return (
    <Insignia tono={sube ? 'critico' : 'exito'} icono={sube ? <TrendingUp /> : <TrendingDown />}>
      {sube ? 'Sube' : 'Baja'} {textoPorcentaje(variacion)}
    </Insignia>
  )
}
