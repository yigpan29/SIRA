import { useState } from 'react'
import { Link } from 'react-router'
import { reporteVariaciones } from '../../api/panel'
import { BarraFiltros } from '../../components/ui/BarraFiltros'
import { Boton } from '../../components/ui/Boton'
import { Campo, EntradaTexto, Selector } from '../../components/ui/Campo'
import { FiltrosAplicados, type FiltroAplicado } from '../../components/ui/FiltrosAplicados'
import { Paginacion } from '../../components/ui/Paginacion'
import { PestanasFiltro, type OpcionPestana } from '../../components/ui/PestanasFiltro'
import { Tabla } from '../../components/ui/Tabla'
import { useConsulta } from '../../hooks/useConsulta'
import { finDelDiaLocal, formatearFechaSola, inicioDelDiaLocal } from '../../lib/fechas'
import { columnasVariacion } from '../costos/columnasVariacion'
import type { TipoCosto } from '../../types/entradas'
import { hayFiltrosReportes, type PropsReporte } from './filtrosReportes'
import { SelectorProducto } from './SelectorProducto'

const NOMBRES = { singular: 'variación', plural: 'variaciones' }

/** Las mismas pestañas que el historial de la ficha: una promoción no es un costo habitual. */
const VISTAS: readonly OpcionPestana<TipoCosto | ''>[] = [
  { valor: '', etiqueta: 'Todas' },
  { valor: 'NORMAL', etiqueta: 'Costos normales' },
  { valor: 'PROMOCIONAL', etiqueta: 'Promociones' },
]

/**
 * Reporte de variaciones de costos (RF-47): aumentos, disminuciones y promociones.
 *
 * Es el historial de costos del módulo de control de costos sin acotar a un producto, con
 * las mismas columnas que la ficha —se escriben una sola vez en `features/costos`— y las
 * mismas reglas: cada fila es una compra confirmada que **cambió** el costo, el costo está
 * en la unidad base del producto y sin impuesto (RN-12), la variación y el porcentaje los
 * calcula el backend (RN-13) y una promoción conserva su costo real sin sustituir el costo
 * habitual (RN-14). Las compras al mismo costo no son una variación y no aparecen.
 *
 * El rango de fechas se envía como instantes con zona horaria y es semiabierto, así que
 * «hasta el 31» incluye todo el día 31 en la zona de quien consulta (AGENTS §9).
 */
