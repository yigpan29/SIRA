import { useState } from 'react'
import { Link } from 'react-router'
import { BadgePlus, Building2 } from 'lucide-react'
import { Alerta } from '../../components/ui/Alerta'
import { Boton } from '../../components/ui/Boton'
import { Campo, EntradaTexto, Selector } from '../../components/ui/Campo'
import { Insignia } from '../../components/ui/Insignia'
import { Modal } from '../../components/ui/Modal'
import { errorCantidad, formatearImporte, restar, sinCerosSobrantes } from '../../lib/cantidades'
import { mensajeDeError, textoOpcional } from '../../lib/erroresFormulario'
import type { CambiosEntrada, EntradaDetalle, ProveedorPropuesto } from '../../types/entradas'
import { etiquetaOpcion, type CatalogosProducto } from '../productos/useCatalogosProducto'
import { CampoRevision } from './CampoRevision'
import { DatoLeido } from './DatoLeido'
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
  const moneda = factura?.moneda ?? null
  // Sin documento cargado nadie intentó leer: el hueco es un dato por escribir, no una
  // lectura fallida (PRD §8.1).
  const ausente = entrada.archivo ? 'No legible' : 'Sin dato'
  const descuadre =
    factura?.subtotal && entrada.suma_lineas ? restar(factura.subtotal, entrada.suma_lineas) : null

  return (
    <>
      <SelectorProveedor
        entrada={entrada}
        catalogos={catalogos}
        editable={editable}
        guardar={guardar}
      />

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
          etiqueta="Moneda"
          ancho="estrecho"
          inputMode="text"
          valor={moneda}
          deshabilitado={!editable}
          ausente={ausente}
          validar={(texto) =>
            /^[A-Za-z]{3}$/.test(texto) ? null : 'Escribe el código de tres letras, por ejemplo USD.'
          }
          alGuardar={(valor) => guardar({ moneda: valor?.toUpperCase() ?? null })}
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
            valor={factura?.[campo] ? sinCerosSobrantes(factura[campo]) : null}
            sufijo={moneda}
            deshabilitado={!editable}
            ausente={ausente}
            validar={(texto) => errorCantidad(texto)}
            alGuardar={(valor) => guardar({ [campo]: valor })}
          />
        ))}
        <DatoLeido rotulo="Suma de las líneas">
          {entrada.suma_lineas ? formatearImporte(entrada.suma_lineas, moneda) : null}
        </DatoLeido>
        {descuadre !== null && (
          <DatoLeido rotulo="Subtotal menos líneas">
            <span className={descuadre === '0' ? estilos.cuadra : estilos.descuadra}>
              {formatearImporte(descuadre, moneda)}
            </span>
          </DatoLeido>
        )}
      </div>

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
 * Proveedor de la entrada: uno del catálogo (RF-28) o uno por registrar (RF-29).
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
  const [abierto, setAbierto] = useState(false)
  const [guardando, setGuardando] = useState(false)
  // Una entrada escrita a mano no leyó ningún proveedor: ese renglón diría «No legible»
  // sobre algo que nadie intentó leer.
  const hayLectura = sugerido.nombre_leido !== null || sugerido.ruc_leido !== null

  const elegir = async (valor: string) => {
    if (valor === 'nuevo') {
      setAbierto(true)
      return
    }
    setGuardando(true)
    try {
      await guardar({ proveedor_id: valor ? Number(valor) : null, proveedor_nuevo: null })
    } finally {
      setGuardando(false)
    }
  }

  return (
    <div className={estilos.proveedor}>
      {hayLectura && (
        <div className={estilos.lectura}>
          <DatoLeido
            rotulo="Proveedor según la factura"
            ancho="ancho"
            insignia={<InsigniaCoincidencia tipo={sugerido.tipo} />}
            nota={sugerido.ruc_leido ? `RUC ${sugerido.ruc_leido}` : null}
          >
            {sugerido.nombre_leido ?? sugerido.proveedor?.nombre_comercial ?? null}
          </DatoLeido>
          {sugerido.motivo && sugerido.tipo !== 'EXACTA' && sugerido.candidatos.length > 0 && (
            <p className={estilos.nota}>
              Coinciden por {sugerido.motivo}:{' '}
              {sugerido.candidatos.map((c) => c.nombre_comercial).join(', ')}.
            </p>
          )}
        </div>
      )}

      {entrada.proveedor_nuevo ? (
        <div className={estilos.propuesta}>
          <Insignia tono="info" icono={<BadgePlus />}>
            Se registrará
          </Insignia>
          <span className={estilos.nombrePropuesto}>
            {entrada.proveedor_nuevo.nombre_comercial}
            {entrada.proveedor_nuevo.ruc ? ` · RUC ${entrada.proveedor_nuevo.ruc}` : ''}
          </span>
          {editable && (
            <>
              <Boton variante="secundario" onClick={() => setAbierto(true)}>
                Editar los datos
              </Boton>
              <Boton variante="sutil" cargando={guardando} onClick={() => elegir('')}>
                Descartar
              </Boton>
            </>
          )}
        </div>
      ) : (
        <Campo
          etiqueta="Proveedor de esta entrada"
          ayuda={
            editable
              ? 'Elige el proveedor del catálogo o regístralo con la entrada. Se asocia al confirmar.'
              : undefined
          }
        >
          <Selector
            value={entrada.proveedor ? String(entrada.proveedor.id) : ''}
            disabled={!editable || guardando || !catalogos}
            onChange={(evento) => elegir(evento.target.value)}
          >
            <option value="">Sin elegir</option>
            {catalogos?.proveedores.map((proveedor) => (
              <option key={proveedor.id} value={proveedor.id}>
                {etiquetaOpcion(proveedor.nombre_comercial, proveedor.activo)}
              </option>
            ))}
            {editable && <option value="nuevo">Registrar un proveedor nuevo…</option>}
          </Selector>
        </Campo>
      )}

      {entrada.proveedor && (
        <Link
          className={estilos.enlace}
          to={`/proveedores?busqueda=${encodeURIComponent(entrada.proveedor.nombre_comercial)}`}
        >
          <Building2 aria-hidden="true" size={14} />
          Ver la ficha del proveedor
        </Link>
      )}

      <DialogoProveedorNuevo
        abierto={abierto}
        propuesta={entrada.proveedor_nuevo}
        sugerencia={{ nombre: sugerido.nombre_leido, ruc: sugerido.ruc_leido }}
        alCerrar={() => setAbierto(false)}
        alGuardar={async (propuesta) => {
          await guardar({ proveedor_nuevo: propuesta, proveedor_id: null })
          setAbierto(false)
        }}
      />
    </div>
  )
}

