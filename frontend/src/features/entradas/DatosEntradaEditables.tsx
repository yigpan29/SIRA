import { useState } from 'react'
import { Link } from 'react-router'
import { BadgeCheck, BadgePlus, Building2, Plus, Search } from 'lucide-react'
import { Boton } from '../../components/ui/Boton'
import { Insignia } from '../../components/ui/Insignia'
import { errorCantidad, formatearImporte, sinCerosSobrantes } from '../../lib/cantidades'
import { conciliarLineas } from '../../lib/conciliacion'
import type { CambiosEntrada, EntradaDetalle } from '../../types/entradas'
import type { CatalogosProducto } from '../productos/useCatalogosProducto'
import { CampoRevision } from './CampoRevision'
import { DatoLeido } from './DatoLeido'
import { DialogoProveedor, type PestanaProveedor } from './DialogoProveedor'
import { InsigniaCoincidencia } from './InsigniasEntrada'
import estilos from './DatosEntradaEditables.module.css'

/**
 * Datos generales de la entrada y de su factura, corregibles (RF-28, RF-31).
 *
 * Cada campo se guarda al salir de él. Un campo que se deja vacío se envía como `null`:
 * si la factura no dejó leer el impuesto, el impuesto sigue sin leerse y no pasa a ser
 * cero (PRD §8.1).
 *
 * La conciliación se hace contra el **subtotal**, no contra el total: el total lleva
 * impuestos, que no están en las líneas, así que compararlo con la suma marcaría siempre
 * un descuadre falso.
 */
export function DatosEntradaEditables({
  entrada,
  catalogos,
  editable,
  guardar,
}: {
  entrada: EntradaDetalle
  catalogos: CatalogosProducto | null
  editable: boolean
  guardar: (cambios: CambiosEntrada) => Promise<void>
}) {
  const factura = entrada.factura
  const sinFactura = entrada.origen === 'MANUAL' && !entrada.archivo && !factura
  // Sin documento cargado nadie intentó leer: el hueco es un dato por escribir, no una
  // lectura fallida (PRD §8.1).
  const ausente = entrada.archivo ? 'No legible' : 'Sin dato'
  const conciliacion = conciliarLineas(
    factura?.subtotal ?? null,
    factura?.descuento ?? null,
    entrada.suma_lineas,
  )

  return (
    <>
      <SelectorProveedor
        entrada={entrada}
        catalogos={catalogos}
        editable={editable}
        guardar={guardar}
      />

      {!sinFactura && <>
      <div className={estilos.reticula}>
        <CampoRevision
          etiqueta="N.º de factura"
          ancho="ancho"
          inputMode="text"
          valor={factura?.numero_original ?? null}
          deshabilitado={!editable}
          ausente={ausente}
          alGuardar={(valor) => guardar({ numero: valor })}
        />
        <CampoRevision
          etiqueta="Fecha"
          ancho="ancho"
          tipo="date"
          valor={factura?.fecha ?? null}
          deshabilitado={!editable}
          ausente={ausente}
          alGuardar={(valor) => guardar({ fecha: valor })}
        />
      </div>

      <div className={estilos.totales}>
        {(
          [
            ['Subtotal', 'subtotal'],
            ['Descuento', 'descuento'],
            ['Impuesto', 'impuesto'],
            ['Total', 'total'],
          ] as const
        ).map(([etiqueta, campo]) => (
          <CampoRevision
            key={campo}
            etiqueta={etiqueta}
            ancho="ancho"
            valor={factura?.[campo] ? sinCerosSobrantes(factura[campo]) : null}
            deshabilitado={!editable}
            ausente={ausente}
            validar={(texto) => errorCantidad(texto)}
            alGuardar={(valor) => guardar({ [campo]: valor })}
          />
        ))}
      </div>

      <dl className={estilos.cotejo}>
        <DatoLeido rotulo="Suma de las líneas" ausente="Sin calcular">
          {entrada.suma_lineas ? formatearImporte(entrada.suma_lineas) : null}
        </DatoLeido>
        {conciliacion !== null && (
          <DatoLeido rotulo="Subtotal menos líneas">
            <span className={conciliacion.cuadra ? estilos.cuadra : estilos.descuadra}>
              {formatearImporte(conciliacion.diferencia)}
            </span>
          </DatoLeido>
        )}
      </dl>
      </>}

      <div className={estilos.motivo}>
        <CampoRevision
          etiqueta={entrada.origen === 'MANUAL' ? 'Motivo de la entrada' : 'Nota de la revisión'}
          ancho="ancho"
          inputMode="text"
          // Nadie lee el motivo de un documento: lo escribe quien revisa.
          ausente={entrada.origen === 'MANUAL' ? 'Sin motivo' : 'Sin nota'}
          valor={entrada.motivo}
          deshabilitado={!editable}
          alGuardar={(valor) => guardar({ motivo: valor })}
        />
        {entrada.origen === 'MANUAL' && !factura && (
          <p className={estilos.ayudaMotivo}>
            Esta entrada no tiene factura: el motivo es lo que identifica de dónde salió la
            mercancía. No se inventa ningún documento fiscal.
          </p>
        )}
      </div>
    </>
  )
}

