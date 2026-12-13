import { useState, type ReactNode } from 'react'
import {
  ArrowRight,
  ChevronDown,
  Eye,
  EyeOff,
  History,
  Minus,
  PackagePlus,
  PackageSearch,
  Pencil,
  Trash2,
  TrendingDown,
  TrendingUp,
  TriangleAlert,
} from 'lucide-react'
import { Link } from 'react-router'
import { BotonIcono } from '../../components/ui/BotonIcono'
import { Insignia } from '../../components/ui/Insignia'
import {
  aEscalado,
  conUnidad,
  errorCantidad,
  errorFactor,
  formatearCantidad,
  formatearImporte,
  sinCerosSobrantes,
} from '../../lib/cantidades'
import type { CambiosLinea, EntradaDetalle, LineaEntrada, TipoCosto } from '../../types/entradas'
import type { UnidadMedida } from '../../types/inventario'
import { CampoRevision } from './CampoRevision'
import { InsigniaCoincidencia, InsigniaPromocion, InsigniaVariacion } from './InsigniasEntrada'
import { asociacionDeLinea, type EstadoLinea } from './estadoLinea'
import {
  PRESENTACION_TIPO_COSTO,
  textoDiferencia,
  textoVariacionCompacta,
} from './presentacionCosto'
import estilos from './TablaRevision.module.css'

/**
 * Las líneas de la factura como un renglón cada una, corregibles en su sitio
 * (RF-28, RF-30, RF-32).
 *
 * Una factura de almacén trae doce o cuarenta renglones y se revisa recorriéndolos, no
 * leyéndolos de uno en uno: por eso es una tabla y no una ficha por producto. Cada dato
 * aparece una sola vez: lo que calcula el sistema (unidades que entran y costo neto) se
 * escribe bajo la cantidad o el costo **solo cuando es distinto**, y el descuento ocupa
 * columna solo si alguna línea lo trae.
 *
 * El filete del margen izquierdo dice en qué punto está cada línea: recorrerlo con la
 * vista basta para saber qué falta, sin leer una palabra. Lo secundario —costo habitual,
 * existencias y lo que la IA anotó— se despliega por renglón, para que
 * estar ahí no cueste altura en los once renglones que no se están mirando.
 */
export function TablaRevision({
  entrada,
  lineas,
  estados,
  editable,
  guardar,
  alAbrirProducto,
  alBorrar,
  unidades,
}: {
  entrada: EntradaDetalle
  /** Ya filtradas por el resumen: la tabla no decide qué se ve. */
  lineas: LineaEntrada[]
  estados: Map<number, EstadoLinea>
  editable: boolean
  guardar: (lineaId: number) => (cambios: CambiosLinea) => Promise<void>
  alAbrirProducto: (lineaId: number) => void
  /** Solo las líneas escritas a mano se borran; las leídas se excluyen (RF-30). */
  alBorrar: (lineaId: number) => (() => Promise<void>) | null
  unidades: UnidadMedida[]
}) {
  const [desplegadas, setDesplegadas] = useState<ReadonlySet<number>>(new Set())
  const alternar = (id: number) =>
    setDesplegadas((previas) => {
      const siguiente = new Set(previas)
      if (!siguiente.delete(id)) siguiente.add(id)
      return siguiente
    })
  const conDescuento = entrada.lineas.some(
    (linea) => linea.descuento !== null && aEscalado(linea.descuento) !== 0n,
  )

  return (
    <div className={estilos.contenedor}>
      <table className={estilos.tabla}>
        <caption className={estilos.titulo}>Líneas de la factura</caption>
        <thead>
          <tr>
            <th scope="col" className={estilos.columnaDespliegue}>
              <span className={estilos.soloLector}>Detalles</span>
            </th>
            <th scope="col" className={estilos.columnaOrden}>
              N.º
            </th>
            <th scope="col" className={estilos.columnaConcepto}>
              Producto
            </th>
            <th scope="col" className={`${estilos.cifra} ${estilos.columnaContador}`}>
              Cantidad
            </th>
            <th scope="col" className={estilos.columnaUnidad}>
              Medida
            </th>
            <th
              scope="col"
              className={`${estilos.cifra} ${estilos.columnaContador} ${estilos.columnaUnidadesPorMedida}`}
              title="Cantidad en la medida base que contiene cada medida de la factura"
            >
              Unidades por medida
            </th>
            <th scope="col" className={estilos.cifra}>
              Costo unit.
            </th>
            {conDescuento && (
              <th scope="col" className={estilos.cifra}>
                Descuento
              </th>
            )}
            <th scope="col" className={estilos.cifra}>
              Importe
            </th>
            <th scope="col" className={estilos.columnaClasificacion}>
              Clasificación
            </th>
            <th scope="col" className={estilos.columnaAcciones}>
              <span className={estilos.soloLector}>Acciones</span>
            </th>
          </tr>
        </thead>
        <tbody>
          {lineas.map((linea) => (
            <Fila
              key={linea.id}
              linea={linea}
              unidades={unidades}
              estado={estados.get(linea.id) ?? 'PENDIENTE'}
              editable={editable}
              conDescuento={conDescuento}
              desplegada={desplegadas.has(linea.id)}
              alDesplegar={() => alternar(linea.id)}
              guardar={guardar(linea.id)}
              alAbrirProducto={() => alAbrirProducto(linea.id)}
              alBorrar={alBorrar(linea.id)}
            />
          ))}
        </tbody>
        <Pie entrada={entrada} lineas={lineas} conDescuento={conDescuento} />
      </table>
    </div>
  )
}

