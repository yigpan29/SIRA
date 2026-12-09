import { useState } from 'react'
import { Link, useLocation, useParams } from 'react-router'
import { ChevronLeft, FileUp, ScanText, SearchX, Sparkles } from 'lucide-react'
import { ErrorApi } from '../../api/cliente'
import { consultarEntrada, procesarFactura, sustituirArchivo } from '../../api/entradas'
import { Alerta } from '../../components/ui/Alerta'
import { Boton } from '../../components/ui/Boton'
import { EncabezadoPagina } from '../../components/ui/EncabezadoPagina'
import { EnlaceBoton } from '../../components/ui/EnlaceBoton'
import { EstadoVacio } from '../../components/ui/EstadoVacio'
import { IndicadorCarga } from '../../components/ui/IndicadorCarga'
import { Modal } from '../../components/ui/Modal'
import { Tarjeta } from '../../components/ui/Tarjeta'
import { useAvisos } from '../../components/ui/contextoAvisos'
import { useConsulta } from '../../hooks/useConsulta'
import { useTituloDocumento } from '../../hooks/useTituloDocumento'
import { formatearImporte, restar } from '../../lib/cantidades'
import { formatearFechaHora, formatearFechaSola } from '../../lib/fechas'
import type { AvisoEntrada, EntradaDetalle } from '../../types/entradas'
import { DatoLeido } from './DatoLeido'
import { InsigniaCoincidencia, InsigniaEstadoEntrada } from './InsigniasEntrada'
import { PRESENTACION_ESTADO_ENTRADA } from './presentacionEntrada'
import { TablaLineasLeidas } from './TablaLineasLeidas'
import { VisorDocumento } from './VisorDocumento'
import { ZonaCarga } from './ZonaCarga'
import estilos from './PaginaRevisionEntrada.module.css'

/**
 * Tono y título de cada aviso del backend (RF-24, RF-25).
 *
 * `LECTURA` recoge lo que la IA anotó mientras leía ("el sello tapa la fecha"), no un
 * fallo: la factura sí se leyó. Va como advertencia, no como error; el fallo del
 * servicio de lectura se muestra aparte.
 */
const TONO_AVISO = {
  DUPLICADO_REGISTRADO: 'error',
  DUPLICADO_BORRADOR: 'advertencia',
  ARCHIVO_REPETIDO: 'advertencia',
  DATOS_INCOMPLETOS: 'advertencia',
  TOTALES_NO_CUADRAN: 'advertencia',
  LECTURA: 'advertencia',
  MONEDA: 'advertencia',
} as const

const TITULO_AVISO = {
  DUPLICADO_REGISTRADO: 'Esta factura ya está registrada',
  DUPLICADO_BORRADOR: 'Hay otro borrador con este número',
  ARCHIVO_REPETIDO: 'Este archivo ya se cargó antes',
  DATOS_INCOMPLETOS: 'Faltan datos por completar',
  TOTALES_NO_CUADRAN: 'Los totales no cuadran',
  LECTURA: 'Anotación de la lectura',
  MONEDA: 'La factura está en otra moneda',
} as const

/**
 * Revisión de una factura leída (RF-27 en lo que toca a presentar el documento y los
 * datos extraídos).
 *
 * Esta pantalla **solo muestra**: la lectura de la IA es una propuesta y nada de lo que
 * hay aquí ha tocado el inventario ni los costos (RN-01). Corregir las líneas, asignar
 * productos y confirmar la entrada son la issue 06.
 */
