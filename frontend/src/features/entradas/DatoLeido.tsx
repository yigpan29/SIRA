import type { ReactNode } from 'react'
import estilos from './DatoLeido.module.css'

/**
 * Un dato leído de la factura, con su rótulo.
 *
 * `null` en el contrato de extracción significa «no se pudo leer», nunca cero (PRD §8.1).
 * Aquí eso se escribe **«No legible»**, en gris y en cursiva: quien revisa distingue de
 * un vistazo un total de 0.00 de un total que la IA no consiguió leer. Es la única forma
 * de presentar un dato ausente en esta pantalla; no hay guiones ni celdas en blanco.
 */
export function DatoLeido({
  rotulo,
  children,
  ancho = 'normal',
  insignia,
  nota,
}: {
  rotulo: string
  /** El valor ya formateado, o `null` si la factura no lo dejó leer. */
  children: ReactNode
  ancho?: 'normal' | 'ancho'
  insignia?: ReactNode
  /** Segunda línea del dato (el RUC bajo el nombre del proveedor). */
  nota?: ReactNode
}) {
  const vacio = esVacio(children)
  return (
    <div className={ancho === 'ancho' ? estilos.ancho : estilos.dato}>
      <dt className={estilos.rotulo}>{rotulo}</dt>
      <dd className={estilos.valor}>
        {vacio ? <span className={estilos.ausente}>No legible</span> : children}
        {insignia && <span className={estilos.insignia}>{insignia}</span>}
        {nota && <span className={estilos.nota}>{nota}</span>}
      </dd>
    </div>
  )
}

/** Un valor está ausente si es `null`, `undefined` o texto vacío. */
function esVacio(valor: ReactNode): boolean {
  return valor === null || valor === undefined || valor === '' || valor === false
}

/** Lo mismo, como celda de tabla: el valor, o «No legible» en gris. */
export function ValorLeido({ children }: { children: ReactNode }) {
  return esVacio(children) ? <span className={estilos.ausente}>No legible</span> : <>{children}</>
}
