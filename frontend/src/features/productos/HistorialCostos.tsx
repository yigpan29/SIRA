import { useState } from 'react'
import { Link } from 'react-router'
import { FileText, PencilLine } from 'lucide-react'
import { listarHistorialCostos } from '../../api/inventario'
import { Boton } from '../../components/ui/Boton'
import { Campo, EntradaTexto, Selector } from '../../components/ui/Campo'
import { FiltrosAplicados, type FiltroAplicado } from '../../components/ui/FiltrosAplicados'
import { Paginacion } from '../../components/ui/Paginacion'
import { PestanasFiltro, type OpcionPestana } from '../../components/ui/PestanasFiltro'
import { Tabla, type ColumnaTabla } from '../../components/ui/Tabla'
import { useConsulta } from '../../hooks/useConsulta'
import { formatearImporte } from '../../lib/cantidades'
import { finDelDiaLocal, formatearFechaHora, formatearFechaSola, inicioDelDiaLocal } from '../../lib/fechas'
import { InsigniaPromocion, InsigniaVariacion } from '../entradas/InsigniasEntrada'
import { textoDiferencia } from '../entradas/presentacionCosto'
import type { CostoHistorico } from '../../types/inventario'
import estilos from './HistorialCostos.module.css'

/** Qué tipos de costo muestra cada pestaña. La primera es la vista de consulta habitual. */
type VistaCostos = 'todos' | 'NORMAL' | 'PROMOCIONAL'

const VISTAS: readonly OpcionPestana<VistaCostos>[] = [
  { valor: 'todos', etiqueta: 'Todos' },
  { valor: 'NORMAL', etiqueta: 'Costos normales' },
  { valor: 'PROMOCIONAL', etiqueta: 'Promociones' },
]

const NOMBRES = { singular: 'variación', plural: 'variaciones' }

const SIN_FILTROS = { vista: 'todos' as VistaCostos, proveedor: '', desde: '', hasta: '', pagina: 1 }

type Filtros = typeof SIN_FILTROS

/**
 * Variaciones de costo de un producto (RF-40 a RF-44), dentro de su ficha: el control de
 * costos no es un módulo aparte (issue 07).
 *
 * Cada fila es una compra que **cambió** el costo: cuándo, a quién, con qué documento, de
 * qué costo a qué costo y cuánto se movió. Las compras al mismo costo quedan registradas
 * en el historial de entradas, pero no aparecen aquí: no son una variación y llenarían la
 * tabla de filas que no dicen nada (decisión de la dirección del proyecto, 2026-12-12).
 *
 * Los costos están siempre en la unidad base del producto, que es la única forma de
 * comparar una caja con una unidad suelta (RN-12); el encabezado lo dice para que la cifra
 * no se confunda con el precio de la factura.
 *
 * La variación y el porcentaje los calcula el backend (RN-13): aquí no se resta nada. La
 * primera compra no «aumenta» nada, así que su costo anterior es «N/D» y la insignia dice
 * «Primer costo», sin un 0 % inventado.
 */