const ESTILO_ESTADO: Record<EstadoLinea, string> = {
  EXCLUIDA: estilos.filaExcluida,
  PENDIENTE: estilos.filaPendiente,
  LISTA: estilos.filaLista,
}

function Fila({
  linea,
  estado,
  editable,
  conDescuento,
  desplegada,
  alDesplegar,
  guardar,
  alAbrirProducto,
  alBorrar,
  unidades,
}: {
  linea: LineaEntrada
  estado: EstadoLinea
  editable: boolean
  conDescuento: boolean
  desplegada: boolean
  alDesplegar: () => void
  guardar: (cambios: CambiosLinea) => Promise<void>
  alAbrirProducto: () => void
  alBorrar: (() => Promise<void>) | null
  unidades: UnidadMedida[]
}) {
  const [cambiandoInclusion, setCambiandoInclusion] = useState(false)
  const excluida = estado === 'EXCLUIDA'
  // Sin columna de descuento, se escribe en el despliegue: toda línea editable lo tiene.
  const hayDetalles =
    (editable && !conDescuento) ||
    excluida ||
    linea.observaciones.length > 0 ||
    linea.variacion !== null ||
    linea.existencias_anterior !== null ||
    linea.coincidencia.factor_conversion_conocido !== null

  const alternarInclusion = async () => {
    setCambiandoInclusion(true)
    try {
      await guardar({ incluido: excluida })
    } finally {
      setCambiandoInclusion(false)
    }
  }

  return (
    <>
      <tr className={`${estilos.fila} ${ESTILO_ESTADO[estado]}`}>
        <td className={estilos.columnaDespliegue}>
          {hayDetalles && (
            <button
              type="button"
              className={`${estilos.despliegue} ${desplegada ? estilos.desplegado : ''}`}
              aria-expanded={desplegada}
              aria-label={
                desplegada
                  ? `Ocultar los detalles de la línea ${linea.orden}`
                  : `Ver los detalles de la línea ${linea.orden}`
              }
              onClick={alDesplegar}
            >
              <ChevronDown aria-hidden="true" size={15} />
            </button>
          )}
        </td>

        <td className={estilos.columnaOrden}>
          <span className={estilos.orden}>{linea.orden}</span>
          {linea.observaciones.length > 0 && (
            <TriangleAlert aria-hidden="true" size={13} className={estilos.marcaObservacion} />
          )}
        </td>

        <td className={estilos.columnaConcepto}>
          <Concepto linea={linea} editable={editable} alAbrir={alAbrirProducto} />
        </td>

        <td className={`${estilos.cifra} ${estilos.columnaContador}`}>
          <CampoRevision
            etiqueta={`Cantidad de la línea ${linea.orden}`}
            etiquetaOculta
            compacto
            ancho="ancho"
            valor={linea.cantidad ? sinCerosSobrantes(linea.cantidad) : null}
            deshabilitado={!editable}
            contador
            inputMode="numeric"
            // Entera: lo que entra al inventario se cuenta en piezas (decisión de la
            // dirección, 2026-12-13).
            validar={(texto) => errorCantidad(texto, { positiva: true, entera: true })}
            alGuardar={(valor) => guardar({ cantidad: valor })}
          />
          <UnidadesQueEntran linea={linea} />
        </td>

        <td className={estilos.columnaUnidad}>
          <UnidadDeLinea linea={linea} unidades={unidades} editable={editable} guardar={guardar} />
        </td>

        <td
          className={`${estilos.cifra} ${estilos.columnaContador} ${
            linea.factor_conversion === null && linea.factor_efectivo !== null ? estilos.porOmision : ''
          }`}
          title={
            linea.factor_conversion === null && linea.factor_efectivo !== null
              ? `Unidades por medida predeterminadas: cada ${linea.unidad ?? 'medida'} contiene ${sinCerosSobrantes(linea.factor_efectivo)} en la medida base. Escribe otra cantidad si no es así.`
              : undefined
          }
        >
          <CampoRevision
            etiqueta={`Unidades por medida de la línea ${linea.orden}`}
            etiquetaOculta
            compacto
            ancho="ancho"
            valor={linea.factor_conversion ? sinCerosSobrantes(linea.factor_conversion) : null}
            // Sin factor escrito, el campo muestra el que se aplicaría: 1 cuando la
            // factura vende por unidad o en la medida base del producto (RN-05). Lo
            // calcula el backend; aquí solo se presenta.
            ausente={
              linea.factor_efectivo !== null
                ? sinCerosSobrantes(linea.factor_efectivo)
                : 'Confirma'
            }
            deshabilitado={!editable}
            contador
            inputMode="numeric"
            // Con el campo vacío el contador parte del factor que ya se aplicaría, no de
            // cero: pulsar «+» sobre un 1 por omisión da 2, que es lo que se espera.
            partidaVacia={
              linea.factor_efectivo !== null ? sinCerosSobrantes(linea.factor_efectivo) : null
            }
            // Entero: el factor cuenta cuántas unidades base trae una de la factura
            // (RN-05), y eso se cuenta en piezas.
            validar={(texto) => errorFactor(texto, { entera: true })}
            alGuardar={(valor) => guardar({ factor_conversion: valor })}
          />
        </td>

        <td className={estilos.cifra}>
          <CampoRevision
            etiqueta={`Costo unitario de la línea ${linea.orden}`}
            etiquetaOculta
            compacto
            ancho="ancho"
            valor={linea.costo_unitario ? sinCerosSobrantes(linea.costo_unitario) : null}
            deshabilitado={!editable}
            validar={(texto) => errorCantidad(texto)}
            alGuardar={(valor) => guardar({ costo_unitario: valor })}
          />
          <CostoNeto linea={linea} />
          <MarcaVariacion linea={linea} desplegada={desplegada} alDesplegar={alDesplegar} />
        </td>

        {conDescuento && (
          <td className={estilos.cifra}>
            <CampoDescuento linea={linea} editable={editable} guardar={guardar} />
          </td>
        )}

        <td className={estilos.cifra}>
          {linea.importe ? (
            <span className={estilos.importe}>{formatearImporte(linea.importe)}</span>
          ) : (
            <span className={estilos.sinImporte}>—</span>
          )}
        </td>

        <td className={estilos.columnaClasificacion}>
          <TipoDeCosto linea={linea} editable={editable} guardar={guardar} />
        </td>

        <td className={estilos.columnaAcciones}>
          {editable && (
            <div className={estilos.acciones}>
              <BotonIcono
                etiqueta={
                  excluida ? `Incluir la línea ${linea.orden} en la entrada` : `Excluir la línea ${linea.orden} de la entrada`
                }
                icono={excluida ? <Eye size={16} /> : <EyeOff size={16} />}
                // En el borde derecho de la tabla el tooltip se sale y obliga a
                // desplazarla: aquí se abre hacia dentro.
                ladoTooltip="izquierda"
                disabled={cambiandoInclusion}
                onClick={() => void alternarInclusion()}
              />
              {alBorrar && (
                <BotonIcono
                  etiqueta={`Borrar la línea ${linea.orden}`}
                  icono={<Trash2 size={16} />}
                  ladoTooltip="izquierda"
                  onClick={() => void alBorrar()}
                />
              )}
            </div>
          )}
        </td>
      </tr>

      {desplegada && (
        <tr className={`${estilos.filaDetalle} ${ESTILO_ESTADO[estado]}`}>
          <td colSpan={conDescuento ? 11 : 10}>
            <Detalles
              linea={linea}
              descuento={
                editable && !conDescuento ? (
                  <CampoDescuento linea={linea} editable={editable} guardar={guardar} />
                ) : null
              }
            />
          </td>
        </tr>
      )}
    </>
  )
}

