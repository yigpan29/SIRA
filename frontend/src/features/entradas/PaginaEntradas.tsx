import { useState } from 'react'
import { useLocation, useNavigate, useSearchParams } from 'react-router'
import { CircleSlash, FileSearch, FileText, FilePlus2, History, PencilLine } from 'lucide-react'
import { cancelarEntrada, cargarFactura, listarEntradas } from '../../api/entradas'
import { Boton } from '../../components/ui/Boton'
import { CampoBusqueda } from '../../components/ui/CampoBusqueda'
import { EncabezadoPagina } from '../../components/ui/EncabezadoPagina'
import { EnlaceBoton } from '../../components/ui/EnlaceBoton'
import { FiltrosAplicados, type FiltroAplicado } from '../../components/ui/FiltrosAplicados'
import { Paginacion } from '../../components/ui/Paginacion'
import { PestanasFiltro, type OpcionPestana } from '../../components/ui/PestanasFiltro'
import { Tabla, type ColumnaTabla } from '../../components/ui/Tabla'
import { useAvisos } from '../../components/ui/contextoAvisos'
import { useConsulta } from '../../hooks/useConsulta'
import { useTituloDocumento } from '../../hooks/useTituloDocumento'
import { ErrorApi } from '../../api/cliente'
import { formatearImporte } from '../../lib/cantidades'
import { formatearFechaHora, formatearFechaSola } from '../../lib/fechas'
import { siguienteOrden } from '../../lib/ordenListado'
import { moduloDe } from '../../routes/modulos'
import type { EntradaDetalle, EntradaResumen } from '../../types/entradas'
import { esArchivoRepetido, type ArchivoPendiente } from './archivoRepetido'
import { DialogoArchivoRepetido } from './DialogoArchivoRepetido'
import { DialogoCancelacion } from './DialogoCancelacion'
import { InsigniaEstadoEntrada } from './InsigniasEntrada'
import { ZonaCarga } from './ZonaCarga'
import {
  consultaEntradas,
  escribirFiltrosEntradas,
  leerFiltrosEntradas,
  ORDEN_ENTRADAS_POR_DEFECTO,
  type FiltrosUrlEntradas,
  type VistaEntradas,
} from './filtrosEntradas'
import estilos from './PaginaEntradas.module.css'

const VISTAS: readonly OpcionPestana<VistaEntradas>[] = [
  { valor: 'pendientes', etiqueta: 'Por revisar', icono: <FileSearch />, tono: 'advertencia' },
  { valor: 'sin_procesar', etiqueta: 'Sin procesar', icono: <FilePlus2 />, tono: 'neutro' },
  { valor: 'historial', etiqueta: 'Historial', icono: <History />, tono: 'neutro' },
  { valor: 'canceladas', etiqueta: 'Canceladas', icono: <CircleSlash />, tono: 'neutro' },
]

const NOMBRES = { singular: 'entrada', plural: 'entradas' }
const MODULO = moduloDe('/entradas')

/**
 * Entradas de inventario (RF-19 a RF-26): cargar la factura, ver en qué estado está cada
 * documento y abrir el que toca revisar.
 *
 * Confirmar una entrada y registrar la mercancía corresponden a la issue 06: aquí nada
 * modifica existencias ni costos.
 */
