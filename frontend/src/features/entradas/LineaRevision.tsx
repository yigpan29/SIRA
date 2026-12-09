import { useState } from 'react'
import { ArrowRight, Eye, EyeOff, PackagePlus, Pencil, Trash2, TriangleAlert } from 'lucide-react'
import { Link } from 'react-router'
import { Boton } from '../../components/ui/Boton'
import { BotonIcono } from '../../components/ui/BotonIcono'
import { Insignia } from '../../components/ui/Insignia'
import { conUnidad, errorCantidad, errorFactor, formatearCantidad, formatearImporte, sinCerosSobrantes } from '../../lib/cantidades'
import type { CambiosLinea, LineaEntrada, TipoCosto } from '../../types/entradas'
import { CampoRevision } from './CampoRevision'
import { InsigniaCoincidencia, InsigniaPromocion, InsigniaVariacion } from './InsigniasEntrada'
import { PRESENTACION_TIPO_COSTO, textoPorcentaje } from './presentacionCosto'
import estilos from './LineaRevision.module.css'

/**
 * Una línea de la factura, corregible (RF-28, RF-30, RF-32).
 *
 * Se presenta como la casilla de un albarán y no como una fila de hoja de cálculo: cada
 * línea necesita más datos de los que caben en una tabla legible (producto, cantidad,
 * unidad, factor, costo, descuento, clasificación) y, debajo, lo que de verdad va a
 * pasar al confirmar. Esa franja de abajo es el centro de la pantalla: dice cuántas
 * unidades base entran, a qué costo neto queda cada una, cómo se mueve el costo habitual
 * y en qué existencias termina el producto. Son los números que se van a registrar,
 * calculados por el mismo servicio que los registrará.
 */
export function LineaRevision({
  linea,
  moneda,
  editable,
  guardar,
  alAbrirProducto,
  alBorrar,
}: {
  linea: LineaEntrada
  moneda: string | null
  editable: boolean
  guardar: (cambios: CambiosLinea) => Promise<void>
  alAbrirProducto: () => void
  /** Solo las líneas escritas a mano se borran; las leídas se excluyen (RF-30). */
  alBorrar: (() => Promise<void>) | null
}) {
  const [cambiandoInclusion, setCambiandoInclusion] = useState(false)
  const excluida = !linea.incluido

  const alternarInclusion = async () => {
    setCambiandoInclusion(true)
    try {
      await guardar({ incluido: excluida })
    } finally {
      setCambiandoInclusion(false)
    }
  }

  return (
    <fieldset className={excluida ? estilos.lineaExcluida : estilos.linea}>
      <legend className={estilos.leyenda}>Línea {linea.orden}</legend>

      <header className={estilos.cabecera}>
        <div className={estilos.concepto}>
          <h3 className={estilos.descripcion}>{linea.descripcion ?? 'Sin descripción en la factura'}</h3>
          <p className={estilos.codigo}>
            {linea.codigo ? `Código ${linea.codigo}` : 'Sin código en la factura'}
            {linea.importe && ` · Importe impreso ${formatearImporte(linea.importe, moneda)}`}
          </p>
        </div>
        <div className={estilos.marcas}>
          {excluida && (
            <Insignia tono="neutro" icono={<EyeOff />}>
              Excluida
            </Insignia>
          )}
          {linea.promocion_sugerida && <InsigniaPromocion />}
          {editable && (
            <Boton
              variante="sutil"
              cargando={cambiandoInclusion}
              icono={excluida ? <Eye aria-hidden="true" size={16} /> : <EyeOff aria-hidden="true" size={16} />}
              onClick={alternarInclusion}
            >
              {excluida ? 'Incluir en la entrada' : 'Excluir de la entrada'}
            </Boton>
          )}
          {editable && alBorrar && (
            <BotonIcono
              etiqueta={`Borrar la línea ${linea.orden}`}
              icono={<Trash2 size={16} />}
              onClick={() => void alBorrar()}
            />
          )}
        </div>
      </header>

      {linea.observaciones.length > 0 && (
        <ul className={estilos.observaciones}>
          {linea.observaciones.map((observacion) => (
            <li key={observacion}>
              <TriangleAlert aria-hidden="true" size={13} />
              {observacion}
            </li>
          ))}
        </ul>
      )}

      <div className={estilos.cuerpo}>
        <Producto linea={linea} editable={editable} alAbrir={alAbrirProducto} />

        <div className={estilos.campos}>
          <CampoRevision
            etiqueta="Cantidad"
            valor={linea.cantidad ? sinCerosSobrantes(linea.cantidad) : null}
            deshabilitado={!editable}
            validar={(texto) => errorCantidad(texto, { positiva: true })}
            alGuardar={(valor) => guardar({ cantidad: valor })}
          />
          <CampoRevision
            etiqueta="Unidad"
            ancho="estrecho"
            inputMode="text"
            valor={linea.unidad}
            deshabilitado={!editable}
            alGuardar={(valor) => guardar({ unidad: valor })}
          />
          <CampoRevision
            etiqueta="Factor"
            ancho="estrecho"
            valor={linea.factor_conversion ? sinCerosSobrantes(linea.factor_conversion) : null}
            deshabilitado={!editable}
            validar={errorFactor}
            alGuardar={(valor) => guardar({ factor_conversion: valor })}
          />
          <CampoRevision
            etiqueta="Costo unitario"
            valor={linea.costo_unitario ? sinCerosSobrantes(linea.costo_unitario) : null}
            sufijo={moneda}
            deshabilitado={!editable}
            validar={(texto) => errorCantidad(texto)}
            alGuardar={(valor) => guardar({ costo_unitario: valor })}
          />
          <CampoRevision
            etiqueta="Descuento"
            valor={linea.descuento ? sinCerosSobrantes(linea.descuento) : null}
            sufijo={moneda}
            deshabilitado={!editable}
            validar={(texto) => errorCantidad(texto)}
            alGuardar={(valor) => guardar({ descuento: valor })}
          />
          <TipoDeCosto linea={linea} editable={editable} guardar={guardar} />
        </div>
      </div>

      {!excluida && <Previsualizacion linea={linea} moneda={moneda} />}
      {excluida && (
        <p className={estilos.notaExcluida}>
          Esta línea se queda en la factura y no moverá existencias ni costos.
        </p>
      )}
    </fieldset>
  )
}

