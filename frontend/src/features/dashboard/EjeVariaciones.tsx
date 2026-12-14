import { Link } from 'react-router'
import { formatearImporte } from '../../lib/cantidades'
import { formatearFechaHora } from '../../lib/fechas'
import type { CostoHistorico } from '../../types/inventario'
import { InsigniaPromocion, InsigniaVariacion } from '../entradas/InsigniasEntrada'
import { textoDiferencia, textoPorcentaje } from '../entradas/presentacionCosto'
import { anchoRelativo, maximoAbsoluto } from './escalaGraficos'
import estilos from './EjeVariaciones.module.css'

interface PropsEje {
  /** Las últimas variaciones de costo, en el orden que las envía el backend (RF-04, RF-43). */
  variaciones: CostoHistorico[]
}

/**
 * Variaciones de costo recientes sobre un **eje de cero** (RF-04, RF-43).
 *
 * El eje es la línea de puntos del centro: el costo que no se movió. Lo que subió crece
 * hacia la derecha y lo que bajó hacia la izquierda, a escala de la mayor variación
 * listada, de modo que «qué se encareció y cuánto, comparado con lo demás» se ve en una
 * sola mirada en lugar de leerse porcentaje por porcentaje.
 *
 * Es la misma línea de puntos que marca el punto de reorden en el gráfico de arriba: en
 * esta pantalla una línea discontinua significa siempre «el valor que hay que mirar».
 *
 * Sin costo anterior con el que comparar no hay barra y el porcentaje es **N/D**, nunca un
 * 0 % inventado (RN-13); una promoción se dibuja en tinta de acción y no en rojo, porque
 * no sustituye al costo habitual (RN-14). El sentido y el porcentaje los calcula el
 * backend: aquí no se compara ningún costo con ningún otro.
 */
export function EjeVariaciones({ variaciones }: PropsEje) {
  const maximo = maximoAbsoluto(variaciones.map((costo) => costo.variacion.porcentaje))

  return (
    <ul className={estilos.lista}>
      {variaciones.map((costo) => {
        const { variacion } = costo
        const nombre = costo.producto?.nombre ?? 'Producto no disponible'
        const diferencia = textoDiferencia(variacion)
        // La mitad del carril es cada lado del eje: una variación que marca la escala
        // llega justo al extremo.
        const mitad = anchoRelativo(variacion.porcentaje, maximo) / 2
        const hacia = variacion.sentido === 'DISMINUCION' ? 'izquierda' : 'derecha'
        const porcentaje = variacion.porcentaje === null ? 'N/D' : textoPorcentaje(variacion)
        // Lo que subió o bajó ya lo dicen el porcentaje con su signo y el lado del eje:
        // repetirlo en una insignia («Sube +20 %») sería la misma frase dos veces. La
        // insignia se queda donde aporta algo que la barra no puede decir: que es el
        // primer costo, que no se movió o que es una promoción.
        const medible = variacion.sentido === 'AUMENTO' || variacion.sentido === 'DISMINUCION'

        return (
          <li key={costo.id} className={estilos.fila}>
            <Link
              to={costo.producto ? `/productos/${costo.producto.id}` : '/reportes?tipo=variaciones'}
              className={estilos.producto}
            >
              <span className={estilos.nombre}>{nombre}</span>
              <span className={estilos.fecha}>
                {formatearFechaHora(costo.fecha)}
                {costo.proveedor && ` · ${costo.proveedor.nombre_comercial}`}
              </span>
            </Link>

            <div className={estilos.medida}>
              <div
                className={estilos.carril}
                role="img"
                aria-label={`${nombre}: ${porcentaje} respecto del costo anterior`}
              >
                <span className={estilos.eje} aria-hidden="true" />
                {mitad > 0 && (
                  <span
                    className={estilos.barra}
                    data-hacia={hacia}
                    data-sentido={variacion.sentido}
                    style={{ width: `${mitad}%` }}
                  />
                )}
              </div>
              <span className={estilos.cifras} data-sentido={variacion.sentido}>
                {porcentaje}
                {diferencia && <span className={estilos.diferencia}> · {diferencia}</span>}
              </span>
            </div>

            <span className={estilos.costo}>
              <span className={estilos.costoNuevo}>{formatearImporte(variacion.costo_nuevo)}</span>
              {costo.tipo === 'PROMOCIONAL' ? (
                <InsigniaPromocion />
              ) : (
                !medible && <InsigniaVariacion variacion={variacion} />
              )}
            </span>
          </li>
        )
      })}
    </ul>
  )
}
