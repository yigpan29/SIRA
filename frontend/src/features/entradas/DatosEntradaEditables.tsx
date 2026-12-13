import { useState } from 'react'
import { Link } from 'react-router'
import { BadgeCheck, BadgePlus, Building2, Plus, Search } from 'lucide-react'
import { Boton } from '../../components/ui/Boton'
import { Insignia } from '../../components/ui/Insignia'
import { errorCantidad, formatearImporte, sinCerosSobrantes } from '../../lib/cantidades'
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
 * Cada campo se guarda al salir de él. Un campo que se deja vacío se envía como `null`,
 * nunca como cero (PRD §8.1).
 *
 * El subtotal, el impuesto y el total no se escriben: el backend los calcula de las
 * líneas incluidas, y si no cuadran con el documento lo avisa arriba.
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
  const manual = entrada.origen === 'MANUAL' && !entrada.archivo
  // Sin documento cargado nadie intentó leer: el hueco es un dato por escribir, no una
  // lectura fallida (PRD §8.1).
  const ausente = entrada.extraccion_fecha ? 'No legible' : 'Sin dato'
  return (
    <div className={manual ? estilos.manual : undefined}>
      <SelectorProveedor
        entrada={entrada}
        catalogos={catalogos}
        editable={editable}
        guardar={guardar}
      />

      {manual && (
        <div className={estilos.facturaManual}>
          <CampoRevision
            etiqueta="N.º de factura (opcional)"
            ancho="ancho"
            inputMode="text"
            valor={factura?.numero_original ?? null}
            deshabilitado={!editable}
            ausente="Sin factura"
            alGuardar={(valor) => guardar({ numero: valor })}
          />
          <CampoRevision
            etiqueta="Fecha de la factura (opcional)"
            ancho="ancho"
            tipo="date"
            valor={factura?.fecha ?? null}
            // Sin número no hay factura a la que ponerle fecha (RN-10).
            deshabilitado={!editable || !factura?.numero_original}
            ausente={factura?.numero_original ? 'Sin fecha' : 'Primero el número'}
            alGuardar={(valor) => guardar({ fecha: valor })}
          />
          {!factura?.numero_original && (
            <p className={estilos.notaFactura}>
              Sin número, la entrada se registra sin factura y pide el motivo. La fecha se
              habilita al escribir el número.
            </p>
          )}
        </div>
      )}

      {!manual && <>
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
        <CampoRevision
          etiqueta="Descuento"
          ancho="ancho"
          valor={factura?.descuento ? sinCerosSobrantes(factura.descuento) : null}
          deshabilitado={!editable}
          ausente="Sin descuento"
          validar={(texto) => errorCantidad(texto)}
          alGuardar={(valor) => guardar({ descuento: valor })}
        />
      </div>

      {/* Se calculan de las líneas incluidas: aquí no se escriben. */}
      <dl className={estilos.totales} aria-live="polite">
        {(
          [
            ['Subtotal', factura?.subtotal],
            ['Impuesto', factura?.impuesto],
            ['Total', factura?.total],
          ] as const
        ).map(([etiqueta, valor]) => (
          <DatoLeido key={etiqueta} rotulo={etiqueta} ausente="Sin calcular">
            {valor ? formatearImporte(valor) : null}
          </DatoLeido>
        ))}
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
      </div>
    </div>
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