/**
 * Proveedor de la entrada: uno del catálogo (RF-28) o uno por registrar (RF-29). Los dos
 * caminos se abren con un botón, en un diálogo como el del producto de una línea.
 *
 * La coincidencia que encontró la IA se muestra como sugerencia hasta que alguien la
 * elige: la IA no asigna proveedores (RN-01).
 */
function SelectorProveedor({
  entrada,
  catalogos,
  editable,
  guardar,
}: {
  entrada: EntradaDetalle
  catalogos: CatalogosProducto | null
  editable: boolean
  guardar: (cambios: CambiosEntrada) => Promise<void>
}) {
  const sugerido = entrada.proveedor_sugerido
  const elegido = entrada.proveedor
  const propuesta = entrada.proveedor_nuevo
  const [pestana, setPestana] = useState<PestanaProveedor | null>(null)
  const [quitando, setQuitando] = useState(false)

  const nombre =
    propuesta?.nombre_comercial ??
    elegido?.nombre_comercial ??
    sugerido.nombre_leido ??
    sugerido.proveedor?.nombre_comercial ??
    null
  const ruc = propuesta ? propuesta.ruc : elegido ? null : sugerido.ruc_leido
  // Lo que decía la factura solo se repite cuando difiere de lo que se va a registrar.
  const leido =
    (propuesta || elegido) && sugerido.nombre_leido && sugerido.nombre_leido !== nombre
      ? sugerido.nombre_leido
      : null
  const sinAsignar = !propuesta && !elegido

  const quitar = async () => {
    setQuitando(true)
    try {
      await guardar({ proveedor_id: null, proveedor_nuevo: null })
    } finally {
      setQuitando(false)
    }
  }

  return (
    <div className={estilos.proveedor}>
      <div className={propuesta ? `${estilos.ficha} ${estilos.fichaPropuesta}` : estilos.ficha}>
        <div className={estilos.identidad}>
          <span className={estilos.rotulo}>Proveedor</span>
          <span className={estilos.nombreProveedor}>
            {nombre ?? <em className={estilos.sinProveedor}>Sin elegir</em>}
            {propuesta ? (
              <Insignia tono="info" icono={<BadgePlus />}>
                Se registrará
              </Insignia>
            ) : elegido ? (
              <Insignia tono="exito" icono={<BadgeCheck />}>
                Del catálogo
              </Insignia>
            ) : (
              sugerido.nombre_leido && <InsigniaCoincidencia tipo={sugerido.tipo} />
            )}
          </span>
          {ruc && <span className={estilos.nota}>RUC {ruc}</span>}
          {leido && <span className={estilos.nota}>En la factura: {leido}</span>}
          {elegido && (
            <Link
              className={estilos.enlace}
              to={`/proveedores?busqueda=${encodeURIComponent(elegido.nombre_comercial)}`}
            >
              <Building2 aria-hidden="true" size={14} />
              Ver la ficha del proveedor
            </Link>
          )}
        </div>

        {editable && (
          <div className={estilos.acciones}>
            {sinAsignar && (
              <>
                <Boton variante="secundario" icono={<Plus size={16} />} onClick={() => setPestana('nuevo')}>
                  Registrar proveedor nuevo
                </Boton>
                <Boton variante="secundario" icono={<Search size={16} />} onClick={() => setPestana('catalogo')}>
                  Elegir del catálogo
                </Boton>
              </>
            )}
            {!sinAsignar && (
              <>
                <Boton variante="secundario" onClick={() => setPestana(propuesta ? 'nuevo' : 'catalogo')}>
                  {propuesta ? 'Editar los datos' : 'Cambiar'}
                </Boton>
                <Boton variante="sutil" cargando={quitando} onClick={quitar}>
                  {propuesta ? 'Descartar' : 'Quitar'}
                </Boton>
              </>
            )}
          </div>
        )}
      </div>

      {sinAsignar && sugerido.motivo && sugerido.tipo !== 'EXACTA' && sugerido.candidatos.length > 0 && (
        <p className={estilos.nota}>
          Coinciden por {sugerido.motivo}:{' '}
          {sugerido.candidatos.map((c) => c.nombre_comercial).join(', ')}.
        </p>
      )}

      <DialogoProveedor
        pestana={pestana}
        entrada={entrada}
        catalogos={catalogos}
        alCambiarPestana={setPestana}
        alCerrar={() => setPestana(null)}
        guardar={guardar}
      />
    </div>
  )
}
