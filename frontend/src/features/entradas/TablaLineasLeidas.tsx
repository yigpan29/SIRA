import { TriangleAlert } from 'lucide-react'
import { Link } from 'react-router'
import { Tabla, type ColumnaTabla } from '../../components/ui/Tabla'
import { formatearCantidad, formatearImporte } from '../../lib/cantidades'
import type { LineaEntrada } from '../../types/entradas'
import { ValorLeido } from './DatoLeido'
import { InsigniaCoincidencia, InsigniaPromocion } from './InsigniasEntrada'
import estilos from './TablaLineasLeidas.module.css'

const columnaDescuento: ColumnaTabla<LineaEntrada> = {
  clave: 'descuento',
  encabezado: 'Descuento',
  alineacion: 'fin',
  prioridad: 'secundaria',
  celda: (linea) =>
    linea.descuento ? formatearImporte(linea.descuento) : <span className={estilos.cero}>Sin descuento</span>,
}

/**
 * Las líneas leídas de la factura (RF-21, RF-22), con lo que el catálogo dice de cada una
 * (RF-23) y lo que no se pudo leer (RF-24).
 *
 * Es una lectura, no un formulario: nada de aquí se guarda ni modifica existencias o
 * costos. Corregir una línea y confirmar la entrada son la issue 06.
 */
export function TablaLineasLeidas({ lineas }: { lineas: LineaEntrada[] }) {
  // Una columna entera de «Sin descuento» no dice nada: solo aparece si alguna línea lo trae.
  const hayDescuento = lineas.some((linea) => linea.descuento)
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
          {linea.codigo ? (
            <span className={estilos.etiqueta}>Código {linea.codigo}</span>
          ) : (
            <span className={estilos.sinCodigo}>Sin código en la factura</span>
          )}
          {!linea.incluido && <span className={estilos.excluida}>Excluida de la entrada</span>}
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
          {linea.cantidad ? (
            <span className={estilos.cantidad}>
              <strong>{formatearCantidad(linea.cantidad)}</strong>
              {linea.unidad && <> {linea.unidad}</>}
            </span>
          ) : null}
        </ValorLeido>
      ),
    },
    {
      clave: 'costo',
      encabezado: 'Costo unitario',
      alineacion: 'fin',
      celda: (linea) => (
        <div className={estilos.cifra}>
          <ValorLeido>{linea.costo_unitario ? formatearImporte(linea.costo_unitario) : null}</ValorLeido>
          {(linea.tipo_costo ?? linea.tipo_costo_efectivo) === 'PROMOCIONAL' && <InsigniaPromocion />}
        </div>
      ),
    },
    ...(hayDescuento ? [columnaDescuento] : []),
    {
      clave: 'importe',
      encabezado: 'Importe',
      alineacion: 'fin',
      celda: (linea) => (
        <ValorLeido>
          {linea.importe ? <strong className={estilos.importe}>{formatearImporte(linea.importe)}</strong> : null}
        </ValorLeido>
      ),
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
      filaAtenuada={(linea) => !linea.incluido}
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
  const { producto, candidatos, motivo } = coincidencia
  const factor = coincidencia.factor_conversion_conocido
  // Si el catálogo lo llama igual que la factura, repetir el nombre solo mete ruido.
  const mismoNombre =
    producto !== null && producto.nombre.trim().toLowerCase() === linea.descripcion?.trim().toLowerCase()
  return (
    <div className={estilos.catalogo}>
      <div className={estilos.hallazgo}>
        <InsigniaCoincidencia tipo={coincidencia.tipo} />
        {producto && (
          <Link className={estilos.producto} to={`/productos/${producto.id}`}>
            {mismoNombre ? `Ver producto ${producto.codigo_interno}` : `${producto.codigo_interno} · ${producto.nombre}`}
          </Link>
        )}
      </div>
      {!producto &&
        (candidatos.length > 0 ? (
          <span className={estilos.pista}>
            {candidatos.length === 1 ? '1 producto parecido' : `${candidatos.length} productos parecidos`}:{' '}
            {candidatos.map((candidato) => candidato.codigo_interno).join(', ')}
          </span>
        ) : (
          <span className={estilos.pista}>No está en el catálogo. Habrá que registrarlo.</span>
        ))}
      {motivo && coincidencia.tipo !== 'NUEVO' && (
        // El backend devuelve el motivo como sustantivo ("nombre", "código del
        // proveedor"): aquí se convierte en una frase que se pueda leer sola.
        <span className={estilos.pista}>Encontrado por {motivo}.</span>
      )}
      {/* Un factor de 1 significa que no hay nada que convertir. */}
      {factor && formatearCantidad(factor) !== '1' && (
        <span className={estilos.pista}>Unidades por medida registradas para este proveedor: {formatearCantidad(factor)}</span>
      )}
    </div>
  )
}