export function ReporteVariaciones({ filtros, aplicar, irA, limpiar }: PropsReporte) {
  const clave = JSON.stringify([
    filtros.producto,
    filtros.proveedor,
    filtros.tipoCosto,
    filtros.desde,
    filtros.hasta,
    filtros.pagina,
    filtros.porPagina,
  ])
  const consulta = useConsulta(
    (senal) =>
      reporteVariaciones(
        {
          producto_id: filtros.producto ? Number(filtros.producto) : undefined,
          proveedor_id: filtros.proveedor ? Number(filtros.proveedor) : undefined,
          tipo: filtros.tipoCosto || undefined,
          desde: filtros.desde ? inicioDelDiaLocal(filtros.desde) : undefined,
          hasta: filtros.hasta ? finDelDiaLocal(filtros.hasta) : undefined,
          pagina: filtros.pagina,
          por_pagina: filtros.porPagina,
        },
        senal,
      ),
    [clave],
  )
  const datos = consulta.datos
  const conFiltros = hayFiltrosReportes(filtros)

  const [desde, setDesde] = useState(filtros.desde)
  const [hasta, setHasta] = useState(filtros.hasta)
  const rangoInvertido = desde !== '' && hasta !== '' && desde >= hasta

  // Los proveedores los trae el propio historial: son los que han vendido algo que cambió
  // un costo, no el catálogo entero.
  const nombreProveedor = datos?.proveedores.find(
    (proveedor) => String(proveedor.id) === filtros.proveedor,
  )?.nombre_comercial
  const aplicados: FiltroAplicado[] = []
  if (filtros.producto) {
    aplicados.push({
      clave: 'producto',
      nombre: 'Producto',
      valor: `n.º ${filtros.producto}`,
      alQuitar: () => aplicar({ producto: '' }),
    })
  }
  if (filtros.proveedor) {
    aplicados.push({
      clave: 'proveedor',
      nombre: 'Proveedor',
      valor: nombreProveedor ?? `n.º ${filtros.proveedor}`,
      alQuitar: () => aplicar({ proveedor: '' }),
    })
  }
  if (filtros.desde) {
    aplicados.push({
      clave: 'desde',
      nombre: 'Desde',
      valor: formatearFechaSola(filtros.desde),
      alQuitar: () => {
        setDesde('')
        aplicar({ desde: '' })
      },
    })
  }
  if (filtros.hasta) {
    aplicados.push({
      clave: 'hasta',
      nombre: 'Hasta',
      valor: formatearFechaSola(filtros.hasta),
      alQuitar: () => {
        setHasta('')
        aplicar({ hasta: '' })
      },
    })
  }

  const vacio =
    datos && datos.total > 0
      ? {
          titulo: 'Esta página no tiene variaciones',
          descripcion: `El reporte tiene ${datos.total_paginas === 1 ? '1 página' : `${datos.total_paginas} páginas`}.`,
          accion: <Boton onClick={() => irA(1)}>Ir a la primera página</Boton>,
        }
      : conFiltros
        ? {
            titulo: 'Ninguna variación coincide con los filtros',
            descripcion:
              'Revisa el producto, el proveedor, el tipo de costo o el período. Los filtros se combinan entre sí.',
            accion: <Boton onClick={limpiar}>Limpiar filtros</Boton>,
          }
        : {
            titulo: 'Todavía no hay variaciones de costo',
            descripcion: (
              <>
                El costo habitual de un producto se establece con la primera compra normal
                confirmada; a partir de ahí, cada compra que lo cambie aparece aquí. Empieza en{' '}
                <Link to="/entradas">Entradas de inventario</Link>.
              </>
            ),
          }

  return (
    <>
      <BarraFiltros
        etiqueta="Filtrar el reporte de variaciones de costo"
        alAplicar={() => {
          if (!rangoInvertido) aplicar({ desde, hasta })
        }}
        alLimpiar={
          conFiltros
            ? () => {
                setDesde('')
                setHasta('')
                limpiar()
              }
            : undefined
        }
      >
        <SelectorProducto valor={filtros.producto} alCambiar={(producto) => aplicar({ producto })} />
        <Campo etiqueta="Proveedor" opcional>
          <Selector
            value={filtros.proveedor}
            onChange={(evento) => aplicar({ proveedor: evento.target.value })}
            disabled={datos === null}
          >
            <option value="">Todos</option>
            {datos?.proveedores.map((proveedor) => (
              <option key={proveedor.id} value={proveedor.id}>
                {proveedor.nombre_comercial}
              </option>
            ))}
          </Selector>
        </Campo>
        <Campo etiqueta="Desde" opcional>
          <EntradaTexto
            type="date"
            value={desde}
            max={hasta || undefined}
            onChange={(evento) => setDesde(evento.target.value)}
          />
        </Campo>
        <Campo
          etiqueta="Hasta"
          opcional
          error={rangoInvertido ? 'La fecha final no puede ser anterior a la inicial.' : null}
        >
          <EntradaTexto
            type="date"
            value={hasta}
            min={desde || undefined}
            onChange={(evento) => setHasta(evento.target.value)}
          />
        </Campo>
      </BarraFiltros>

      <Tabla
        titulo="Variaciones de costo"
        tituloVisible={false}
        columnas={columnasVariacion({ conProducto: true })}
        filas={datos?.elementos ?? []}
        claveFila={(costo) => costo.id}
        cargando={consulta.cargando && !datos}
        error={consulta.error}
        alReintentar={consulta.recargar}
        pestanas={
          <PestanasFiltro
            etiqueta="Tipo de costo"
            opciones={VISTAS}
            valor={filtros.tipoCosto}
            alCambiar={(tipoCosto) => aplicar({ tipoCosto })}
          />
        }
        barra={
          <FiltrosAplicados
            total={datos ? datos.total : null}
            nombres={NOMBRES}
            filtros={aplicados}
            hayFiltros={conFiltros}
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
              alCambiar={irA}
              alCambiarPorPagina={(porPagina) => aplicar({ porPagina })}
            />
          )
        }
        vacio={vacio}
      />
    </>
  )
}
