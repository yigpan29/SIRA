import { useState } from 'react'
import { Plus, Search } from 'lucide-react'
import { Alerta } from '../../components/ui/Alerta'
import { Boton } from '../../components/ui/Boton'
import { Campo, EntradaTexto } from '../../components/ui/Campo'
import { CampoBusqueda } from '../../components/ui/CampoBusqueda'
import { IndicadorCarga } from '../../components/ui/IndicadorCarga'
import { Modal } from '../../components/ui/Modal'
import { mensajeDeError, textoOpcional } from '../../lib/erroresFormulario'
import type { CambiosEntrada, EntradaDetalle, ProveedorPropuesto } from '../../types/entradas'
import type { ProveedorBreve } from '../../types/inventario'
import { etiquetaOpcion, type CatalogosProducto } from '../productos/useCatalogosProducto'
import estilos from './DialogoProductoLinea.module.css'

export type PestanaProveedor = 'catalogo' | 'nuevo'

/**
 * A qué proveedor corresponde la entrada (RF-28), o cuál hay que registrar (RF-29).
 *
 * Funciona como el diálogo de producto de una línea: el catálogo en una pestaña y el alta
 * en la otra. El proveedor nuevo **no se crea aquí**: queda como propuesta y nace al
 * confirmar la entrada.
 */
export function DialogoProveedor({
  pestana,
  entrada,
  catalogos,
  alCambiarPestana,
  alCerrar,
  guardar,
}: {
  /** Pestaña visible, o `null` con el diálogo cerrado. */
  pestana: PestanaProveedor | null
  entrada: EntradaDetalle
  catalogos: CatalogosProducto | null
  alCambiarPestana: (pestana: PestanaProveedor) => void
  alCerrar: () => void
  guardar: (cambios: CambiosEntrada) => Promise<void>
}) {
  const [guardando, setGuardando] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const { nombre_leido: nombre, ruc_leido: ruc } = entrada.proveedor_sugerido

  const cerrar = () => {
    setError(null)
    alCerrar()
  }

  const aplicar = async (cambios: CambiosEntrada) => {
    setGuardando(true)
    setError(null)
    try {
      await guardar(cambios)
      cerrar()
    } catch (motivo) {
      setError(mensajeDeError(motivo, 'No se pudo guardar el proveedor.'))
    } finally {
      setGuardando(false)
    }
  }

  return (
    <Modal
      abierto={pestana !== null}
      alCerrar={cerrar}
      bloqueado={guardando}
      ancho="amplio"
      titulo="Proveedor de la entrada"
      descripcion={
        <>
          {nombre ? (
            <>
              La factura dice <strong>{nombre}</strong>
              {ruc ? ` (RUC ${ruc})` : ''}.{' '}
            </>
          ) : null}
          Elige el proveedor del catálogo o registra uno nuevo.
        </>
      }
    >
      {error && (
        <Alerta tono="error" titulo="No se pudo guardar">
          {error}
        </Alerta>
      )}

      <div className={estilos.pestanas} role="tablist" aria-label="Cómo asignar el proveedor">
        <button
          type="button"
          role="tab"
          aria-selected={pestana === 'catalogo'}
          className={pestana === 'catalogo' ? estilos.pestanaActiva : estilos.pestana}
          onClick={() => alCambiarPestana('catalogo')}
        >
          <Search aria-hidden="true" size={16} />
          Buscar en el catálogo
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={pestana === 'nuevo'}
          className={pestana === 'nuevo' ? estilos.pestanaActiva : estilos.pestana}
          onClick={() => alCambiarPestana('nuevo')}
        >
          <Plus aria-hidden="true" size={16} />
          Registrar uno nuevo
        </button>
      </div>

      {pestana === 'catalogo' ? (
        <BuscadorProveedores
          entrada={entrada}
          proveedores={catalogos?.proveedores ?? null}
          guardando={guardando}
          alElegir={(id) => aplicar({ proveedor_id: id, proveedor_nuevo: null })}
        />
      ) : (
        <FormularioProveedorPropuesto
          entrada={entrada}
          guardando={guardando}
          alProponer={(propuesta) => aplicar({ proveedor_nuevo: propuesta, proveedor_id: null })}
        />
      )}
    </Modal>
  )
}