export function PaginaRevisionEntrada() {
  const { id } = useParams<{ id: string }>()
  const numero = Number(id)
  const { avisar } = useAvisos()

  const [procesando, setProcesando] = useState(false)
  const [errorProceso, setErrorProceso] = useState<string | null>(null)
  const [sustituyendo, setSustituyendo] = useState(false)
  const [errorArchivo, setErrorArchivo] = useState<string | null>(null)

  const consulta = useConsulta((senal) => consultarEntrada(numero, senal), [numero])
  const entrada = consulta.datos

  useTituloDocumento(entrada ? `Entrada n.º ${entrada.id}` : 'Entrada')

  const leer = async (forzar: boolean) => {
    setProcesando(true)
    setErrorProceso(null)
    try {
      const leida = await procesarFactura(numero, forzar)
      avisar({
        tono: 'exito',
        mensaje: 'Factura leída',
        detalle: `${leida.lineas.length === 1 ? '1 línea' : `${leida.lineas.length} líneas`} por revisar`,
      })
      consulta.recargar()
    } catch (motivo) {
      setErrorProceso(motivo instanceof ErrorApi ? motivo.message : 'No se pudo leer la factura.')
    } finally {
      setProcesando(false)
    }
  }

  const sustituir = async (archivo: File) => {
    setSustituyendo(true)
    setErrorArchivo(null)
    try {
      await sustituirArchivo(numero, archivo)
      avisar({ tono: 'exito', mensaje: 'Documento sustituido', detalle: archivo.name })
      setSustituyendo(false)
      setErrorArchivo(null)
      consulta.recargar()
      cerrarSustitucion()
    } catch (motivo) {
      setErrorArchivo(motivo instanceof ErrorApi ? motivo.message : 'No se pudo cargar el archivo.')
      setSustituyendo(false)
    }
  }

  const [sustitucionAbierta, setSustitucionAbierta] = useState(false)
  const cerrarSustitucion = () => {
    setSustitucionAbierta(false)
    setErrorArchivo(null)
  }

  if (consulta.cargando && !entrada) return <IndicadorCarga texto="Cargando la entrada…" />

  if (!entrada) {
    return (
      <>
        <EnlaceVolver />
        <EstadoVacio
          icono={<SearchX size={24} strokeWidth={1.75} />}
          titulo={consulta.estadoError === 404 ? 'Esta entrada no existe' : 'No se pudo cargar la entrada'}
          descripcion={
            consulta.estadoError === 404
              ? 'Puede que el enlace esté incompleto o que la entrada se haya cancelado.'
              : (consulta.error ?? 'Vuelve a intentarlo en un momento.')
          }
          accion={
            consulta.estadoError === 404 ? (
              <EnlaceBoton to="/entradas">Ir a las entradas</EnlaceBoton>
            ) : (
              <Boton onClick={consulta.recargar}>Reintentar</Boton>
            )
          }
        />
      </>
    )
  }

  const yaLeida = entrada.lineas.length > 0 || entrada.factura !== null
  const puedeLeer = entrada.archivo !== null && entrada.estado !== 'PROCESANDO'

  return (
    <>
      <EnlaceVolver />
      <EncabezadoPagina
        titulo={`Entrada n.º ${entrada.id}`}
        descripcion={PRESENTACION_ESTADO_ENTRADA[entrada.estado].explicacion}
        icono={<ScanText strokeWidth={1.75} />}
        acciones={
          <div className={estilos.accionesEncabezado}>
            <InsigniaEstadoEntrada estado={entrada.estado} />
            {entrada.archivo && (
              <Boton
                variante="secundario"
                icono={<FileUp aria-hidden="true" size={16} />}
                onClick={() => setSustitucionAbierta(true)}
              >
                Sustituir documento
              </Boton>
            )}
            {puedeLeer && (
              <Boton
                variante="primario"
                cargando={procesando}
                icono={<Sparkles aria-hidden="true" size={16} />}
                onClick={() => leer(yaLeida)}
              >
                {procesando ? 'Leyendo…' : yaLeida ? 'Volver a leer con IA' : 'Leer con IA'}
              </Boton>
            )}
          </div>
        }
      />

      {errorProceso && (
        <div className={estilos.aviso}>
          <Alerta
            tono="error"
            titulo="No se pudo leer la factura"
            accion={
              <Boton variante="sutil" onClick={() => leer(yaLeida)}>
                Reintentar
              </Boton>
            }
          >
            {errorProceso}
          </Alerta>
        </div>
      )}

      {entrada.avisos.map((aviso) => (
        <div className={estilos.aviso} key={`${aviso.tipo}-${aviso.entrada_id ?? aviso.factura_id ?? ''}`}>
          <Alerta tono={TONO_AVISO[aviso.tipo]} titulo={TITULO_AVISO[aviso.tipo]} accion={<EnlaceAviso aviso={aviso} />}>
            {aviso.mensaje}
          </Alerta>
        </div>
      ))}

      <div className={estilos.columnas}>
        <div className={estilos.documento}>
          {entrada.archivo ? (
            <VisorDocumento entradaId={entrada.id} archivo={entrada.archivo} />
          ) : (
            <Tarjeta titulo="Documento">
              <p className={estilos.sinDocumento}>
                Esta entrada no tiene un documento cargado. Carga la factura para poder leerla.
              </p>
              <ZonaCarga alElegir={sustituir} cargando={sustituyendo} error={errorArchivo} textoBoton="Cargar factura" />
            </Tarjeta>
          )}
        </div>

        <div className={estilos.datos}>
          <Tarjeta
            titulo="Datos de la factura"
            descripcion={
              yaLeida
                ? 'Leídos del documento. Nada se ha registrado todavía.'
                : 'Todavía no se ha leído el documento.'
            }
          >
            {yaLeida ? <DatosFactura entrada={entrada} /> : <SinLeer />}
          </Tarjeta>

          {entrada.extraccion_fecha && (
            <p className={estilos.procedencia}>
              Leída el {formatearFechaHora(entrada.extraccion_fecha)}
              {entrada.extraccion_modelo ? ` con ${entrada.extraccion_modelo}` : ''}
              {entrada.extraccion_intentos > 1 ? ` · ${entrada.extraccion_intentos} lecturas` : ''}.
            </p>
          )}
        </div>
      </div>

      {yaLeida && (
        <section className={estilos.lineas}>
          <Tarjeta
            titulo={entrada.lineas.length === 1 ? '1 línea leída' : `${entrada.lineas.length} líneas leídas`}
            descripcion="Lo que dice el documento y lo que el catálogo ya tiene registrado."
            sinRelleno
          >
            <TablaLineasLeidas lineas={entrada.lineas} moneda={entrada.factura?.moneda ?? null} />
          </Tarjeta>
        </section>
      )}

      <Modal abierto={sustitucionAbierta} titulo="Sustituir el documento" alCerrar={cerrarSustitucion}>
        <p className={estilos.explicacion}>
          El archivo nuevo reemplaza al anterior y habrá que volver a leer la factura. Útil cuando la
          foto salió borrosa o se cargó el documento equivocado.
        </p>
        <ZonaCarga alElegir={sustituir} cargando={sustituyendo} error={errorArchivo} textoBoton="Elegir el nuevo archivo" />
      </Modal>
    </>
  )
}

