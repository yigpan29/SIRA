import { RevisionMonetaria } from './RevisionMonetaria'
import { useState } from 'react'
import { Link, useLocation, useNavigate, useParams } from 'react-router'
import { ChevronLeft, CircleSlash, FileUp, PackagePlus, Plus, ScanText, SearchX, Sparkles } from 'lucide-react'
import { ErrorApi } from '../../api/cliente'
import {
  agregarLinea,
  borrarLinea,
  cancelarEntrada,
  confirmarEntrada,
  consultarEntrada,
  crearEntradaManual,
  corregirEntrada,
  corregirLinea,
  descartarAnotacion,
  procesarFactura,
  sustituirArchivo,
  urlDocumento,
} from '../../api/entradas'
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
import { formatearImporte } from '../../lib/cantidades'
import { conciliarLineas } from '../../lib/conciliacion'
import { mensajeDeError } from '../../lib/erroresFormulario'
import { formatearFechaHora, formatearFechaSola } from '../../lib/fechas'
import type {
  AvisoEntrada,
  CambiosEntrada,
  CambiosLinea,
  EntradaDetalle,
  LineaEntrada,
  LineaNueva,
  ResultadoConfirmacion,
} from '../../types/entradas'
import { useCatalogosProducto } from '../productos/useCatalogosProducto'
import { avisoCambiosEstado } from '../alertas/avisoCambioEstado'
import { useAlertas } from '../alertas/contextoAlertas'
import { DatoLeido } from './DatoLeido'
import { DatosEntradaEditables } from './DatosEntradaEditables'
import { esArchivoRepetido, type ArchivoPendiente } from './archivoRepetido'
import { DialogoArchivoRepetido } from './DialogoArchivoRepetido'
import { DialogoCancelacion } from './DialogoCancelacion'
import { DialogoProductoLinea } from './DialogoProductoLinea'
import { DialogoAgregarProducto } from './DialogoAgregarProducto'
import { InsigniaCoincidencia, InsigniaEstadoEntrada } from './InsigniasEntrada'
import { ResumenRevision } from './ResumenRevision'
import { PanelConfirmacion, ResumenConfirmacion } from './PanelConfirmacion'
import { PRESENTACION_ESTADO_ENTRADA } from './presentacionEntrada'
import { TablaLineasLeidas } from './TablaLineasLeidas'
import { TablaRevision } from './TablaRevision'
import { TotalesEntradaManual } from './TotalesEntradaManual'
import { estadosDeLineas, resumirLineas, type FiltroLineas } from './estadoLinea'
import { VisorDocumento } from './VisorDocumento'
import { ZonaCarga } from './ZonaCarga'
import estilos from './PaginaRevisionEntrada.module.css'

/** Estados en los que el borrador admite cambios, igual que `services/entradas.EDITABLES`. */
const EDITABLES = new Set(['BORRADOR', 'PENDIENTE_REVISION'])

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
} as const

const TITULO_AVISO = {
  DUPLICADO_REGISTRADO: 'Esta factura ya está registrada',
  DUPLICADO_BORRADOR: 'Hay otro borrador con este número',
  ARCHIVO_REPETIDO: 'Este archivo ya se cargó antes',
  DATOS_INCOMPLETOS: 'Faltan datos por completar',
  TOTALES_NO_CUADRAN: 'Los totales no cuadran',
  LECTURA: 'Anotación de la lectura',
} as const

/**
 * Revisión y confirmación de una entrada (RF-27 a RF-34).
 *
 * El documento a la izquierda y lo que se leyó de él a la derecha, para poder cotejar
 * sin cambiar de pantalla. Mientras la entrada sea un borrador, todo lo de la derecha es
 * corregible y **nada** ha tocado el inventario: la lectura de la IA es una propuesta
 * (RN-01) y las cifras que se ven abajo en cada línea son una previsualización calculada
 * por el mismo servicio que las registrará.
 *
 * Confirmar es el único momento en que se mueven existencias y costos, y ocurre en una
 * sola transacción (RF-33, RN-07). Después la entrada queda en modo lectura: un documento
 * confirmado no se edita, se revierte (RN-09).
 */