/** El factor se confirma por línea: no se presupone que una caja sea una unidad (RN-05). */
function Previsualizacion({ linea, moneda }: { linea: LineaEntrada; moneda: string | null }) {
  const unidadBase = linea.producto?.unidad_base.abreviatura ?? null
  return (
    <dl className={estilos.previsualizacion}>
      <div className={estilos.celda}>
        <dt>Entra al inventario</dt>
        <dd>
          {linea.cantidad_base ? (
            unidadBase ? (
              conUnidad(linea.cantidad_base, unidadBase)
            ) : (
              formatearCantidad(linea.cantidad_base)
            )
          ) : (
            <span className={estilos.pendiente}>Faltan datos</span>
          )}
        </dd>
      </div>
      <div className={estilos.celda}>
        <dt>Costo neto por unidad base</dt>
        <dd>
          {linea.costo_neto ? (
            formatearImporte(linea.costo_neto, moneda)
          ) : (
            <span className={estilos.pendiente}>Faltan datos</span>
          )}
        </dd>
      </div>
      <div className={estilos.celda}>
        <dt>Costo habitual</dt>
        <dd>
          {linea.variacion ? (
            <span className={estilos.variacion}>
              {linea.variacion.costo_anterior ? (
                <>
                  {formatearImporte(linea.variacion.costo_anterior, moneda)}
                  <ArrowRight aria-hidden="true" size={13} />
                </>
              ) : (
                <span className={estilos.pendiente}>Sin costo anterior · </span>
              )}
              {formatearImporte(linea.variacion.costo_nuevo, moneda)}
              <InsigniaVariacion variacion={linea.variacion} />
              {linea.variacion.porcentaje === null && linea.variacion.sentido !== 'SIN_REFERENCIA' && (
                <span className={estilos.pendiente}>Variación {textoPorcentaje(linea.variacion)}</span>
              )}
            </span>
          ) : (
            <span className={estilos.pendiente}>Faltan datos</span>
          )}
        </dd>
      </div>
      <div className={estilos.celda}>
        <dt>Existencias</dt>
        <dd>
          {linea.existencias_anterior === null ? (
            <span className={estilos.pendiente}>Al asociar el producto</span>
          ) : linea.existencias_resultantes === null ? (
            // Con el producto elegido ya se sabe de cuántas se parte, aunque falte la
            // cantidad para saber en cuántas se termina.
            <span className={estilos.variacion}>
              <span>
                {unidadBase
                  ? conUnidad(linea.existencias_anterior, unidadBase)
                  : formatearCantidad(linea.existencias_anterior)}
              </span>
              <span className={estilos.pendiente}>ahora</span>
            </span>
          ) : (
            <span className={estilos.variacion}>
              {formatearCantidad(linea.existencias_anterior)}
              <ArrowRight aria-hidden="true" size={13} />
              <strong>{formatearCantidad(linea.existencias_resultantes)}</strong>
              {unidadBase}
            </span>
          )}
        </dd>
      </div>
    </dl>
  )
}

