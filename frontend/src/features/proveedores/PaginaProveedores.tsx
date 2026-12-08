import { useState } from 'react'
import { useSearchParams } from 'react-router'
import { CircleCheck, CircleSlash, Package, Pencil, Plus, RotateCcw, UserX } from 'lucide-react'
import { actualizarProveedor, listarProveedores } from '../../api/inventario'
import { Boton } from '../../components/ui/Boton'
import { BotonIcono } from '../../components/ui/BotonIcono'
import { CampoBusqueda } from '../../components/ui/CampoBusqueda'
import { DialogoConfirmacion } from '../../components/ui/DialogoConfirmacion'
import { EncabezadoPagina } from '../../components/ui/EncabezadoPagina'
import { EnlaceBoton } from '../../components/ui/EnlaceBoton'
import { FiltrosAplicados, type FiltroAplicado } from '../../components/ui/FiltrosAplicados'
import { Paginacion } from '../../components/ui/Paginacion'
import { PestanasFiltro, type OpcionPestana } from '../../components/ui/PestanasFiltro'
import { Tabla, type ColumnaTabla } from '../../components/ui/Tabla'
import { useAvisos } from '../../components/ui/contextoAvisos'
import { useConsulta } from '../../hooks/useConsulta'
import { useTituloDocumento } from '../../hooks/useTituloDocumento'
import { siguienteOrden } from '../../lib/ordenListado'
import { moduloDe } from '../../routes/modulos'
import type { Proveedor } from '../../types/inventario'
import { InsigniaActivo } from '../productos/InsigniaEstado'
import { FormularioProveedor } from './FormularioProveedor'
import {
  consultaProveedores,
  escribirFiltrosProveedores,
  leerFiltrosProveedores,
  ORDEN_PROVEEDORES_POR_DEFECTO,
  type FiltrosUrlProveedores,
  type VistaProveedores,
} from './filtrosProveedores'
import estilos from './PaginaProveedores.module.css'

const VISTAS: readonly OpcionPestana<VistaProveedores>[] = [
  { valor: 'activos', etiqueta: 'Activos', icono: <CircleCheck />, tono: 'exito' },
  { valor: 'inactivos', etiqueta: 'Inactivos', icono: <CircleSlash />, tono: 'neutro' },
  { valor: 'todos', etiqueta: 'Todos' },
]

const NOMBRES = { singular: 'proveedor', plural: 'proveedores' }

const MODULO = moduloDe('/proveedores')

/**
 * Proveedores (RF-17, RF-18): búsqueda por nombre o RUC que se aplica sola, vistas por estado,
 * orden por nombre o RUC, alta, edición y desactivación. Sus productos se consultan en
 * Productos con el filtro de proveedor (PRD §5.4): aquí no se listan.
 */
