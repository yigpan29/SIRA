import { CircleCheck, CircleDashed, EyeOff, Layers } from 'lucide-react'
import type { FiltroLineas, ResumenLineas } from './estadoLinea'
import estilos from './ResumenRevision.module.css'

/**
 * Cuántas líneas van y cuántas faltan, y el filtro para trabajarlas (RF-27).
 *
 * Cada contador filtra la tabla. Con una factura de cuarenta renglones, la revisión es
 * vaciar la cuenta de pendientes: poder quedarse solo con ellas es lo que convierte el
 * recorrido en una cola de trabajo. Los contadores salen de los requisitos que calcula el
 * backend, de modo que lo que dice «pendientes» es exactamente lo que impide confirmar.
 */
export function ResumenRevision({
  resumen,
  filtro,
  alFiltrar,
}: {
  resumen: ResumenLineas
  filtro: FiltroLineas
  alFiltrar: (filtro: FiltroLineas) => void
}) {
  const contadores = [
    {
      clave: 'TODAS' as const,
      texto: resumen.total === 1 ? '1 línea' : `${resumen.total} líneas`,
      icono: <Layers aria-hidden="true" size={14} />,
      estilo: estilos.todas,
      cantidad: resumen.total,
    },
    {
      clave: 'PENDIENTE' as const,
      texto: resumen.pendientes === 1 ? '1 pendiente' : `${resumen.pendientes} pendientes`,
      icono: <CircleDashed aria-hidden="true" size={14} />,
      estilo: estilos.pendientes,
      cantidad: resumen.pendientes,
    },
    {
      clave: 'LISTA' as const,
      texto: resumen.listas === 1 ? '1 lista' : `${resumen.listas} listas`,
      icono: <CircleCheck aria-hidden="true" size={14} />,
      estilo: estilos.listas,
      cantidad: resumen.listas,
    },
    {
      clave: 'EXCLUIDA' as const,
      texto: resumen.excluidas === 1 ? '1 excluida' : `${resumen.excluidas} excluidas`,
      icono: <EyeOff aria-hidden="true" size={14} />,
      estilo: estilos.excluidas,
      cantidad: resumen.excluidas,
    },
  ]

  return (
    <div className={estilos.resumen} role="group" aria-label="Estado de las líneas">
      {contadores.map((contador) => {
        // Un contador en cero no es un filtro útil: se queda como dato, sin ser botón.
        const vacio = contador.cantidad === 0 && contador.clave !== 'TODAS'
        const activo = filtro === contador.clave
        if (vacio) {
          return (
            <span key={contador.clave} className={`${estilos.contador} ${contador.estilo} ${estilos.inerte}`}>
              {contador.icono}
              {contador.texto}
            </span>
          )
        }
        return (
          <button
            key={contador.clave}
            type="button"
            className={`${estilos.contador} ${contador.estilo} ${activo ? estilos.activo : ''}`}
            aria-pressed={activo}
            onClick={() => alFiltrar(activo && contador.clave !== 'TODAS' ? 'TODAS' : contador.clave)}
          >
            {contador.icono}
            {contador.texto}
          </button>
        )
      })}
    </div>
  )
}
