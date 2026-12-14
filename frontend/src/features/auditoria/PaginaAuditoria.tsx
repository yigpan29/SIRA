import { useState } from 'react'
import { useSearchParams } from 'react-router'
import { Eye } from 'lucide-react'
import { consultarEvento, listarEventos } from '../../api/auditoria'
import { BarraFiltros } from '../../components/ui/BarraFiltros'
import { Boton } from '../../components/ui/Boton'
import { BotonIcono } from '../../components/ui/BotonIcono'
import { Campo, EntradaTexto, Selector } from '../../components/ui/Campo'
import { CampoBusqueda } from '../../components/ui/CampoBusqueda'
import { EncabezadoPagina } from '../../components/ui/EncabezadoPagina'
import { FiltrosAplicados, type FiltroAplicado } from '../../components/ui/FiltrosAplicados'
import { Insignia } from '../../components/ui/Insignia'
import { Paginacion } from '../../components/ui/Paginacion'
import { Tabla, type ColumnaTabla } from '../../components/ui/Tabla'
import { useConsulta } from '../../hooks/useConsulta'
import { useTituloDocumento } from '../../hooks/useTituloDocumento'
import { formatearFechaHora, formatearFechaSola } from '../../lib/fechas'
import { siguienteOrden } from '../../lib/ordenListado'
import { moduloDe } from '../../routes/modulos'
import type { AccionAuditada, EntidadAuditada, EventoAuditoria } from '../../types/auditoria'
import { DetalleEvento } from './DetalleEvento'
import {
  consultaAuditoria,
  escribirFiltrosAuditoria,
  hayFiltrosAuditoria,
  leerFiltrosAuditoria,
  ORDEN_AUDITORIA_POR_DEFECTO,
  type FiltrosUrlAuditoria,
} from './filtrosAuditoria'
import {
  ACCIONES_AUDITADAS,
  ACCIONES_POR_ENTIDAD,
  ENTIDADES_AUDITADAS,
  presentarAccion,
  presentarEntidad,
} from './presentacionAuditoria'
import estilos from './PaginaAuditoria.module.css'

const MODULO = moduloDe('/auditoria')
const NOMBRES = { singular: 'evento', plural: 'eventos' }

/**
 * Registro de auditoría (RF-49 a RF-51).
 *
 * Es un libro: solo se lee. Cada fila dice cuándo ocurrió una operación, quién la hizo,
 * sobre qué entidad y cuántos campos cambió; el detalle muestra los valores anteriores y
 * posteriores. No hay forma de editar ni de borrar un evento, aquí ni en la API.
 *
 * Los filtros viven en la URL, así que el rastro de un producto o las salidas de un día
 * se pueden guardar, compartir y recorrer con el botón Atrás.
 */