function borradorManualLocal(): EntradaDetalle {
  return {
    id: 0, origen: 'MANUAL', estado: 'PENDIENTE_REVISION', fecha: new Date().toISOString(),
    fecha_confirmacion: null, motivo: null, proveedor: null, proveedor_nuevo: null,
    totales_manual: { subtotal: '0.00', impuesto: '0.00', total: '0.00', tasa_impuesto: '7.00' },
    factura: null, archivo: null,
    proveedor_sugerido: { tipo: 'NUEVO', motivo: null, proveedor: null, candidatos: [], nombre_leido: null, ruc_leido: null },
    lineas: [], avisos: [], suma_lineas: null, extraccion_modelo: null,
    extraccion_fecha: null, extraccion_error: null, extraccion_intentos: 0,
    requisitos: [], puede_confirmarse: false,
  }
}

/** La factura del borrador sin guardar: solo existe si se escribió un número (RN-10). */
function facturaLocal(
  actual: EntradaDetalle['factura'],
  cambios: CambiosEntrada,
): EntradaDetalle['factura'] {
  const numero = cambios.numero === undefined ? (actual?.numero_original ?? null) : cambios.numero
  if (!numero) return null
  return {
    id: 0, numero_original: numero, numero_normalizado: null,
    fecha: cambios.fecha === undefined ? (actual?.fecha ?? null) : cambios.fecha,
    subtotal: null, descuento: null, impuesto: null, total: null, estado: 'BORRADOR', proveedor: null,
  }
}

