import { useState } from 'react'
import { useSearchParams } from 'react-router'
import { Package, Pencil, Plus, RotateCcw, UserX } from 'lucide-react'
import { actualizarProveedor, listarProveedores } from '../../api/inventario'
import { BarraFiltros } from '../../components/ui/BarraFiltros'
import { Boton } from '../../components/ui/Boton'
import { BotonIcono } from '../../components/ui/BotonIcono'
import { Campo, EntradaTexto, Selector } from '../../components/ui/Campo'
import { DialogoConfirmacion } from '../../components/ui/DialogoConfirmacion'
import { EncabezadoPagina } from '../../components/ui/EncabezadoPagina'
import { EnlaceBoton } from '../../components/ui/EnlaceBoton'
import { Paginacion } from '../../components/ui/Paginacion'
import { Tabla, type ColumnaTabla } from '../../components/ui/Tabla'
import { useAvisos } from '../../components/ui/contextoAvisos'
import { useConsulta } from '../../hooks/useConsulta'
import { useTituloDocumento } from '../../hooks/useTituloDocumento'
import { moduloDe } from '../../routes/modulos'
import type { Proveedor } from '../../types/inventario'
import { InsigniaActivo } from '../productos/InsigniaEstado'
import { FormularioProveedor } from './FormularioProveedor'
import estilos from './PaginaProveedores.module.css'

type FiltroEstado = 'activos' | 'inactivos' | 'todos'

const OPCIONES_ESTADO = [
  { valor: 'activos', etiqueta: 'Activos' },
  { valor: 'inactivos', etiqueta: 'Inactivos' },
  { valor: 'todos', etiqueta: 'Activos e inactivos' },
]

function leerEstado(valor: string | null): FiltroEstado {
  return valor === 'inactivos' || valor === 'todos' ? valor : 'activos'
}

function activoDe(estado: FiltroEstado): boolean | undefined {
  return estado === 'todos' ? undefined : estado === 'activos'
}

const MODULO = moduloDe('/proveedores')

/**
 * Proveedores (RF-17, RF-18): búsqueda por nombre o RUC, filtro por estado, alta, edición y
 * desactivación. Sus productos se consultan en Productos con el filtro de proveedor (PRD §5.4):
 * aquí no se listan.
 */