/** Unidades base que entran (cantidad × factor, RN-05), solo si no son las de la factura. */
function UnidadesQueEntran({ linea }: { linea: LineaEntrada }) {
  const { cantidad, cantidad_base: base } = linea
  if (!cantidad || !base || aEscalado(cantidad) === aEscalado(base)) return null
  const unidadBase = linea.producto?.unidad_base.abreviatura ?? null
  return (
    <span className={estilos.calculo}>
      entran {unidadBase ? conUnidad(base, unidadBase) : formatearCantidad(base)}
    </span>
  )
}

/** Costo neto por medida base (RN-12), solo si difiere del costo que se lee en la casilla. */
function CostoNeto({ linea }: { linea: LineaEntrada }) {
  const { costo_unitario: unitario, costo_neto: neto } = linea
  if (!unitario || !neto || aEscalado(unitario) === aEscalado(neto)) return null
  return <span className={estilos.calculo}>neto {formatearImporte(neto)}</span>
}

/**
 * Marca compacta de la variación del costo, pegada al costo de la línea (RF-32, RF-40).
 *
 * Aparece solo cuando hay algo que mirar. Si el costo es el de siempre no se dibuja
 * nada: en una factura de cuarenta renglones, las marcas que se ven son exactamente las
 * que hay que revisar, y una fila callada ya dice que ese costo no se movió.
 *
 * No es solo color: la flecha y el signo dicen lo mismo que la tinta, para quien no
 * distingue el rojo del verde (PRD §11).
 *
 * Es además el botón que despliega la fila. Quien ve la flecha y quiere saber de cuánto
 * viene el costo abre el detalle ahí mismo, sin diálogos ni salir de la página.
 */