/** El catálogo de proveedores, con los que se parecen a lo leído en primer lugar. */
function BuscadorProveedores({
  entrada,
  proveedores,
  guardando,
  alElegir,
}: {
  entrada: EntradaDetalle
  proveedores: ProveedorBreve[] | null
  guardando: boolean
  alElegir: (id: number) => void
}) {
  const [busqueda, setBusqueda] = useState('')

  if (!proveedores) return <IndicadorCarga texto="Cargando proveedores…" />

  const { proveedor, candidatos } = entrada.proveedor_sugerido
  const sugeridos = new Set([proveedor, ...candidatos].map((p) => p?.id))
  const buscado = normalizar(busqueda)
  const visibles = proveedores
    .filter((p) => normalizar(p.nombre_comercial).includes(buscado))
    .sort((a, b) => Number(sugeridos.has(b.id)) - Number(sugeridos.has(a.id)))

  return (
    <div className={estilos.buscador}>
      <CampoBusqueda
        etiqueta="Buscar un proveedor por nombre"
        valor={busqueda}
        alBuscar={setBusqueda}
        espera={0}
      />
      {visibles.length === 0 ? (
        <p className={estilos.vacio}>
          Ningún proveedor coincide. Si todavía no está en el catálogo, regístralo en la otra
          pestaña.
        </p>
      ) : (
        <ul className={estilos.resultados}>
          {visibles.map((p) => {
            const elegido = entrada.proveedor?.id === p.id
            const detalle = [
              sugeridos.has(p.id) ? 'Se parece al de la factura' : null,
              elegido ? 'asignado a esta entrada' : null,
            ]
              .filter(Boolean)
              .join(' · ')
            return (
              <li key={p.id}>
                <button
                  type="button"
                  className={`${elegido ? estilos.resultadoElegido : estilos.resultado} ${estilos.resultadoSimple}`}
                  disabled={guardando || !p.activo}
                  onClick={() => alElegir(p.id)}
                >
                  <span className={estilos.nombreProducto}>
                    {etiquetaOpcion(p.nombre_comercial, p.activo)}
                  </span>
                  {detalle && <span className={estilos.detalleProducto}>{detalle}</span>}
                </button>
              </li>
            )
          })}
        </ul>
      )}
    </div>
  )
}

/** Sin mayúsculas ni tildes, para que «istmo» encuentre «Istmo» y «electrico», «Eléctrico». */
function normalizar(texto: string): string {
  return texto.normalize('NFD').replace(/\p{Diacritic}/gu, '').toLowerCase().trim()
}

/** Proveedor por dar de alta al confirmar (RF-29): se crea con la entrada, no antes. */
function FormularioProveedorPropuesto({
  entrada,
  guardando,
  alProponer,
}: {
  entrada: EntradaDetalle
  guardando: boolean
  alProponer: (propuesta: ProveedorPropuesto) => void
}) {
  const propuesta = entrada.proveedor_nuevo
  // Lo que la factura decía, para no teclearlo otra vez.
  const leido = entrada.proveedor_sugerido
  const [nombre, setNombre] = useState(propuesta?.nombre_comercial ?? leido.nombre_leido ?? '')
  const [ruc, setRuc] = useState(propuesta?.ruc ?? leido.ruc_leido ?? '')
  const [telefono, setTelefono] = useState(propuesta?.telefono ?? '')
  const [correo, setCorreo] = useState(propuesta?.correo ?? '')
  const [direccion, setDireccion] = useState(propuesta?.direccion ?? '')
  const [errorNombre, setErrorNombre] = useState<string | null>(null)

  const enviar = () => {
    if (!nombre.trim()) {
      setErrorNombre('Este dato es obligatorio.')
      return
    }
    setErrorNombre(null)
    alProponer({
      nombre_comercial: nombre.trim(),
      ruc: textoOpcional(ruc),
      telefono: textoOpcional(telefono),
      correo: textoOpcional(correo),
      direccion: textoOpcional(direccion),
    })
  }

  return (
    <div className={estilos.formulario}>
      <p className={estilos.explicacion}>
        El proveedor se crea <strong>al confirmar la entrada</strong>. Mientras tanto queda aquí
        como propuesta, así que cancelar el borrador no deja proveedores sueltos en el catálogo.
      </p>
      <div className={estilos.reticula}>
        <Campo etiqueta="Nombre comercial" error={errorNombre}>
          <EntradaTexto value={nombre} onChange={(e) => setNombre(e.target.value)} />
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
      <div className={estilos.acciones}>
        <Boton variante="primario" cargando={guardando} onClick={enviar}>
          {propuesta ? 'Actualizar la propuesta' : 'Usar este proveedor nuevo'}
        </Boton>
      </div>
    </div>
  )
}
