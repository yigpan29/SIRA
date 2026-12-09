import { TriangleAlert } from 'lucide-react'
import { Link } from 'react-router'
import { Tabla, type ColumnaTabla } from '../../components/ui/Tabla'
import { conUnidad, formatearCantidad, formatearImporte } from '../../lib/cantidades'
import type { LineaEntrada } from '../../types/entradas'
import { ValorLeido } from './DatoLeido'
import { InsigniaCoincidencia, InsigniaPromocion } from './InsigniasEntrada'
import estilos from './TablaLineasLeidas.module.css'

/**
 * Las líneas leídas de la factura (RF-21, RF-22), con lo que el catálogo dice de cada una
 * (RF-23) y lo que no se pudo leer (RF-24).
 *
 * Es una lectura, no un formulario: nada de aquí se guarda ni modifica existencias o
 * costos. Corregir una línea y confirmar la entrada son la issue 06.
 */
export function TablaLineasLeidas({ lineas, moneda }: { lineas: LineaEntrada[]; moneda: string | null }) {
  const columnas: ColumnaTabla<LineaEntrada>[] = [
    {
      clave: 'orden',
      encabezado: 'N.º',
      alineacion: 'fin',
      prioridad: 'secundaria',
      celda: (linea) => <span className={estilos.orden}>{linea.orden}</span>,
    },
    {
      clave: 'descripcion',
      encabezado: 'Concepto',
      celda: (linea) => (
        <div className={estilos.concepto}>
          <span className={estilos.principal}>
            <ValorLeido>{linea.descripcion}</ValorLeido>
          </span>
          <span className={estilos.codigo}>
            {linea.codigo ? `Código ${linea.codigo}` : 'Sin código en la factura'}
          </span>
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
      ),
    },
    {
      clave: 'cantidad',
      encabezado: 'Cantidad',
      alineacion: 'fin',
      celda: (linea) => (
        <ValorLeido>
          {linea.cantidad
            ? linea.unidad
              ? conUnidad(linea.cantidad, linea.unidad)
              : formatearCantidad(linea.cantidad)
            : null}
        </ValorLeido>
      ),
    },
    {
      clave: 'costo',
      encabezado: 'Costo unitario',
      alineacion: 'fin',
      celda: (linea) => (
        <div className={estilos.cifra}>
          <ValorLeido>{linea.costo_unitario ? formatearImporte(linea.costo_unitario, moneda) : null}</ValorLeido>
          {linea.promocion_sugerida && <InsigniaPromocion />}
        </div>
      ),
    },
    {
      clave: 'descuento',
      encabezado: 'Descuento',
      alineacion: 'fin',
      prioridad: 'secundaria',
      celda: (linea) =>
        linea.descuento ? (
          formatearImporte(linea.descuento, moneda)
        ) : (
          <span className={estilos.cero}>Sin descuento</span>
        ),
    },
    {
      clave: 'importe',
      encabezado: 'Importe',
      alineacion: 'fin',
      celda: (linea) => <ValorLeido>{linea.importe ? formatearImporte(linea.importe, moneda) : null}</ValorLeido>,
    },
    {
      clave: 'catalogo',
      encabezado: 'En el catálogo',
      celda: (linea) => <EnElCatalogo linea={linea} />,
    },
  ]

  return (
    <Tabla
      titulo="Líneas leídas de la factura"
      tituloVisible={false}
      columnas={columnas}
      filas={lineas}
      claveFila={(linea) => linea.id}
      vacio={{
        titulo: 'La factura no dejó leer ninguna línea',
        descripcion:
          'Puede que el documento esté ilegible o que no sea una factura. Revisa el original y vuelve a leerlo, o sustituye el archivo.',
      }}
    />
  )
}

/**
 * Qué encontró el catálogo para esta línea. Es una **sugerencia**: ni el producto exacto
 * queda asignado, porque asignarlo es decisión de la persona (RN-01, issue 06).
 */
function EnElCatalogo({ linea }: { linea: LineaEntrada }) {
  const { coincidencia } = linea
  return (
    <div className={estilos.catalogo}>
      <InsigniaCoincidencia tipo={coincidencia.tipo} />
      {coincidencia.producto ? (
        <Link className={estilos.producto} to={`/productos/${coincidencia.producto.id}`}>
          {coincidencia.producto.codigo_interno} · {coincidencia.producto.nombre}
        </Link>
      ) : coincidencia.candidatos.length > 0 ? (
        <span className={estilos.pista}>
          {coincidencia.candidatos.length === 1
            ? '1 producto parecido'
            : `${coincidencia.candidatos.length} productos parecidos`}
          : {coincidencia.candidatos.map((candidato) => candidato.codigo_interno).join(', ')}
        </span>
      ) : (
        <span className={estilos.pista}>No está en el catálogo. Habrá que registrarlo.</span>
      )}
      {coincidencia.motivo && coincidencia.tipo !== 'NUEVO' && (
        // El backend devuelve el motivo como sustantivo ("nombre", "código del
        // proveedor"): aquí se convierte en una frase que se pueda leer sola.
        <span className={estilos.pista}>Encontrado por {coincidencia.motivo}.</span>
      )}
      {coincidencia.factor_conversion_conocido && (
        <span className={estilos.pista}>
          Factor registrado para este proveedor: {formatearCantidad(coincidencia.factor_conversion_conocido)}
        </span>
      )}
    </div>
  )
}