function MarcaVariacion({
  linea,
  desplegada,
  alDesplegar,
}: {
  linea: LineaEntrada
  desplegada: boolean
  alDesplegar: () => void
}) {
  const variacion = linea.variacion
  // Que el costo no se moviera lo decide el backend (`sentido`): aquí no se compara nada.
  if (variacion === null || variacion.sentido === 'IGUAL') return null
  const primero = variacion.sentido === 'SIN_REFERENCIA'
  const sube = variacion.sentido === 'AUMENTO'
  // «Nuevo» en la columna del costo es «no había costo anterior»; el despliegue lo dice
  // con todas las letras («Primer costo»), que es como se nombra en el resto de SIRA.
  const texto = primero ? 'Nuevo' : textoVariacionCompacta(variacion)
  const anuncio = primero
    ? 'sin costo anterior registrado'
    : `${sube ? 'sube' : 'baja'} ${textoVariacionCompacta(variacion)} sobre el costo habitual`
  return (
    <button
      type="button"
      className={`${estilos.marca} ${
        primero ? estilos.marcaPrimera : sube ? estilos.marcaSube : estilos.marcaBaja
      }`}
      aria-expanded={desplegada}
      aria-label={`Costo de la línea ${linea.orden}: ${anuncio}. Ver el detalle`}
      onClick={alDesplegar}
    >
      {primero ? (
        <Minus aria-hidden="true" size={12} />
      ) : sube ? (
        <TrendingUp aria-hidden="true" size={12} />
      ) : (
        <TrendingDown aria-hidden="true" size={12} />
      )}
      {texto}
    </button>
  )
}

function CampoDescuento({
  linea,
  editable,
  guardar,
}: {
  linea: LineaEntrada
  editable: boolean
  guardar: (cambios: CambiosLinea) => Promise<void>
}) {
  return (
    <CampoRevision
      etiqueta={`Descuento de la línea ${linea.orden}`}
      etiquetaOculta
      compacto
      ancho="ancho"
      valor={linea.descuento ? sinCerosSobrantes(linea.descuento) : null}
      deshabilitado={!editable}
      validar={(texto) => errorCantidad(texto)}
      alGuardar={(valor) => guardar({ descuento: valor })}
    />
  )
}