/** Proveedor por dar de alta al confirmar (RF-29): se crea con la entrada, no antes. */
function DialogoProveedorNuevo({
  abierto,
  propuesta,
  sugerencia,
  alCerrar,
  alGuardar,
}: {
  abierto: boolean
  propuesta: ProveedorPropuesto | null
  /** Lo que la factura decía, para no teclearlo otra vez. */
  sugerencia: { nombre: string | null; ruc: string | null }
  alCerrar: () => void
  alGuardar: (propuesta: ProveedorPropuesto) => Promise<void>
}) {
  const [nombre, setNombre] = useState(propuesta?.nombre_comercial ?? sugerencia.nombre ?? '')
  const [ruc, setRuc] = useState(propuesta?.ruc ?? sugerencia.ruc ?? '')
  const [telefono, setTelefono] = useState(propuesta?.telefono ?? '')
  const [correo, setCorreo] = useState(propuesta?.correo ?? '')
  const [direccion, setDireccion] = useState(propuesta?.direccion ?? '')
  const [error, setError] = useState<string | null>(null)
  const [errorNombre, setErrorNombre] = useState<string | null>(null)
  const [guardando, setGuardando] = useState(false)

  const enviar = async () => {
    if (!nombre.trim()) {
      setErrorNombre('Este dato es obligatorio.')
      return
    }
    setErrorNombre(null)
    setGuardando(true)
    setError(null)
    try {
      await alGuardar({
        nombre_comercial: nombre.trim(),
        ruc: textoOpcional(ruc),
        telefono: textoOpcional(telefono),
        correo: textoOpcional(correo),
        direccion: textoOpcional(direccion),
      })
    } catch (motivo) {
      setError(mensajeDeError(motivo, 'No se pudo guardar el proveedor.'))
    } finally {
      setGuardando(false)
    }
  }

  return (
    <Modal
      abierto={abierto}
      alCerrar={alCerrar}
      bloqueado={guardando}
      titulo="Proveedor nuevo"
      descripcion="Se registrará al confirmar la entrada, con los datos que escribas aquí."
      pie={
        <>
          <Boton variante="secundario" onClick={alCerrar} disabled={guardando}>
            Cancelar
          </Boton>
          <Boton variante="primario" cargando={guardando} onClick={enviar}>
            Guardar el proveedor
          </Boton>
        </>
      }
    >
      {error && (
        <Alerta tono="error" titulo="No se pudo guardar">
          {error}
        </Alerta>
      )}
      <div className={estilos.formulario}>
        <Campo etiqueta="Nombre comercial" error={errorNombre}>
          <EntradaTexto value={nombre} onChange={(e) => setNombre(e.target.value)} data-foco-inicial />
        </Campo>
        <Campo etiqueta="RUC" opcional>
          <EntradaTexto value={ruc} onChange={(e) => setRuc(e.target.value)} />
        </Campo>
        <Campo etiqueta="Teléfono" opcional>
          <EntradaTexto value={telefono} onChange={(e) => setTelefono(e.target.value)} />
        </Campo>
        <Campo etiqueta="Correo" opcional>
          <EntradaTexto type="email" value={correo} onChange={(e) => setCorreo(e.target.value)} />
        </Campo>
        <Campo etiqueta="Dirección" opcional>
          <EntradaTexto value={direccion} onChange={(e) => setDireccion(e.target.value)} />
        </Campo>
      </div>
    </Modal>
  )
}