export function HistorialCostos({ productoId, unidadBase }: { productoId: number; unidadBase: string }) {
  const [filtros, setFiltros] = useState<Filtros>(SIN_FILTROS)
  const clave = JSON.stringify([productoId, filtros])

  const consulta = useConsulta(
    (senal) =>
      listarHistorialCostos(
        productoId,
        {
          tipo: filtros.vista === 'todos' ? '' : filtros.vista,
          proveedor_id: filtros.proveedor === '' ? '' : Number(filtros.proveedor),
          desde: filtros.desde ? inicioDelDiaLocal(filtros.desde) : undefined,
          hasta: filtros.hasta ? finDelDiaLocal(filtros.hasta) : undefined,
          pagina: filtros.pagina,
        },
        senal,
      ),
    [clave],
  )

  // Cambiar un filtro vuelve a la primera página; cambiar de página no toca los filtros.
  const aplicar = (cambios: Partial<Filtros>) => setFiltros((previos) => ({ ...previos, pagina: 1, ...cambios }))
  const limpiar = () => setFiltros(SIN_FILTROS)

  const datos = consulta.datos
  const conFiltros =
    filtros.vista !== 'todos' || filtros.proveedor !== '' || filtros.desde !== '' || filtros.hasta !== ''

  const nombreProveedor = datos?.proveedores.find((p) => String(p.id) === filtros.proveedor)?.nombre_comercial
  const aplicados: FiltroAplicado[] = []
  if (filtros.proveedor) {
    aplicados.push({
      clave: 'proveedor',
      nombre: 'Proveedor',
      valor: nombreProveedor ?? `n.º ${filtros.proveedor}`,
      alQuitar: () => aplicar({ proveedor: '' }),
    })
  }
  if (filtros.desde) {
    aplicados.push({ clave: 'desde', nombre: 'Desde', valor: formatearFechaSola(filtros.desde), alQuitar: () => aplicar({ desde: '' }) })
  }
  if (filtros.hasta) {
    aplicados.push({ clave: 'hasta', nombre: 'Hasta', valor: formatearFechaSola(filtros.hasta), alQuitar: () => aplicar({ hasta: '' }) })
  }

  const columnas: ColumnaTabla<CostoHistorico>[] = [
    {
      clave: 'fecha',
      encabezado: 'Fecha',
      celda: (c) => <span className={estilos.fecha}>{formatearFechaHora(c.fecha)}</span>,
    },
    {
      clave: 'proveedor',
      encabezado: 'Proveedor',
      celda: (c) =>
        c.proveedor ? (
          <>
            {c.proveedor.nombre_comercial}
            {!c.proveedor.activo && <span className={estilos.tenue}> (inactivo)</span>}
          </>
        ) : (
          <span className={estilos.tenue}>Sin proveedor</span>
        ),
    },
    { clave: 'origen', encabezado: 'Origen', celda: (c) => <Origen costo={c} /> },
    {
      clave: 'anterior',
      encabezado: 'Costo anterior',
      alineacion: 'fin',
      celda: (c) =>
        c.variacion.costo_anterior ? (
          <span className={estilos.cifra}>{formatearImporte(c.variacion.costo_anterior)}</span>
        ) : (
          <span className={estilos.tenue}>N/D</span>
        ),
    },
    {
      clave: 'nuevo',
      encabezado: `Costo por ${unidadBase}`,
      alineacion: 'fin',
      celda: (c) => (
        <div className={estilos.costo}>
          <span className={estilos.cifraFuerte}>{formatearImporte(c.variacion.costo_nuevo)}</span>
          {c.tipo === 'PROMOCIONAL' && <InsigniaPromocion />}
        </div>
      ),
    },
    {
      clave: 'variacion',
      encabezado: 'Variación',
      alineacion: 'fin',
      celda: (c) => {
        if (c.tipo === 'PROMOCIONAL') return <span className={estilos.tenue}>—</span>
        const diferencia = textoDiferencia(c.variacion)
        return (
          <div className={estilos.variacion}>
            {diferencia && (
              <span className={c.variacion.sentido === 'AUMENTO' ? estilos.sube : estilos.baja}>{diferencia}</span>
            )}
            <InsigniaVariacion variacion={c.variacion} />
          </div>
        )
      },
    },
  ]

  const sinVariaciones = datos !== null && datos.total === 0 && !conFiltros

  const vacio =
    datos && datos.total > 0
      ? {
          titulo: 'Esta página no tiene variaciones',
          descripcion: `El historial filtrado tiene ${datos.total_paginas === 1 ? '1 página' : `${datos.total_paginas} páginas`}.`,
          accion: <Boton onClick={() => aplicar({})}>Ir a la primera página</Boton>,
        }
      : sinVariaciones
        ? {
            titulo: 'Sin variaciones de costo',
            descripcion:
              'El costo habitual se establece con la primera compra normal que confirmes. A partir de ahí, cada compra que cambie el costo aparece aquí con su proveedor, su factura y la diferencia; las que se paguen al mismo costo quedan en el historial de entradas.',
          }
        : {
            titulo: 'Ninguna variación coincide',
            descripcion: 'Revisa el tipo, el proveedor o el rango de fechas. Los filtros se combinan entre sí.',
            accion: <Boton onClick={limpiar}>Limpiar filtros</Boton>,
          }

  return (
    <section aria-labelledby="titulo-variaciones-costo">
      <h2 id="titulo-variaciones-costo" className={estilos.titulo}>
        Variaciones de costo
      </h2>
      <p className={estilos.nota}>
        Compras confirmadas que cambiaron el costo, por {unidadBase} y sin impuesto. Las compras al mismo costo no
        aparecen aquí; quedan registradas en el historial de entradas. Una promoción conserva su costo real, pero no
        sustituye el costo habitual.
      </p>

      {!sinVariaciones && (
        <form className={estilos.herramientas} role="search" aria-label="Filtrar las variaciones de costo" onSubmit={(e) => e.preventDefault()}>
          {datos && datos.proveedores.length > 0 && (
            <Campo etiqueta="Proveedor">
              <Selector value={filtros.proveedor} onChange={(e) => aplicar({ proveedor: e.target.value })}>
                <option value="">Todos</option>
                {datos.proveedores.map((p) => (
                  <option key={p.id} value={String(p.id)}>
                    {p.nombre_comercial}
                  </option>
                ))}
              </Selector>
            </Campo>
          )}
          <Campo etiqueta="Desde" opcional>
            <EntradaTexto type="date" value={filtros.desde} max={filtros.hasta || undefined} onChange={(e) => aplicar({ desde: e.target.value })} />
          </Campo>
          <Campo etiqueta="Hasta" opcional>
            <EntradaTexto type="date" value={filtros.hasta} min={filtros.desde || undefined} onChange={(e) => aplicar({ hasta: e.target.value })} />
          </Campo>
        </form>
      )}

      <Tabla
        titulo="Variaciones de costo"
        tituloVisible={false}
        columnas={columnas}
        filas={datos?.elementos ?? []}
        claveFila={(c) => c.id}
        cargando={consulta.cargando && !datos}
        error={consulta.error}
        alReintentar={consulta.recargar}
        vacio={vacio}
        pestanas={
          !sinVariaciones && (
            <PestanasFiltro
              etiqueta="Tipo de costo"
              opciones={VISTAS}
              valor={filtros.vista}
              alCambiar={(vista) => aplicar({ vista })}
            />
          )
        }
        barra={
          !sinVariaciones && (
            <FiltrosAplicados
              total={datos ? datos.total : null}
              nombres={NOMBRES}
              filtros={aplicados}
              hayFiltros={conFiltros}
              alLimpiar={limpiar}
            />
          )
        }
        pie={
          datos &&
          datos.total_paginas > 1 && (
            <Paginacion
              pagina={datos.pagina}
              totalPaginas={datos.total_paginas}
              total={datos.total}
              porPagina={datos.por_pagina}
              nombres={NOMBRES}
              alCambiar={(pagina) => setFiltros((previos) => ({ ...previos, pagina }))}
            />
          )
        }
      />
    </section>
  )
}

/**
 * De dónde salió el costo: la factura, si la compra tenía documento, o la entrada manual.
 * Es el enlace que permite verificar una variación extraña contra el papel (RF-43).
 */
function Origen({ costo }: { costo: CostoHistorico }) {
  if (costo.factura) {
    const numero = costo.factura.numero_original ?? `Factura n.º ${costo.factura.id}`
    return (
      <Link to={`/facturas/${costo.factura.id}`} className={estilos.origen}>
        <FileText aria-hidden="true" size={14} />
        <span>
          {numero}
          {costo.factura.fecha && <span className={estilos.tenue}> · {formatearFechaSola(costo.factura.fecha)}</span>}
        </span>
      </Link>
    )
  }
  if (costo.entrada_id !== null) {
    return (
      <Link to={`/entradas/${costo.entrada_id}`} className={estilos.origen}>
        <PencilLine aria-hidden="true" size={14} />
        Entrada manual
      </Link>
    )
  }
  return <span className={estilos.tenue}>Sin origen registrado</span>
}