export function PaginaRevisionEntrada({ nueva = false }: { nueva?: boolean }) {
  const { id } = useParams<{ id: string }>()
  const numero = Number(id)
  const navegar = useNavigate()
  const [borradorLocal, setBorradorLocal] = useState(borradorManualLocal)
  const [archivoManualPendiente, setArchivoManualPendiente] = useState<File | null>(null)
  const { avisar } = useAvisos()
  const { recargar: recargarAlertas } = useAlertas()

  const [procesando, setProcesando] = useState(false)
  const [errorProceso, setErrorProceso] = useState<string | null>(null)
  const [sustituyendo, setSustituyendo] = useState(false)
  const [repetido, setRepetido] = useState<ArchivoPendiente | null>(null)
  const [cancelando, setCancelando] = useState(false)
  const [errorArchivo, setErrorArchivo] = useState<string | null>(null)

  const consulta = useConsulta((senal) => nueva ? Promise.resolve(null) : consultarEntrada(numero, senal), [numero, nueva])
  // Cada corrección devuelve la entrada entera, ya recalculada: se usa esa respuesta en
  // vez de volver a pedirla, para que las cifras de abajo no parpadeen al teclear.
  const [corregida, setCorregida] = useState<EntradaDetalle | null>(null)
  // Una recarga del servidor descarta la copia local, sin pasar por un efecto.
  const [recibida, setRecibida] = useState(consulta.datos)
  if (consulta.datos !== recibida) {
    setRecibida(consulta.datos)
    setCorregida(null)
  }
  const entrada = nueva ? borradorLocal : corregida ?? consulta.datos

  const [resultado, setResultado] = useState<ResultadoConfirmacion | null>(null)
  const [lineaEnProducto, setLineaEnProducto] = useState<number | null>(null)
  const [filtroLineas, setFiltroLineas] = useState<FiltroLineas>('TODAS')
  const [agregando, setAgregando] = useState(false)
  const [eligiendoProducto, setEligiendoProducto] = useState(false)
  const editable = entrada !== null && EDITABLES.has(entrada.estado)

  // El estado de cada línea sale de los requisitos del backend: la regla de qué falta
  // para confirmar se consume, no se reimplementa aquí (AGENTS §5).
  const estadosLineas = entrada ? estadosDeLineas(entrada) : new Map()
  const resumenLineas = resumirLineas(estadosLineas)
  const lineasVisibles =
    entrada === null
      ? []
      : filtroLineas === 'TODAS'
        ? entrada.lineas
        : entrada.lineas.filter((linea) => estadosLineas.get(linea.id) === filtroLineas)
  const lineaDelDialogo = entrada?.lineas.find((linea) => linea.id === lineaEnProducto) ?? null
  // Los catálogos (unidades, categorías y proveedores) solo hacen falta para corregir.
  const catalogos = useCatalogosProducto(editable)

  useTituloDocumento(nueva ? 'Nueva entrada manual' : entrada ? `Entrada n.º ${entrada.id}` : 'Entrada')

  const guardarEntrada = async (cambios: CambiosEntrada) => {
    if (nueva) {
      setBorradorLocal((actual) => ({
        ...actual,
        motivo: cambios.motivo === undefined ? actual.motivo : cambios.motivo,
        proveedor: cambios.proveedor_id === undefined ? actual.proveedor :
          (catalogos.datos?.proveedores.find((p) => p.id === cambios.proveedor_id) ?? null),
        proveedor_nuevo: cambios.proveedor_nuevo === undefined ? actual.proveedor_nuevo : cambios.proveedor_nuevo,
        factura: facturaLocal(actual.factura, cambios),
      }))
      return
    }
    setCorregida(await corregirEntrada(numero, cambios))
  }

  const guardarLinea = (lineaId: number) => async (cambios: CambiosLinea) => {
    setCorregida(await corregirLinea(numero, lineaId, cambios))
  }

  const nuevaLinea = async () => {
    setAgregando(true)
    try {
      // Una línea escrita a mano nace con la cantidad mínima y se completa revisando.
      setCorregida(await agregarLinea(numero, { cantidad: '1' }))
    } catch (motivo) {
      avisar({ tono: 'error', mensaje: 'No se pudo añadir la línea', detalle: mensajeDeError(motivo) })
    } finally {
      setAgregando(false)
    }
  }

  const agregarProducto = async (datos: LineaNueva) => {
    if (nueva) {
      const creada = await crearEntradaManual({
        motivo: borradorLocal.motivo,
        proveedor_id: borradorLocal.proveedor?.id ?? null,
        proveedor_nuevo: borradorLocal.proveedor_nuevo,
        numero: borradorLocal.factura?.numero_original,
        fecha: borradorLocal.factura?.fecha,
        lineas: [datos],
      })
      if (archivoManualPendiente) {
        try {
          await sustituirArchivo(creada.id, archivoManualPendiente)
        } catch (motivo) {
          avisar({ tono: 'error', mensaje: 'La entrada se guardó, pero falta adjuntar la factura', detalle: mensajeDeError(motivo) })
        }
        setArchivoManualPendiente(null)
      }
      navegar(`/entradas/${creada.id}`, { replace: true })
      return
    }
    setCorregida(await agregarLinea(numero, datos))
    setFiltroLineas('TODAS')
  }

  const quitarLinea = (lineaId: number) => async () => {
    try {
      setCorregida(await borrarLinea(numero, lineaId))
      avisar({ tono: 'exito', mensaje: 'Línea borrada' })
    } catch (motivo) {
      avisar({ tono: 'error', mensaje: 'No se pudo borrar la línea', detalle: mensajeDeError(motivo) })
    }
  }

  const quitarAnotacion = async (mensaje: string) => {
    try {
      setCorregida(await descartarAnotacion(numero, mensaje))
    } catch (motivo) {
      avisar({ tono: 'error', mensaje: 'No se pudo quitar la anotación', detalle: mensajeDeError(motivo) })
    }
  }

  const confirmar = async () => {
    const registrada = await confirmarEntrada(numero)
    setCorregida(registrada.entrada)
    setResultado(registrada)
    avisar({
      tono: registrada.ya_estaba_confirmada ? 'info' : 'exito',
      mensaje: registrada.ya_estaba_confirmada ? 'La entrada ya estaba confirmada' : 'Entrada confirmada',
      detalle: registrada.ya_estaba_confirmada
        ? 'No se volvió a sumar nada al inventario.'
        : 'Las existencias y los costos ya están actualizados.',
    })
    if (!registrada.ya_estaba_confirmada) {
      // Qué productos cruzaron su punto de reorden al entrar la mercancía (RF-08). Los
      // estados los devuelve la confirmación: aquí no se compara nada (RN-25).
      const cambio = avisoCambiosEstado(
        registrada.lineas.map((aplicada) => ({
          nombre:
            registrada.entrada.lineas.find((linea) => linea.id === aplicada.linea_id)?.producto
              ?.nombre ?? 'Un producto',
          anterior: aplicada.estado_anterior,
          posterior: aplicada.estado_posterior,
        })),
      )
      if (cambio) avisar(cambio)
      // El contador de la campana mira las mismas existencias (RN-22).
      recargarAlertas()
    }
  }

  const cancelar = async (motivo: string) => {
    setCorregida(await cancelarEntrada(numero, motivo || undefined))
    avisar({ tono: 'info', mensaje: 'Entrada cancelada', detalle: 'El inventario no se tocó.' })
  }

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
      if (esArchivoRepetido(motivo)) {
        cerrarSustitucion()
        setRepetido({ archivo, mensaje: motivo.message })
      } else {
        setErrorArchivo(motivo instanceof ErrorApi ? motivo.message : 'No se pudo cargar el archivo.')
      }
      setSustituyendo(false)
    }
  }

  const sustituirDeTodosModos = async (archivo: File) => {
    await sustituirArchivo(numero, archivo, true)
    setRepetido(null)
    avisar({ tono: 'exito', mensaje: 'Documento sustituido', detalle: archivo.name })
    consulta.recargar()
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
  // Una entrada confirmada o cancelada no se vuelve a leer ni cambia de documento: el
  // backend responde 409 (RN-09), así que ofrecerlo sería ofrecer un error.
  const puedeLeer = editable && entrada.origen === 'IA' && entrada.archivo !== null && entrada.estado !== 'PROCESANDO'
  // Un borrador con su factura sin leer todavía no se corrige: primero se lee, o se
  // escribe a mano desde «Entrada manual». Así no se ofrece rellenar a ciegas lo
  // que la IA va a rellenar en un clic (RNF-13).
  const corregible = editable && (yaLeida || entrada.origen === 'MANUAL')
  const manualSinDocumento = entrada.origen === 'MANUAL' && !entrada.archivo

  return (
    <>
      <EnlaceVolver />
      <EncabezadoPagina
        titulo={nueva ? 'Nueva entrada manual' : `Entrada n.º ${entrada.id}`}
        descripcion={entrada.origen === 'MANUAL' ? 'Registra la mercancía que recibiste. La factura adjunta se conserva como respaldo, sin lectura con IA.' : PRESENTACION_ESTADO_ENTRADA[entrada.estado].explicacion}
        icono={manualSinDocumento ? <PackagePlus strokeWidth={1.75} /> : <ScanText strokeWidth={1.75} />}
        acciones={
          <div className={estilos.accionesEncabezado}>
            {nueva ? <span className={estilos.sinGuardar}>Sin guardar</span> : <InsigniaEstadoEntrada estado={entrada.estado} />}
            {/* Sin leer aún no hay panel de confirmación: se descarta desde aquí. */}
            {editable && !corregible && (
              <Boton
                variante="peligro"
                icono={<CircleSlash aria-hidden="true" size={16} />}
                onClick={() => setCancelando(true)}
              >
                Cancelar la entrada
              </Boton>
            )}
            {entrada.archivo && editable && (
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

      {resultado && (
        <div className={estilos.aviso}>
          <ResumenConfirmacion resultado={resultado} entrada={entrada} />
        </div>
      )}

      {editable && <RevisionMonetaria problemas={entrada.inconsistencias_monetarias ?? []} guardar={(motivo) => guardarEntrada({ revision_monetaria: motivo })} />}
      {entrada.avisos.filter((aviso) => aviso.tipo !== 'DATOS_INCOMPLETOS').map((aviso) => (
        <div className={estilos.aviso} key={`${aviso.tipo}-${aviso.entrada_id ?? aviso.factura_id ?? aviso.mensaje}`}>
          <Alerta
            tono={TONO_AVISO[aviso.tipo]}
            titulo={TITULO_AVISO[aviso.tipo]}
            accion={aviso.entrada_id === null ? null : <EnlaceAviso aviso={aviso} />}
            // Solo lo que anotó la IA se puede quitar: los demás avisos siguen hasta resolverse.
            alCerrar={aviso.tipo === 'LECTURA' ? () => quitarAnotacion(aviso.mensaje) : undefined}
            etiquetaCerrar="Quitar la anotación"
          >
            {aviso.mensaje}
          </Alerta>
        </div>
      ))}

      <div className={manualSinDocumento ? estilos.manual : estilos.columnas}>
        {!manualSinDocumento && <div className={estilos.documento}>
          {entrada.archivo ? (
            <VisorDocumento
              archivo={entrada.archivo}
              url={urlDocumento(entrada.id)}
              urlDescarga={urlDocumento(entrada.id, true)}
            />
          ) : (
            <Tarjeta titulo="Documento">
              {/* Una entrada cerrada no admite documento: el backend responde 409, así que
                  ofrecer la carga sería ofrecer un botón que siempre falla (RN-09). */}
              <p className={estilos.sinDocumento}>
                {editable
                  ? 'Esta entrada no tiene un documento cargado. Carga la factura para poder leerla.'
                  : 'Esta entrada se registró sin documento: sus datos se escribieron a mano.'}
              </p>
              {editable && (
                <ZonaCarga
                  alElegir={sustituir}
                  cargando={sustituyendo}
                  error={errorArchivo}
                  textoBoton="Cargar factura"
                />
              )}
            </Tarjeta>
          )}
        </div>}

        <div className={estilos.datos}>
          {manualSinDocumento && editable && (
            <Tarjeta titulo="Factura de respaldo (opcional)">
              {archivoManualPendiente && (
                <p>{archivoManualPendiente.name}. Se adjuntará al guardar el primer producto.</p>
              )}
              <ZonaCarga
                alElegir={nueva ? setArchivoManualPendiente : sustituir}
                cargando={sustituyendo}
                error={errorArchivo}
                textoBoton={archivoManualPendiente ? 'Cambiar factura de respaldo' : 'Adjuntar factura'}
                lecturaIA={false}
              />
            </Tarjeta>
          )}
          <Tarjeta
            titulo={manualSinDocumento ? 'Datos de la entrada' : 'Datos de la factura'}
            descripcion={
              manualSinDocumento ? undefined : corregible
                ? 'Corrige lo que haga falta: cada dato se guarda al salir del campo. Nada se ha registrado todavía.'
                : yaLeida
                  ? 'Así quedó registrado el documento.'
                  : 'Todavía no se ha leído el documento.'
            }
          >
            {corregible ? (
              <DatosEntradaEditables
                entrada={entrada}
                catalogos={catalogos.datos ?? null}
                editable={editable}
                guardar={guardarEntrada}
              />
            ) : yaLeida || entrada.origen === 'MANUAL' ? (
              <DatosFactura entrada={entrada} />
            ) : (
              <SinLeer />
            )}
          </Tarjeta>

          {corregible && !manualSinDocumento && (
            <PanelConfirmacion entrada={entrada} alConfirmar={confirmar} alCancelar={cancelar} />
          )}

          {entrada.extraccion_fecha && (
            <p className={estilos.procedencia}>
              Leída el {formatearFechaHora(entrada.extraccion_fecha)}
              {entrada.extraccion_modelo ? ` con ${entrada.extraccion_modelo}` : ''}
              {entrada.extraccion_intentos > 1 ? ` · ${entrada.extraccion_intentos} lecturas` : ''}.
            </p>
          )}
        </div>
      </div>

      {corregible ? (
        <section className={estilos.lineas}>
          <Tarjeta
            titulo={manualSinDocumento ? 'Productos recibidos' : 'Líneas de la factura'}
            descripcion={manualSinDocumento ? (entrada.proveedor ? `Catálogo de ${entrada.proveedor.nombre_comercial}` : 'Sin proveedor: puedes elegir cualquier producto.') : 'Corrige en las casillas lo que haga falta. En azul, lo que calcula el sistema cuando difiere de lo escrito.'}
            acciones={
              (!manualSinDocumento || entrada.lineas.length > 0) && <Boton
                variante={manualSinDocumento ? 'primario' : 'secundario'}
                cargando={agregando}
                icono={<Plus aria-hidden="true" size={16} />}
                onClick={manualSinDocumento ? () => setEligiendoProducto(true) : nuevaLinea}
              >
                {manualSinDocumento ? 'Añadir producto' : 'Añadir una línea'}
              </Boton>
            }
            sinRelleno
          >
            {entrada.lineas.length > 0 && (
              <div className={estilos.barraLineas}>
                <ResumenRevision resumen={resumenLineas} filtro={filtroLineas} alFiltrar={setFiltroLineas} />
              </div>
            )}
            {entrada.lineas.length === 0 ? (
              manualSinDocumento ? <div className={estilos.vacioManual}>
                <div className={estilos.selloProducto}><PackagePlus size={32} strokeWidth={1.5} aria-hidden="true" /></div>
                <div><h3>¿Qué recibiste?</h3><p>Elige un producto e indica la cantidad y el costo.</p></div>
                <Boton variante="primario" icono={<Plus size={18} aria-hidden="true" />} onClick={() => setEligiendoProducto(true)}>Añadir producto</Boton>
              </div> : <p className={`${estilos.sinLineas} ${estilos.conRelleno}`}>
                <>Esta entrada todavía no tiene líneas. Añade una por cada producto que llegó:
                hay que indicar el producto, la cantidad, cuántas unidades base trae cada
                medida de la factura y el costo.</>
              </p>
            ) : lineasVisibles.length === 0 ? (
              <p className={`${estilos.sinLineas} ${estilos.conRelleno}`}>
                Ninguna línea está en ese grupo ahora mismo.{' '}
                <button type="button" className={estilos.quitarFiltro} onClick={() => setFiltroLineas('TODAS')}>
                  Ver todas las líneas
                </button>
              </p>
            ) : (
              <TablaRevision
                entrada={entrada}
                unidades={catalogos.datos?.unidades ?? []}
                lineas={lineasVisibles}
                estados={estadosLineas}
                editable={editable}
                guardar={guardarLinea}
                alAbrirProducto={setLineaEnProducto}
                // Una línea leída de la factura no se borra: se excluye (RF-30).
                alBorrar={(lineaId) =>
                  entrada.lineas.find((linea) => linea.id === lineaId)?.leida ? null : quitarLinea(lineaId)
                }
              />
            )}
          </Tarjeta>
        </section>
      ) : (
        yaLeida && (
          <section className={estilos.lineas}>
            <Tarjeta
              titulo={tituloLineas(entrada.lineas)}
              descripcion="Lo que dice el documento y lo que el catálogo ya tiene registrado."
              sinRelleno
            >
              <TablaLineasLeidas lineas={entrada.lineas} />
            </Tarjeta>
          </section>
        )
      )}

      {manualSinDocumento && <TotalesEntradaManual totales={entrada.totales_manual} />}

      {manualSinDocumento && corregible && !nueva && (
        <section className={estilos.lineas}>
          <PanelConfirmacion entrada={entrada} alConfirmar={confirmar} alCancelar={cancelar} />
        </section>
      )}

      {nueva && (
        <p className={estilos.notaManual}>Se guarda al añadir el primer producto.</p>
      )}

      {eligiendoProducto && (
        <DialogoAgregarProducto key={entrada.proveedor?.id ?? 'todos'} catalogos={catalogos.datos ?? null}
          proveedor={entrada.proveedor}
          alCerrar={() => setEligiendoProducto(false)} alAgregar={agregarProducto} />
      )}

      {lineaDelDialogo && (
        <DialogoProductoLinea
          entradaId={entrada.id}
          proveedorId={manualSinDocumento ? entrada.proveedor?.id : undefined}
          abierto
          linea={lineaDelDialogo}
          catalogos={catalogos.datos ?? null}
          alCerrar={() => setLineaEnProducto(null)}
          alGuardar={guardarLinea(lineaDelDialogo.id)}
        />
      )}

      <DialogoArchivoRepetido
        pendiente={repetido}
        alProceder={sustituirDeTodosModos}
        alCerrar={() => setRepetido(null)}
      />
      <DialogoCancelacion
        abierto={cancelando}
        alCerrar={() => setCancelando(false)}
        alCancelarEntrada={cancelar}
      />

      <Modal abierto={sustitucionAbierta} titulo="Sustituir el documento" alCerrar={cerrarSustitucion}>
        <p className={estilos.explicacion}>
          {entrada.origen === 'MANUAL'
            ? 'El archivo nuevo reemplaza al respaldo anterior. Los datos escritos a mano se conservan.'
            : 'El archivo nuevo reemplaza al anterior y habrá que volver a leer la factura. Útil cuando la foto salió borrosa o se cargó el documento equivocado.'}
        </p>
        <ZonaCarga alElegir={sustituir} cargando={sustituyendo} error={errorArchivo} textoBoton="Elegir el nuevo archivo" lecturaIA={entrada.origen === 'IA'} />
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
  const sugerido = entrada.proveedor_sugerido
  const manual = entrada.origen === 'MANUAL' && !entrada.archivo
  // Sin documento cargado no hubo lectura que fallara (PRD §8.1).
  const ausente = entrada.archivo ? 'No legible' : 'Sin dato'
  // Se concilia contra el SUBTOTAL: el total lleva impuestos, que no están en las
  // líneas, así que compararlo con la suma marcaría siempre un descuadre falso (RN-18).
  const conciliacion = conciliarLineas(
    factura?.subtotal ?? null,
    factura?.descuento ?? null,
    entrada.suma_lineas,
  )

  return (
    <>
      <dl className={estilos.reticula}>
        {/* Una vez elegido, el proveedor de la entrada manda: la coincidencia de la IA
            era una sugerencia y ya cumplió su papel (RN-01). */}
        {entrada.proveedor ? (
          <DatoLeido
            rotulo="Proveedor"
            ancho="ancho"
            nota={sugerido.ruc_leido ? `RUC ${sugerido.ruc_leido}` : null}
          >
            <Link to={`/proveedores?busqueda=${encodeURIComponent(entrada.proveedor.nombre_comercial)}`}>
              {entrada.proveedor.nombre_comercial}
            </Link>
          </DatoLeido>
        ) : (
          <DatoLeido
            rotulo="Proveedor"
            ancho="ancho"
            insignia={manual && !sugerido.nombre_leido ? null : <InsigniaCoincidencia tipo={sugerido.tipo} />}
            ausente={manual ? 'Sin proveedor' : undefined}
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
        )}
        {!entrada.proveedor && sugerido.motivo && sugerido.tipo !== 'EXACTA' && (
          <p className={estilos.notaProveedor}>
            Hay {sugerido.candidatos.length === 1 ? 'un proveedor' : `${sugerido.candidatos.length} proveedores`} que
            coinciden por {sugerido.motivo}: {sugerido.candidatos.map((c) => c.nombre_comercial).join(', ')}.
          </p>
        )}
        <DatoLeido rotulo="N.º de factura" ausente={manual ? 'Sin factura' : ausente}>{factura?.numero_original}</DatoLeido>
        <DatoLeido rotulo="Fecha" ausente={ausente}>{factura?.fecha ? formatearFechaSola(factura.fecha) : null}</DatoLeido>
        {manual && (
          <DatoLeido rotulo="Motivo de la entrada" ancho="ancho" ausente="Sin motivo">{entrada.motivo}</DatoLeido>
        )}
      </dl>

      {/* En una entrada manual los importes van al pie, calculados de las líneas. */}
      {!manual && <dl className={estilos.totales}>
        <DatoLeido rotulo="Subtotal" ausente={ausente}>{factura?.subtotal ? formatearImporte(factura.subtotal) : null}</DatoLeido>
        <DatoLeido rotulo="Descuento" ausente={ausente}>
          {factura?.descuento ? formatearImporte(factura.descuento) : null}
        </DatoLeido>
        <DatoLeido rotulo="Impuesto" ausente={ausente}>{factura?.impuesto ? formatearImporte(factura.impuesto) : null}</DatoLeido>
        <DatoLeido rotulo="Total" ausente={ausente}>{factura?.total ? formatearImporte(factura.total) : null}</DatoLeido>
        <DatoLeido rotulo="Suma de las líneas">
          {entrada.suma_lineas ? formatearImporte(entrada.suma_lineas) : null}
        </DatoLeido>
        {conciliacion !== null && (
          <DatoLeido rotulo="Subtotal menos líneas">
            <span className={conciliacion.cuadra ? estilos.cuadra : estilos.descuadra}>
              {formatearImporte(conciliacion.diferencia)}
            </span>
          </DatoLeido>
        )}
      </dl>}
    </>
  )
}

/** Cuántas líneas tiene la entrada, en palabras. */
function tituloLineas(lineas: LineaEntrada[]): string {
  if (lineas.length === 0) return 'Líneas de la entrada'
  const incluidas = lineas.filter((linea) => linea.incluido).length
  const total = lineas.length === 1 ? '1 línea' : `${lineas.length} líneas`
  return incluidas === lineas.length ? total : `${total} · ${incluidas} incluidas`
}