/** Vuelve al listado tal como se dejó (búsqueda, vista, orden y página) si se llegó desde él. */
function EnlaceVolver() {
  const { state } = useLocation()
  const desde = (state as { desdeListado?: unknown } | null)?.desdeListado
  const consulta = typeof desde === 'string' && desde.startsWith('?') ? desde : ''
  return (
    <Link to={`/entradas${consulta}`} className={estilos.volver}>
      <ChevronLeft aria-hidden="true" size={16} />
      Entradas de inventario
    </Link>
  )
}

/** Enlace a la entrada o la factura con la que se detectó el duplicado (RF-25). */
function EnlaceAviso({ aviso }: { aviso: AvisoEntrada }) {
  if (aviso.entrada_id === null) return null
  return <Link to={`/entradas/${aviso.entrada_id}`}>Ver esa entrada</Link>
}

function SinLeer() {
  return (
    <p className={estilos.sinLeer}>
      El documento está guardado tal como llegó. Pulsa <strong>Leer con IA</strong> cuando quieras
      extraer los datos: así no se gasta una lectura sin querer.
    </p>
  )
}

/** Cabecera de la factura: proveedor, número, fecha y totales (RF-20). */
function DatosFactura({ entrada }: { entrada: EntradaDetalle }) {
  const factura = entrada.factura
  const moneda = factura?.moneda ?? null
  const sugerido = entrada.proveedor_sugerido
  // Se concilia contra el SUBTOTAL: el total lleva impuestos, que no están en las
  // líneas, así que compararlo con la suma marcaría siempre un descuadre falso (RN-18).
  const descuadre =
    factura?.subtotal && entrada.suma_lineas ? restar(factura.subtotal, entrada.suma_lineas) : null

  return (
    <>
      <dl className={estilos.reticula}>
        <DatoLeido
          rotulo="Proveedor"
          ancho="ancho"
          insignia={<InsigniaCoincidencia tipo={sugerido.tipo} />}
          nota={sugerido.ruc_leido ? `RUC ${sugerido.ruc_leido}` : null}
        >
          {sugerido.proveedor ? (
            // Reconocido en el catálogo: se enlaza, pero sigue sin asignarse (RN-01).
            <Link to={`/proveedores?busqueda=${encodeURIComponent(sugerido.proveedor.nombre_comercial)}`}>
              {sugerido.proveedor.nombre_comercial}
            </Link>
          ) : (
            sugerido.nombre_leido
          )}
        </DatoLeido>
        {sugerido.motivo && sugerido.tipo !== 'EXACTA' && (
          <p className={estilos.notaProveedor}>
            Hay {sugerido.candidatos.length === 1 ? 'un proveedor' : `${sugerido.candidatos.length} proveedores`} que
            coinciden por {sugerido.motivo}: {sugerido.candidatos.map((c) => c.nombre_comercial).join(', ')}.
          </p>
        )}
        <DatoLeido rotulo="N.º de factura">{factura?.numero_original}</DatoLeido>
        <DatoLeido rotulo="Fecha">{factura?.fecha ? formatearFechaSola(factura.fecha) : null}</DatoLeido>
        <DatoLeido rotulo="Moneda">{moneda}</DatoLeido>
      </dl>

      <dl className={estilos.totales}>
        <DatoLeido rotulo="Subtotal">{factura?.subtotal ? formatearImporte(factura.subtotal, moneda) : null}</DatoLeido>
        <DatoLeido rotulo="Descuento">
          {factura?.descuento ? formatearImporte(factura.descuento, moneda) : null}
        </DatoLeido>
        <DatoLeido rotulo="Impuesto">{factura?.impuesto ? formatearImporte(factura.impuesto, moneda) : null}</DatoLeido>
        <DatoLeido rotulo="Total">{factura?.total ? formatearImporte(factura.total, moneda) : null}</DatoLeido>
        <DatoLeido rotulo="Suma de las líneas">
          {entrada.suma_lineas ? formatearImporte(entrada.suma_lineas, moneda) : null}
        </DatoLeido>
        {descuadre !== null && (
          <DatoLeido rotulo="Subtotal menos líneas">
            <span className={descuadre === '0' ? estilos.cuadra : estilos.descuadra}>
              {formatearImporte(descuadre, moneda)}
            </span>
          </DatoLeido>
        )}
      </dl>
    </>
  )
}