export function PaginaAuditoria() {
  const [parametros, setParametros] = useSearchParams()
  const clave = parametros.toString()
  const filtros = leerFiltrosAuditoria(parametros)
  useTituloDocumento(MODULO.titulo)

  const consulta = useConsulta(
    (senal) => listarEventos(consultaAuditoria(leerFiltrosAuditoria(parametros)), senal),
    [clave],
  )
  const datos = consulta.datos

  // Detalle: se pide al abrirlo, no por adelantado para cada fila de la página.
  const [eventoAbierto, setEventoAbierto] = useState<number | null>(null)
  const detalle = useConsulta(
    (senal) => (eventoAbierto === null ? Promise.resolve(null) : consultarEvento(eventoAbierto, senal)),
    [eventoAbierto],
  )

  const aplicar = (cambios: Partial<FiltrosUrlAuditoria>) =>
    setParametros(escribirFiltrosAuditoria({ ...filtros, pagina: 1, ...cambios }))

  // Las fechas se aplican al pulsar, no en cada tecla: un rango a medio escribir
  // devolvería una lista que nadie pidió.
  const [desde, setDesde] = useState(filtros.desde)
  const [hasta, setHasta] = useState(filtros.hasta)

  const limpiar = () => {
    setDesde('')
    setHasta('')
    setParametros(
      escribirFiltrosAuditoria({
        ...filtros,
        pagina: 1,
        busqueda: '',
        entidad: null,
        entidadId: null,
        accion: null,
        desde: '',
        hasta: '',
      }),
    )
  }

  // Al elegir una entidad, la acción que no le pertenece deja de tener sentido.
  const accionesOfrecidas: readonly AccionAuditada[] = filtros.entidad
    ? ACCIONES_POR_ENTIDAD[filtros.entidad]
    : ACCIONES_AUDITADAS

  const aplicados: FiltroAplicado[] = [
    filtros.busqueda && {
      clave: 'busqueda',
      nombre: 'Búsqueda',
      valor: filtros.busqueda,
      alQuitar: () => aplicar({ busqueda: '' }),
    },
    filtros.entidad && {
      clave: 'entidad',
      nombre: 'Entidad',
      valor: presentarEntidad(filtros.entidad),
      alQuitar: () => aplicar({ entidad: null, entidadId: null, accion: null }),
    },
    filtros.entidadId && {
      clave: 'entidad_id',
      nombre: 'Registro',
      valor: `n.º ${filtros.entidadId}`,
      alQuitar: () => aplicar({ entidadId: null }),
    },
    filtros.accion && {
      clave: 'accion',
      nombre: 'Acción',
      valor: presentarAccion(filtros.accion).etiqueta,
      alQuitar: () => aplicar({ accion: null }),
    },
    filtros.desde && {
      clave: 'desde',
      nombre: 'Desde',
      valor: formatearFechaSola(filtros.desde),
      alQuitar: () => {
        setDesde('')
        aplicar({ desde: '' })
      },
    },
    filtros.hasta && {
      clave: 'hasta',
      nombre: 'Hasta',
      valor: formatearFechaSola(filtros.hasta),
      alQuitar: () => {
        setHasta('')
        aplicar({ hasta: '' })
      },
    },
  ].filter((filtro): filtro is FiltroAplicado => Boolean(filtro))

  const columnas: ColumnaTabla<EventoAuditoria>[] = [
    {
      clave: 'fecha',
      encabezado: 'Fecha y hora',
      orden: 'fecha',
      celda: (evento) => <span className={estilos.fecha}>{formatearFechaHora(evento.fecha)}</span>,
    },
    {
      clave: 'accion',
      encabezado: 'Operación',
      celda: (evento) => {
        const { etiqueta, tono } = presentarAccion(evento.accion)
        return <Insignia tono={tono}>{etiqueta}</Insignia>
      },
    },
    {
      clave: 'entidad',
      encabezado: 'Registro afectado',
      celda: (evento) => (
        <span className={estilos.entidad}>
          <span className={estilos.nombreEntidad}>
            {evento.etiqueta_entidad ?? `${presentarEntidad(evento.entidad)} n.º ${evento.entidad_id}`}
          </span>
          <span className={estilos.tipoEntidad}>
            {presentarEntidad(evento.entidad)} · n.º {evento.entidad_id}
          </span>
        </span>
      ),
    },
    {
      clave: 'actor',
      encabezado: 'Responsable',
      prioridad: 'secundaria',
      celda: (evento) => evento.actor,
    },
    {
      clave: 'cambios',
      encabezado: 'Campos modificados',
      alineacion: 'fin',
      prioridad: 'secundaria',
      celda: (evento) =>
        evento.campos_cambiados > 0 ? (
          evento.campos_cambiados
        ) : (
          <span className={estilos.sinDato}>—</span>
        ),
    },
    {
      clave: 'detalle',
      encabezado: 'Detalle',
      alineacion: 'fin',
      celda: (evento) => (
        <BotonIcono
          etiqueta={`Ver detalle del evento n.º ${evento.id}`}
          icono={<Eye aria-hidden="true" size={18} />}
          ladoTooltip="izquierda"
          onClick={() => setEventoAbierto(evento.id)}
        />
      ),
    },
  ]

  const vacio =
    datos && datos.total > 0
      ? {
          titulo: 'Esta página no tiene eventos',
          descripcion: `El registro tiene ${datos.total_paginas === 1 ? '1 página' : `${datos.total_paginas} páginas`}.`,
          accion: <Boton onClick={() => aplicar({})}>Ir a la primera página</Boton>,
        }
      : hayFiltrosAuditoria(filtros)
        ? {
            titulo: 'Ningún evento coincide con los filtros',
            descripcion: 'Prueba con otra operación, otro registro o un rango de fechas más amplio.',
            accion: <Boton onClick={limpiar}>Limpiar filtros</Boton>,
          }
        : {
            titulo: 'Todavía no hay operaciones registradas',
            descripcion:
              'El registro se escribe solo: cada alta, modificación, entrada, salida o ajuste deja aquí su constancia.',
            accion: undefined,
          }

  return (
    <>
      <EncabezadoPagina
        titulo={MODULO.titulo}
        descripcion={MODULO.descripcion}
        icono={<MODULO.icono strokeWidth={1.75} />}
      />

      <div className={estilos.busqueda}>
        <CampoBusqueda
          etiqueta="Buscar"
          placeholder="Operación, tipo de registro o número de registro"
          valor={filtros.busqueda}
          alBuscar={(busqueda) => aplicar({ busqueda })}
        />
      </div>

      <BarraFiltros
        etiqueta="Filtrar eventos"
        alAplicar={() => aplicar({ desde, hasta })}
        alLimpiar={hayFiltrosAuditoria(filtros) ? limpiar : undefined}
      >
        <Campo etiqueta="Entidad" opcional>
          <Selector
            value={filtros.entidad ?? ''}
            onChange={(evento) => {
              const entidad = (evento.target.value || null) as EntidadAuditada | null
              // Cambiar de entidad descarta una acción que ya no existe en ella.
              const accion =
                filtros.accion && entidad && ACCIONES_POR_ENTIDAD[entidad].includes(filtros.accion)
                  ? filtros.accion
                  : null
              aplicar({ entidad, accion })
            }}
            opciones={[
              { valor: '', etiqueta: 'Todas' },
              ...ENTIDADES_AUDITADAS.map((entidad) => ({
                valor: entidad,
                etiqueta: presentarEntidad(entidad),
              })),
            ]}
          />
        </Campo>
        <Campo etiqueta="Operación" opcional>
          <Selector
            value={filtros.accion ?? ''}
            onChange={(evento) => aplicar({ accion: (evento.target.value || null) as AccionAuditada | null })}
            opciones={[
              { valor: '', etiqueta: 'Todas' },
              ...accionesOfrecidas.map((accion) => ({
                valor: accion,
                etiqueta: presentarAccion(accion).etiqueta,
              })),
            ]}
          />
        </Campo>
        <Campo etiqueta="Desde" opcional>
          <EntradaTexto type="date" value={desde} onChange={(e) => setDesde(e.target.value)} />
        </Campo>
        <Campo etiqueta="Hasta" opcional>
          <EntradaTexto type="date" value={hasta} onChange={(e) => setHasta(e.target.value)} />
        </Campo>
      </BarraFiltros>

      <Tabla
        titulo="Operaciones registradas"
        tituloVisible={false}
        columnas={columnas}
        filas={datos?.elementos ?? []}
        claveFila={(evento) => evento.id}
        cargando={consulta.cargando && !datos}
        error={consulta.error}
        alReintentar={consulta.recargar}
        orden={filtros.orden ?? ORDEN_AUDITORIA_POR_DEFECTO}
        alOrdenar={(campo) =>
          aplicar({ orden: siguienteOrden(filtros.orden ?? ORDEN_AUDITORIA_POR_DEFECTO, campo) })
        }
        barra={
          <FiltrosAplicados
            total={datos ? datos.total : null}
            nombres={NOMBRES}
            filtros={aplicados}
            hayFiltros={hayFiltrosAuditoria(filtros)}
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
              alCambiar={(pagina) => setParametros(escribirFiltrosAuditoria({ ...filtros, pagina }))}
              alCambiarPorPagina={(porPagina) => aplicar({ porPagina })}
            />
          )
        }
        vacio={vacio}
      />

      <DetalleEvento
        abierto={eventoAbierto !== null}
        evento={detalle.datos}
        cargando={detalle.cargando}
        error={detalle.error}
        alCerrar={() => setEventoAbierto(null)}
      />
    </>
  )
}