export function PaginaProveedores() {
  useTituloDocumento(MODULO.titulo)
  const { avisar } = useAvisos()
  const [parametros, setParametros] = useSearchParams()
  const busqueda = parametros.get('busqueda') ?? ''
  const estado = leerEstado(parametros.get('estado'))
  const pagina = Math.max(1, Number.parseInt(parametros.get('pagina') ?? '1', 10) || 1)

  // Borrador de los filtros: se aplican con "Aplicar filtros" (o Enter).
  const [borradorBusqueda, setBorradorBusqueda] = useState(busqueda)
  const [borradorEstado, setBorradorEstado] = useState<FiltroEstado>(estado)
  // Si la URL cambia por fuera de la barra (Atrás, un enlace), el borrador la sigue.
  const clave = parametros.toString()
  const [claveBorrador, setClaveBorrador] = useState(clave)
  if (claveBorrador !== clave) {
    setClaveBorrador(clave)
    setBorradorBusqueda(busqueda)
    setBorradorEstado(estado)
  }

  const [formulario, setFormulario] = useState<{ abierto: boolean; proveedor: Proveedor | null }>({
    abierto: false,
    proveedor: null,
  })
  const [porCambiarEstado, setPorCambiarEstado] = useState<Proveedor | null>(null)

  const consulta = useConsulta(
    (senal) => listarProveedores({ busqueda, activo: activoDe(estado), pagina }, senal),
    [busqueda, estado, pagina],
  )

  const aplicar = (cambios: { busqueda: string; estado: FiltroEstado; pagina?: number }) => {
    const siguientes = new URLSearchParams()
    if (cambios.busqueda.trim()) siguientes.set('busqueda', cambios.busqueda.trim())
    if (cambios.estado !== 'activos') siguientes.set('estado', cambios.estado)
    if (cambios.pagina && cambios.pagina > 1) siguientes.set('pagina', String(cambios.pagina))
    setParametros(siguientes)
  }

  const limpiar = () => {
    setBorradorBusqueda('')
    setBorradorEstado('activos')
    aplicar({ busqueda: '', estado: 'activos' })
  }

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
      celda: (p) => (
        <div className={estilos.nombre}>
          <span className={estilos.principal}>{p.nombre_comercial}</span>
          {p.direccion && <span className={estilos.secundario}>{p.direccion}</span>}
        </div>
      ),
    },
    { clave: 'ruc', encabezado: 'RUC', celda: (p) => p.ruc ?? <span className={estilos.sinDato}>Sin RUC</span> },
    {
      clave: 'contacto',
      encabezado: 'Contacto',
      celda: (p) =>
        p.telefono || p.correo ? (
          <div className={estilos.nombre}>
            {p.telefono && <span>{p.telefono}</span>}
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
            ladoTooltip="abajoFin"
            onClick={() => setFormulario({ abierto: true, proveedor: p })}
          />
          <BotonIcono
            etiqueta={p.activo ? `Desactivar ${p.nombre_comercial}` : `Reactivar ${p.nombre_comercial}`}
            icono={p.activo ? <UserX aria-hidden="true" size={16} /> : <RotateCcw aria-hidden="true" size={16} />}
            ladoTooltip="abajoFin"
            onClick={() => setPorCambiarEstado(p)}
          />
        </div>
      ),
    },
  ]

  const hayFiltros = busqueda !== '' || estado !== 'activos'
  const datos = consulta.datos

  return (
    <>
      <EncabezadoPagina
        titulo={MODULO.titulo}
        descripcion={MODULO.descripcion}
        icono={<MODULO.icono strokeWidth={1.75} />}
        acciones={
          <Boton
            variante="primario"
            icono={<Plus aria-hidden="true" size={16} />}
            onClick={() => setFormulario({ abierto: true, proveedor: null })}
          >
            Registrar proveedor
          </Boton>
        }
      />

      <BarraFiltros
        etiqueta="Filtrar proveedores"
        alAplicar={() => aplicar({ busqueda: borradorBusqueda, estado: borradorEstado })}
        alLimpiar={limpiar}
      >
        <Campo etiqueta="Buscar">
          <EntradaTexto
            type="search"
            placeholder="Nombre comercial o RUC"
            value={borradorBusqueda}
            onChange={(e) => setBorradorBusqueda(e.target.value)}
            maxLength={200}
          />
        </Campo>
        <Campo etiqueta="Estado">
          <Selector
            value={borradorEstado}
            onChange={(e) => setBorradorEstado(leerEstado(e.target.value))}
            opciones={OPCIONES_ESTADO}
          />
        </Campo>
      </BarraFiltros>

      <Tabla
        titulo={datos ? `Proveedores (${datos.total})` : 'Proveedores'}
        columnas={columnas}
        filas={datos?.elementos ?? []}
        claveFila={(p) => p.id}
        cargando={consulta.cargando && !datos}
        error={consulta.error}
        alReintentar={consulta.recargar}
        vacio={
          datos && datos.total > 0
            ? {
                // Página fuera de rango (p. ej. un enlace viejo con ?pagina=99).
                titulo: 'Esta página no tiene proveedores',
                descripcion: `La lista tiene ${datos.total_paginas === 1 ? '1 página' : `${datos.total_paginas} páginas`}.`,
                accion: <Boton onClick={() => aplicar({ busqueda, estado })}>Ir a la primera página</Boton>,
              }
            : hayFiltros
            ? {
                titulo: 'Ningún proveedor coincide con los filtros',
                descripcion: 'Prueba con otro nombre o RUC, o incluye los proveedores inactivos.',
                accion: <Boton onClick={limpiar}>Limpiar filtros</Boton>,
              }
            : {
                // La vista inicial solo muestra activos: puede haber proveedores desactivados.
                titulo: 'No hay proveedores activos',
                descripcion:
                  'Registra a quienes te venden mercancía para asociarlos a productos y facturas. Los desactivados se consultan con el filtro Estado.',
                accion: (
                  <Boton variante="primario" onClick={() => setFormulario({ abierto: true, proveedor: null })}>
                    Registrar proveedor
                  </Boton>
                ),
              }
        }
      />
      {datos && (
        <Paginacion
          pagina={datos.pagina}
          totalPaginas={datos.total_paginas}
          alCambiar={(nueva) => aplicar({ busqueda, estado, pagina: nueva })}
        />
      )}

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