/**
 * El concepto manda en la fila: arriba lo que dice la factura, debajo a qué producto del
 * catálogo se va a imputar. Son dos cosas distintas y por eso llevan dos tintas.
 */
function Concepto({
  linea,
  editable,
  alAbrir,
}: {
  linea: LineaEntrada
  editable: boolean
  alAbrir: () => void
}) {
  const asociacion = asociacionDeLinea(linea)
  return (
    <div className={estilos.concepto}>
      <span className={estilos.leido}>
        {linea.descripcion ?? <em className={estilos.sinLeer}>Sin descripción en la factura</em>}
        {linea.codigo && <span className={estilos.codigo}>{linea.codigo}</span>}
        {linea.promocion_sugerida && <InsigniaPromocion />}
      </span>

      <span className={estilos.destino}>
        {!linea.incluido && (
          <Insignia tono="neutro" icono={<EyeOff />}>
            Excluida
          </Insignia>
        )}
        {asociacion === 'CATALOGO' && linea.producto ? (
          <Link className={estilos.enlaceProducto} to={`/productos/${linea.producto.id}`}>
            {linea.producto.codigo_interno} · {linea.producto.nombre}
          </Link>
        ) : asociacion === 'NUEVO' && linea.producto_nuevo ? (
          <span className={estilos.propuesta}>
            <Insignia tono="info" icono={<PackagePlus />}>
              Se registrará
            </Insignia>
            {linea.codigo_previsto && `${linea.codigo_previsto} · `}
            {linea.producto_nuevo.nombre}
          </span>
        ) : (
          <span className={estilos.sinProducto}>
            <InsigniaCoincidencia tipo={linea.coincidencia.tipo} />
            {linea.coincidencia.producto
              ? `Sugerido: ${linea.coincidencia.producto.codigo_interno} · ${linea.coincidencia.producto.nombre}`
              : linea.coincidencia.candidatos.length === 1
                ? '1 producto parecido'
                : linea.coincidencia.candidatos.length > 1
                  ? `${linea.coincidencia.candidatos.length} productos parecidos`
                  : 'No está en el catálogo'}
          </span>
        )}
        {editable && (
          <button
            type="button"
            className={estilos.botonProducto}
            // El rótulo visible cabe en la celda; el nombre accesible dice de qué línea
            // es, que fuera de la fila no se deduce.
            aria-label={`${asociacion === 'SIN_ASOCIAR' ? 'Elegir' : 'Cambiar'} el producto de la línea ${linea.orden}`}
            onClick={alAbrir}
          >
            <Pencil aria-hidden="true" size={13} />
            {asociacion === 'SIN_ASOCIAR' ? 'Elegir' : 'Cambiar'}
          </button>
        )}
      </span>
    </div>
  )
}