/** Producto asociado (RF-28), propuesto (RF-29) o todavía sin decidir. */
function Producto({
  linea,
  editable,
  alAbrir,
}: {
  linea: LineaEntrada
  editable: boolean
  alAbrir: () => void
}) {
  return (
    <div className={estilos.producto}>
      <span className={estilos.rotulo}>Producto</span>
      {linea.producto ? (
        <Link className={estilos.enlaceProducto} to={`/productos/${linea.producto.id}`}>
          {linea.producto.codigo_interno} · {linea.producto.nombre}
        </Link>
      ) : linea.producto_nuevo ? (
        <span className={estilos.propuesta}>
          <Insignia tono="info" icono={<PackagePlus />}>
            Se registrará
          </Insignia>
          {linea.producto_nuevo.codigo_interno} · {linea.producto_nuevo.nombre}
        </span>
      ) : (
        <span className={estilos.sinProducto}>
          <InsigniaCoincidencia tipo={linea.coincidencia.tipo} />
          {linea.coincidencia.producto
            ? `Sugerido: ${linea.coincidencia.producto.codigo_interno} · ${linea.coincidencia.producto.nombre}`
            : linea.coincidencia.candidatos.length > 0
              ? `${linea.coincidencia.candidatos.length} productos parecidos`
              : 'No está en el catálogo'}
        </span>
      )}
      {editable && (
        <Boton
          variante="secundario"
          icono={<Pencil aria-hidden="true" size={15} />}
          onClick={alAbrir}
        >
          {linea.producto || linea.producto_nuevo ? 'Cambiar' : 'Elegir producto'}
        </Boton>
      )}
      {linea.coincidencia.factor_conversion_conocido && (
        <span className={estilos.pista}>
          Factor registrado para este proveedor:{' '}
          {formatearCantidad(linea.coincidencia.factor_conversion_conocido)}
        </span>
      )}
    </div>
  )
}

/** La clasificación normal o promocional la confirma la persona, no la IA (RN-16). */
function TipoDeCosto({
  linea,
  editable,
  guardar,
}: {
  linea: LineaEntrada
  editable: boolean
  guardar: (cambios: CambiosLinea) => Promise<void>
}) {
  const [guardando, setGuardando] = useState(false)
  const cambiar = async (valor: string) => {
    setGuardando(true)
    try {
      await guardar({ tipo_costo: (valor || null) as TipoCosto | null })
    } finally {
      setGuardando(false)
    }
  }
  return (
    <div className={estilos.campoTipo}>
      <label className={estilos.rotulo} htmlFor={`tipo-costo-${linea.id}`}>
        Clasificación
      </label>
      <select
        id={`tipo-costo-${linea.id}`}
        className={estilos.selector}
        value={linea.tipo_costo ?? ''}
        disabled={!editable || guardando}
        onChange={(evento) => cambiar(evento.target.value)}
      >
        <option value="">Sin clasificar</option>
        {(Object.keys(PRESENTACION_TIPO_COSTO) as TipoCosto[]).map((tipo) => (
          <option key={tipo} value={tipo}>
            {PRESENTACION_TIPO_COSTO[tipo]}
          </option>
        ))}
      </select>
    </div>
  )
}