export function PaginaEntradas() {
  useTituloDocumento(MODULO.titulo)
  const { avisar } = useAvisos()
  const navegar = useNavigate()
  const ubicacion = useLocation()
  const [parametros, setParametros] = useSearchParams()
  const filtros = leerFiltrosEntradas(parametros)
  const clave = parametros.toString()

  const [cargando, setCargando] = useState(false)
  const [errorCarga, setErrorCarga] = useState<string | null>(null)

  const consulta = useConsulta(
    (senal) => listarEntradas(consultaEntradas(leerFiltrosEntradas(parametros)), senal),
    [clave],
  )

  const aplicar = (cambios: Partial<FiltrosUrlEntradas>) =>
    setParametros(escribirFiltrosEntradas({ ...filtros, pagina: 1, ...cambios }))
  const limpiar = () => aplicar({ busqueda: '', vista: 'pendientes' })

  // Entrada manual (RF-31): se abre vacía y se completa en la pantalla de revisión.
  const abrirManual = () => navegar('/entradas/nueva')

  const [repetido, setRepetido] = useState<ArchivoPendiente | null>(null)
  const abrirCargada = (entrada: EntradaDetalle, archivo: File) => {
    avisar({ tono: 'exito', mensaje: 'Factura cargada', detalle: archivo.name })
    navegar(`/entradas/${entrada.id}`)
  }

  const subir = async (archivo: File) => {
    setCargando(true)
    setErrorCarga(null)
    try {
      abrirCargada(await cargarFactura(archivo), archivo)
    } catch (motivo) {
      if (esArchivoRepetido(motivo)) {
        setRepetido({ archivo, mensaje: motivo.message })
      } else {
        setErrorCarga(motivo instanceof ErrorApi ? motivo.message : 'No se pudo cargar la factura.')
      }
    } finally {
      setCargando(false)
    }
  }

  const subirDeTodosModos = async (archivo: File) => {
    const entrada = await cargarFactura(archivo, true)
    setRepetido(null)
    abrirCargada(entrada, archivo)
  }

  // Descartar desde el listado una carga hecha por error (RF-34).
  const [porCancelar, setPorCancelar] = useState<number | null>(null)
  const cancelar = async (motivo: string) => {
    if (porCancelar === null) return
    await cancelarEntrada(porCancelar, motivo || undefined)
    avisar({ tono: 'info', mensaje: 'Entrada cancelada', detalle: 'El inventario no se tocó.' })
    consulta.recargar()
  }

  const columnas: ColumnaTabla<EntradaResumen>[] = [
    {
      clave: 'documento',
      encabezado: 'Documento',
      celda: (entrada) => (
        <div className={estilos.documento}>
          <span className={estilos.numero}>
            {entrada.numero_factura ?? <span className={estilos.sinDato}>Sin número</span>}
          </span>
          <span className={estilos.archivo}>
            <FileText aria-hidden="true" size={14} />
            {entrada.nombre_archivo ?? 'Sin documento'}
          </span>
        </div>
      ),
    },
    {
      clave: 'proveedor',
      encabezado: 'Proveedor',
      celda: (entrada) =>
        entrada.proveedor ? (
          entrada.proveedor.nombre_comercial
        ) : (
          <span className={estilos.sinDato}>Sin asignar</span>
        ),
    },
    {
      clave: 'fecha',
      encabezado: 'Cargada',
      orden: 'fecha',
      prioridad: 'secundaria',
      celda: (entrada) => (
        <div className={estilos.documento}>
          <span>{formatearFechaHora(entrada.fecha)}</span>
          {entrada.fecha_factura && (
            <span className={estilos.archivo}>Factura del {formatearFechaSola(entrada.fecha_factura)}</span>
          )}
        </div>
      ),
    },
    {
      clave: 'lineas',
      encabezado: 'Líneas',
      alineacion: 'fin',
      prioridad: 'secundaria',
      celda: (entrada) =>
        entrada.total_lineas > 0 ? entrada.total_lineas : <span className={estilos.sinDato}>—</span>,
    },
    {
      clave: 'total',
      encabezado: 'Total',
      alineacion: 'fin',
      celda: (entrada) =>
        entrada.total ? (
          formatearImporte(entrada.total)
        ) : (
          <span className={estilos.sinDato}>No legible</span>
        ),
    },
    {
      clave: 'estado',
      encabezado: 'Estado',
      celda: (entrada) => (
        <div className={estilos.estado}>
          <InsigniaEstadoEntrada estado={entrada.estado} />
          {entrada.extraccion_error && (
            <span className={estilos.fallo}>{entrada.extraccion_error}</span>
          )}
        </div>
      ),
    },
    {
      clave: 'acciones',
      encabezado: 'Acciones',
      alineacion: 'fin',
      celda: (entrada) => (
        <div className={estilos.acciones}>
          <EnlaceBoton
            variante="sutil"
            to={`/entradas/${entrada.id}`}
            // La revisión recibe la URL del listado para que "Volver" conserve la vista y la página.
            state={{ desdeListado: ubicacion.search }}
            aria-label={`Abrir la entrada n.º ${entrada.id}`}
          >
            Abrir
          </EnlaceBoton>
          {(entrada.estado === 'BORRADOR' || entrada.estado === 'PENDIENTE_REVISION') && (
            <Boton
              variante="sutil"
              icono={<CircleSlash aria-hidden="true" size={16} />}
              onClick={() => setPorCancelar(entrada.id)}
              aria-label={`Cancelar la entrada n.º ${entrada.id}`}
            >
              Cancelar
            </Boton>
          )}
        </div>
      ),
    },
  ]

  const datos = consulta.datos
  const hayFiltros = filtros.busqueda !== '' || filtros.vista !== 'pendientes'
  const aplicados: FiltroAplicado[] = filtros.busqueda
    ? [
        {
          clave: 'busqueda',
          nombre: 'Búsqueda',
          valor: filtros.busqueda,
          alQuitar: () => aplicar({ busqueda: '' }),
        },
      ]
    : []

  const vacio =
    datos && datos.total > 0
      ? {
          titulo: 'Esta página no tiene entradas',
          descripcion: `La lista tiene ${datos.total_paginas === 1 ? '1 página' : `${datos.total_paginas} páginas`}.`,
          accion: <Boton onClick={() => aplicar({})}>Ir a la primera página</Boton>,
        }
      : filtros.busqueda !== ''
        ? {
            titulo: 'Ninguna entrada coincide con la búsqueda',
            descripcion: 'Prueba con otro número de factura o con el nombre del archivo.',
            accion: <Boton onClick={limpiar}>Limpiar filtros</Boton>,
          }
        : filtros.vista === 'canceladas'
          ? {
              titulo: 'No hay entradas canceladas',
              descripcion: 'Las entradas que canceles aparecerán aquí.',
            }
        : filtros.vista === 'sin_procesar'
          ? {
              titulo: 'No hay facturas sin procesar',
              descripcion: 'Las facturas que cargues y aún no hayas leído aparecerán aquí.',
            }
          : filtros.vista === 'historial'
            ? {
                titulo: 'El historial está vacío',
                descripcion: 'Aquí quedan las entradas que confirmes.',
              }
            : {
                titulo: 'No hay nada por revisar',
                descripcion:
                  'Carga la factura de un proveedor para leerla y preparar la entrada de mercancía.',
              }

  return (
    <>
      <EncabezadoPagina
        titulo={MODULO.titulo}
        descripcion={MODULO.descripcion}
        icono={<MODULO.icono strokeWidth={1.75} />}
        acciones={
          <Boton
            variante="secundario"
            icono={<PencilLine aria-hidden="true" size={16} />}
            onClick={abrirManual}
          >
            Entrada manual
          </Boton>
        }
      />

      <div className={estilos.carga}>
        <ZonaCarga alElegir={subir} cargando={cargando} error={errorCarga} textoBoton="Cargar factura" />
      </div>

      <form
        className={estilos.herramientas}
        role="search"
        aria-label="Buscar entradas"
        onSubmit={(evento) => evento.preventDefault()}
      >
        <CampoBusqueda
          etiqueta="Buscar"
          placeholder="Número de factura o nombre del archivo"
          valor={filtros.busqueda}
          alBuscar={(busqueda) => aplicar({ busqueda })}
        />
      </form>

      <Tabla
        titulo="Entradas de inventario"
        tituloVisible={false}
        columnas={columnas}
        filas={datos?.elementos ?? []}
        claveFila={(entrada) => entrada.id}
        cargando={consulta.cargando && !datos}
        error={consulta.error}
        alReintentar={consulta.recargar}
        orden={filtros.orden ?? ORDEN_ENTRADAS_POR_DEFECTO}
        alOrdenar={(campo) =>
          aplicar({ orden: siguienteOrden(filtros.orden ?? ORDEN_ENTRADAS_POR_DEFECTO, campo) })
        }
        filaAtenuada={(entrada) => entrada.estado === 'CANCELADA'}
        pestanas={
          <PestanasFiltro
            etiqueta="Estado de las entradas"
            opciones={VISTAS}
            valor={filtros.vista}
            alCambiar={(vista) => aplicar({ vista })}
          />
        }
        barra={
          <FiltrosAplicados
            total={datos ? datos.total : null}
            nombres={NOMBRES}
            filtros={aplicados}
            hayFiltros={hayFiltros}
            alLimpiar={limpiar}
          />
        }
        pie={
          datos && (
            <Paginacion
              pagina={datos.pagina}
              totalPaginas={datos.total_paginas}
              total={datos.total}
              porPagina={filtros.porPagina}
              nombres={NOMBRES}
              alCambiar={(pagina) => aplicar({ pagina })}
              alCambiarPorPagina={(porPagina) => aplicar({ porPagina })}
            />
          )
        }
        vacio={vacio}
      />

      <DialogoArchivoRepetido
        pendiente={repetido}
        alProceder={subirDeTodosModos}
        alCerrar={() => setRepetido(null)}
      />
      <DialogoCancelacion
        abierto={porCancelar !== null}
        alCerrar={() => setPorCancelar(null)}
        alCancelarEntrada={cancelar}
      />
    </>
  )
}