function UnidadDeLinea({ linea, unidades, editable, guardar }: {
  linea: LineaEntrada
  unidades: UnidadMedida[]
  editable: boolean
  guardar: (cambios: CambiosLinea) => Promise<void>
}) {
  const [guardando, setGuardando] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const texto = linea.unidad?.trim().toLocaleLowerCase('es')
  const actual = unidades.find((unidad) => [unidad.nombre, unidad.abreviatura].some(
    (valor) => valor.toLocaleLowerCase('es') === texto,
  ))
  const valor = actual?.abreviatura ?? linea.unidad ?? ''
  const cambiar = async (unidad: string) => {
    if (unidad === valor) return
    setGuardando(true)
    setError(null)
    try {
      await guardar({ unidad, factor_conversion: null })
    } catch (motivo) {
      setError(motivo instanceof Error ? motivo.message : 'No se pudo cambiar la medida.')
    } finally {
      setGuardando(false)
    }
  }
  return <>
    <label className={estilos.soloLector} htmlFor={`unidad-${linea.id}`}>Medida de la línea {linea.orden}</label>
    <select id={`unidad-${linea.id}`} className={estilos.selector} value={valor}
      disabled={!editable || guardando} aria-invalid={Boolean(error) || undefined}
      aria-describedby={error ? `error-unidad-${linea.id}` : undefined}
      onChange={(evento) => void cambiar(evento.target.value)}>
      {!actual && <option value={valor} disabled>{linea.unidad || 'Elige medida'}</option>}
      {unidades.filter((unidad) => unidad.activo || unidad.id === actual?.id).map((unidad) => (
        <option key={unidad.id} value={unidad.abreviatura} disabled={!unidad.activo}>
          {unidad.nombre} ({unidad.abreviatura}){unidad.activo ? '' : ' · inactiva'}
        </option>
      ))}
    </select>
    {error && <span id={`error-unidad-${linea.id}`} className={estilos.errorUnidad} role="alert">{error}</span>}
  </>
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
  // Sin elección explícita, el backend ya dice con qué se registraría la línea: normal
  // cuando no hay descuento (RN-16). La regla no se repite aquí (AGENTS §5).
  const porOmision = linea.tipo_costo === null && linea.tipo_costo_efectivo !== null
  const cambiar = async (valor: string) => {
    setGuardando(true)
    try {
      await guardar({ tipo_costo: (valor || null) as TipoCosto | null })
    } finally {
      setGuardando(false)
    }
  }
  return (
    <>
      <label className={estilos.soloLector} htmlFor={`tipo-costo-${linea.id}`}>
        Clasificación de la línea {linea.orden}
      </label>
      <select
        id={`tipo-costo-${linea.id}`}
        className={`${estilos.selector} ${
          linea.tipo_costo || porOmision ? '' : estilos.selectorVacio
        }`}
        value={linea.tipo_costo ?? (porOmision ? (linea.tipo_costo_efectivo ?? '') : '')}
        disabled={!editable || guardando}
        onChange={(evento) => void cambiar(evento.target.value)}
        title={
          porOmision
            ? 'La línea no tiene descuento, así que se registra como costo normal. Cámbialo si fue una promoción.'
            : undefined
        }
      >
        {!porOmision && <option value="">Sin clasificar</option>}
        {(Object.keys(PRESENTACION_TIPO_COSTO) as TipoCosto[]).map((tipo) => (
          <option key={tipo} value={tipo}>
            {PRESENTACION_TIPO_COSTO[tipo]}
          </option>
        ))}
      </select>
    </>
  )
}

/**
 * Lo que hay detrás de la marca de variación, desplegado solo cuando se pide (RF-32).
 *
 * De dónde viene el costo y a dónde va, en cifras: el que tenía registrado el producto,
 * el que trae la factura ya neto y por unidad base (RN-12), cuánto cambia en dinero y en
 * porcentaje. Con eso se decide si la factura es la de siempre o hay que llamar al
 * proveedor; para el relato completo está el historial del producto (RF-43).
 *
 * Sin costo anterior el porcentaje es N/D, nunca un 0 % inventado (RN-13).
 */
function DetalleCosto({ linea }: { linea: LineaEntrada }) {
  const variacion = linea.variacion
  if (variacion === null) {
    // Con producto elegido, lo único que puede faltar para comparar es el costo de la
    // factura. Se dice eso, no un «faltan datos» que no indica qué hacer.
    return (
      <div>
        <dt>Comparación de costo</dt>
        <dd>
          <span className={estilos.falta}>Escribe el costo de la factura</span>
        </dd>
      </div>
    )
  }
  const diferencia = textoDiferencia(variacion)
  const sube = variacion.sentido === 'AUMENTO'
  return (
    <>
      <div className={estilos.casillaCosto}>
        <dt>Costo anterior</dt>
        <dd className={estilos.costoAnterior}>
          {variacion.costo_anterior ? (
            formatearImporte(variacion.costo_anterior)
          ) : (
            <span className={estilos.falta}>Sin registrar</span>
          )}
        </dd>
      </div>
      <div className={estilos.casillaCosto}>
        <dt>Costo nuevo</dt>
        <dd>
          <strong>{formatearImporte(variacion.costo_nuevo)}</strong>
        </dd>
      </div>
      <div className={estilos.casillaCosto}>
        <dt>Diferencia</dt>
        <dd className={diferencia ? (sube ? estilos.difSube : estilos.difBaja) : undefined}>
          {diferencia ?? <span className={estilos.falta}>—</span>}
        </dd>
      </div>
      <div>
        <dt>Variación</dt>
        <dd>
          <InsigniaVariacion variacion={variacion} />
        </dd>
      </div>
      {linea.producto && (
        <div>
          <dt>Historial</dt>
          <dd>
            <Link
              className={estilos.enlaceHistorial}
              to={`/productos/${linea.producto.id}#titulo-variaciones-costo`}
            >
              <History aria-hidden="true" size={13} />
              Ver el historial de costos
            </Link>
          </dd>
        </div>
      )}
    </>
  )
}