export function PaginaProveedores() {
  useTituloDocumento(MODULO.titulo)
  const { avisar } = useAvisos()
  const [parametros, setParametros] = useSearchParams()
  const filtros = leerFiltrosProveedores(parametros)
  const clave = parametros.toString()

  const [formulario, setFormulario] = useState<{ abierto: boolean; proveedor: Proveedor | null }>({
    abierto: false,
    proveedor: null,
  })
  const [porCambiarEstado, setPorCambiarEstado] = useState<Proveedor | null>(null)

  const consulta = useConsulta(
    (senal) => listarProveedores(consultaProveedores(leerFiltrosProveedores(parametros)), senal),
    [clave],
  )

  // Cambiar la búsqueda, la vista, el orden o las filas por página vuelve a la primera página.
  const aplicar = (cambios: Partial<FiltrosUrlProveedores>) =>
    setParametros(escribirFiltrosProveedores({ ...filtros, pagina: 1, ...cambios }))
  const limpiar = () => aplicar({ busqueda: '', vista: 'activos' })
  const abrirAlta = () => setFormulario({ abierto: true, proveedor: null })

  const alGuardar = (guardado: Proveedor) => {
    const eraAlta = formulario.proveedor === null
    setFormulario({ abierto: false, proveedor: null })
    avisar({ tono: 'exito', mensaje: eraAlta ? 'Proveedor registrado' : 'Cambios guardados', detalle: guardado.nombre_comercial })
    consulta.recargar()
  }

  const cambiarEstado = async () => {
    if (!porCambiarEstado) return
    const activar = !porCambiarEstado.activo
    await actualizarProveedor(porCambiarEstado.id, { activo: activar })
    avisar({
      tono: 'exito',
      mensaje: activar ? 'Proveedor reactivado' : 'Proveedor desactivado',
      detalle: porCambiarEstado.nombre_comercial,
    })
    setPorCambiarEstado(null)
    consulta.recargar()
  }

  const columnas: ColumnaTabla<Proveedor>[] = [
    {
      clave: 'nombre',
      encabezado: 'Proveedor',
      orden: 'nombre',
      celda: (p) => (
        <div className={estilos.nombre}>
          <span className={estilos.principal}>{p.nombre_comercial}</span>
          {p.direccion && <span className={estilos.secundario}>{p.direccion}</span>}
        </div>
      ),
    },
    {
      clave: 'ruc',
      encabezado: 'RUC',
      orden: 'ruc',
      celda: (p) => (p.ruc ? <span className={estilos.ruc}>{p.ruc}</span> : <span className={estilos.sinDato}>Sin RUC</span>),
    },
    {
      clave: 'contacto',
      encabezado: 'Contacto',
      prioridad: 'secundaria',
      celda: (p) =>
        p.telefono || p.correo ? (
          <div className={estilos.nombre}>
            {p.telefono && <a href={`tel:${p.telefono}`}>{p.telefono}</a>}
            {p.correo && <a href={`mailto:${p.correo}`}>{p.correo}</a>}
          </div>
        ) : (
          <span className={estilos.sinDato}>Sin datos de contacto</span>
        ),
    },
    { clave: 'estado', encabezado: 'Estado', celda: (p) => <InsigniaActivo activo={p.activo} /> },
    {
      clave: 'acciones',
      encabezado: 'Acciones',
      alineacion: 'fin',
      celda: (p) => (
        <div className={estilos.acciones}>
          <EnlaceBoton
            variante="sutil"
            to={`/productos?proveedor=${p.id}&estado=todos`}
            icono={<Package aria-hidden="true" size={16} />}
            aria-label={`Ver productos de ${p.nombre_comercial}`}
          >
            Productos
          </EnlaceBoton>
          <BotonIcono
            etiqueta={`Editar ${p.nombre_comercial}`}
            icono={<Pencil aria-hidden="true" size={16} />}
            ladoTooltip="izquierda"
            onClick={() => setFormulario({ abierto: true, proveedor: p })}
          />
          <BotonIcono
            etiqueta={p.activo ? `Desactivar ${p.nombre_comercial}` : `Reactivar ${p.nombre_comercial}`}
            icono={p.activo ? <UserX aria-hidden="true" size={16} /> : <RotateCcw aria-hidden="true" size={16} />}
            ladoTooltip="izquierda"
            onClick={() => setPorCambiarEstado(p)}
          />
        </div>
      ),
    },
  ]

  const hayFiltros = filtros.busqueda !== '' || filtros.vista !== 'activos'
  const datos = consulta.datos
  const aplicados: FiltroAplicado[] = filtros.busqueda
    ? [{ clave: 'busqueda', nombre: 'Búsqueda', valor: filtros.busqueda, alQuitar: () => aplicar({ busqueda: '' }) }]
    : []

  const vacio =
    datos && datos.total > 0
      ? {
          // Página fuera de rango (p. ej. un enlace viejo con ?pagina=99).
          titulo: 'Esta página no tiene proveedores',
          descripcion: `La lista tiene ${datos.total_paginas === 1 ? '1 página' : `${datos.total_paginas} páginas`}.`,
          accion: <Boton onClick={() => aplicar({})}>Ir a la primera página</Boton>,
        }
      : filtros.busqueda !== ''
        ? {
            titulo: 'Ningún proveedor coincide con la búsqueda',
            descripcion:
              filtros.vista === 'todos'
                ? 'Prueba con otro nombre o RUC.'
                : 'Prueba con otro nombre o RUC, o búscalo en la pestaña Todos.',
            accion: <Boton onClick={limpiar}>Limpiar filtros</Boton>,
          }
        : filtros.vista === 'inactivos'
          ? { titulo: 'No hay proveedores desactivados', descripcion: 'Los proveedores que desactives aparecerán aquí.' }
          : {
              // La vista inicial solo muestra activos: puede haber proveedores desactivados.
              titulo: filtros.vista === 'todos' ? 'Aún no hay proveedores' : 'No hay proveedores activos',
              descripcion:
                'Registra a quienes te venden mercancía para asociarlos a productos y facturas. Los desactivados están en la pestaña Inactivos.',
              accion: (
                <Boton variante="primario" onClick={abrirAlta}>
                  Registrar proveedor
                </Boton>
              ),
            }

  return (
    <>
      <EncabezadoPagina
        titulo={MODULO.titulo}
        descripcion={MODULO.descripcion}
        icono={<MODULO.icono strokeWidth={1.75} />}
        acciones={
          <Boton variante="primario" icono={<Plus aria-hidden="true" size={16} />} onClick={abrirAlta}>
            Registrar proveedor
          </Boton>
        }
      />

      <form
        className={estilos.herramientas}
        role="search"
        aria-label="Buscar proveedores"
        onSubmit={(evento) => evento.preventDefault()}
      >
        <CampoBusqueda
          etiqueta="Buscar"
          placeholder="Nombre comercial o RUC"
          valor={filtros.busqueda}
          alBuscar={(busqueda) => aplicar({ busqueda })}
        />
      </form>

      <Tabla
        titulo="Proveedores"
        tituloVisible={false}
        columnas={columnas}
        filas={datos?.elementos ?? []}
        claveFila={(p) => p.id}
        cargando={consulta.cargando && !datos}
        error={consulta.error}
        alReintentar={consulta.recargar}
        orden={filtros.orden ?? ORDEN_PROVEEDORES_POR_DEFECTO}
        alOrdenar={(campo) => aplicar({ orden: siguienteOrden(filtros.orden ?? ORDEN_PROVEEDORES_POR_DEFECTO, campo) })}
        filaAtenuada={(p) => !p.activo}
        pestanas={
          <PestanasFiltro
            etiqueta="Estado de los proveedores"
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

      <FormularioProveedor
        abierto={formulario.abierto}
        proveedor={formulario.proveedor}
        alCerrar={() => setFormulario({ abierto: false, proveedor: null })}
        alGuardar={alGuardar}
      />

      <DialogoConfirmacion
        abierto={porCambiarEstado !== null}
        titulo={porCambiarEstado?.activo ? 'Desactivar proveedor' : 'Reactivar proveedor'}
        descripcion={
          porCambiarEstado?.activo ? (
            <>
              <strong>{porCambiarEstado.nombre_comercial}</strong> dejará de ofrecerse para nuevos productos y entradas.
              Sus códigos, facturas y movimientos se conservan.
            </>
          ) : (
            <>
              <strong>{porCambiarEstado?.nombre_comercial}</strong> volverá a estar disponible para nuevos productos y
              entradas.
            </>
          )
        }
        textoConfirmar={porCambiarEstado?.activo ? 'Desactivar proveedor' : 'Reactivar proveedor'}
        tono={porCambiarEstado?.activo ? 'peligro' : 'normal'}
        alConfirmar={cambiarEstado}
        alCancelar={() => setPorCambiarEstado(null)}
      />
    </>
  )
}