/**
 * Lo secundario de una línea, desplegado solo cuando se pide.
 *
 * Dos cosas distintas y por eso separadas: lo que hay que leer —lo que excluye la línea,
 * lo que la lectura no pudo afirmar— va arriba, como se anota al margen de un albarán, en
 * renglones alineados a la izquierda y de ancho de lectura. Las cifras van debajo, en la
 * tira de casillas centrada bajo el renglón.
 *
 * Mientras la línea no tenga producto no hay costo habitual ni existencias de las que
 * partir. Tres casillas diciendo «faltan datos» no son información: se dice una sola vez
 * qué falta hacer para que las haya.
 */
function Detalles({ linea, descuento }: { linea: LineaEntrada; descuento: ReactNode }) {
  const unidadBase = linea.producto?.unidad_base.abreviatura ?? null
  const sinReferencia = linea.variacion === null && linea.existencias_anterior === null
  const factorConocido = linea.coincidencia.factor_conversion_conocido
  return (
    <div className={estilos.detalles}>
      {(!linea.incluido || linea.observaciones.length > 0) && (
        <div className={estilos.notas}>
          {!linea.incluido && (
            <p className={estilos.notaExcluida}>
              <EyeOff aria-hidden="true" size={13} />
              Esta línea se queda en la factura y no moverá existencias ni costos.
            </p>
          )}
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
        </div>
      )}

      <dl className={estilos.datos}>
        {sinReferencia ? (
          <div className={estilos.casillaAviso}>
            <dt>Falta el producto</dt>
            <dd>
              <PackageSearch aria-hidden="true" size={15} />
              Elígelo para ver el costo habitual y las existencias de esta línea.
            </dd>
          </div>
        ) : (
          <DetalleCosto linea={linea} />
        )}

        {!sinReferencia && (
        <div>
          <dt>Existencias</dt>
          <dd>
            {linea.existencias_anterior === null ? (
              <span className={estilos.falta}>Al asociar el producto</span>
            ) : linea.existencias_resultantes === null ? (
              // Con el producto elegido ya se sabe de cuántas se parte, aunque falte la
              // cantidad para saber en cuántas se termina.
              <span className={estilos.variacion}>
                <span>
                  {unidadBase
                    ? conUnidad(linea.existencias_anterior, unidadBase)
                    : formatearCantidad(linea.existencias_anterior)}
                </span>
                <span className={estilos.falta}>ahora</span>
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
        )}

        {descuento && (
          <div className={estilos.datoDescuento}>
            <dt>Descuento</dt>
            <dd>{descuento}</dd>
          </div>
        )}

        {factorConocido && (
          <div>
            <dt>Unidades por medida de este proveedor</dt>
            <dd>{formatearCantidad(factorConocido)}</dd>
          </div>
        )}
      </dl>
    </div>
  )
}

/**
 * El pie cierra la cuenta: lo que suman los renglones frente a lo que imprime la factura.
 * Es la comprobación que se hace con el documento delante.
 */
function Pie({
  entrada,
  lineas,
  conDescuento,
}: {
  entrada: EntradaDetalle
  lineas: LineaEntrada[]
  conDescuento: boolean
}) {
  const incluidas = lineas.filter((linea) => linea.incluido).length
  return (
    <tfoot>
      <tr>
        <td colSpan={conDescuento ? 8 : 7}>
          {/* El reparto va en un div: `display: flex` sobre la propia celda le quita su
              comportamiento de celda y descuadra las columnas. */}
          <div className={estilos.pieRotulo}>
            {incluidas === 1 ? '1 línea entra al inventario' : `${incluidas} líneas entran al inventario`}
          </div>
        </td>
        <td className={`${estilos.cifra} ${estilos.pieSuma}`}>
          {entrada.suma_lineas ? formatearImporte(entrada.suma_lineas) : '—'}
        </td>
        <td colSpan={2} />
      </tr>
    </tfoot>
  )
}
