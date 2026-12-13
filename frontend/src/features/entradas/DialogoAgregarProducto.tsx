import { useState } from 'react'
import { Building2, PackagePlus } from 'lucide-react'
import { consultarVariacionCosto } from '../../api/inventario'
import { Alerta } from '../../components/ui/Alerta'
import { Boton } from '../../components/ui/Boton'
import { Campo, EntradaTexto, Selector } from '../../components/ui/Campo'
import { Modal } from '../../components/ui/Modal'
import { errorCantidad, formatearImporte, sinCerosSobrantes } from '../../lib/cantidades'
import { useConsulta } from '../../hooks/useConsulta'
import { mensajeDeError } from '../../lib/erroresFormulario'
import type { LineaNueva, TipoCosto } from '../../types/entradas'
import type { ProductoResumen, ProveedorBreve } from '../../types/inventario'
import type { CatalogosProducto } from '../productos/useCatalogosProducto'
import { BuscadorProductos } from './DialogoProductoLinea'
import { InsigniaVariacion } from './InsigniasEntrada'
import estilos from './DialogoProductoLinea.module.css'
import manual from './EntradaManual.module.css'

export function DialogoAgregarProducto({ catalogos, proveedor, alCerrar, alAgregar }: {
  catalogos: CatalogosProducto | null
  proveedor?: ProveedorBreve | null
  alCerrar: () => void
  alAgregar: (datos: LineaNueva) => Promise<void>
}) {
  const [producto, setProducto] = useState<ProductoResumen | null>(null)
  const [cantidad, setCantidad] = useState('')
  const [costo, setCosto] = useState('')
  const [tipo, setTipo] = useState<TipoCosto>('NORMAL')
  const [guardando, setGuardando] = useState(false)
  const [errores, setErrores] = useState<Record<string, string>>({})
  const [error, setError] = useState<string | null>(null)
  const costoValido = errorCantidad(costo) === null
  const comparacion = useConsulta(
    (senal) => producto && costoValido
      ? consultarVariacionCosto(producto.id, costo.trim(), senal)
      : Promise.resolve(null),
    [producto?.id, costo, costoValido],
  )
  const variacion = !comparacion.cargando && costoValido ? comparacion.datos : null

  const elegirProducto = (elegido: ProductoResumen) => {
    setProducto(elegido)
    setCantidad('')
    setCosto(elegido.costo_habitual === null ? '' : sinCerosSobrantes(elegido.costo_habitual))
    setTipo('NORMAL')
    setErrores({})
    setError(null)
  }

  const agregar = async () => {
    if (!producto) return
    const problemas: Record<string, string> = {}
    // Entera, como en la tabla de revisión: la misma cantidad en las dos pantallas.
    const errorNumero = errorCantidad(cantidad, { positiva: true, entera: true })
    const errorCosto = errorCantidad(costo)
    if (!cantidad.trim()) problemas.cantidad = 'Escribe la cantidad que recibiste.'
    else if (errorNumero) problemas.cantidad = errorNumero
    if (!costo.trim()) problemas.costo = 'Escribe el costo por medida base.'
    else if (errorCosto) problemas.costo = errorCosto
    setErrores(problemas)
    if (Object.keys(problemas).length) return
    setGuardando(true)
    setError(null)
    try {
      await alAgregar({
        producto_id: producto.id,
        descripcion: producto.nombre,
        codigo: producto.codigo_interno,
        cantidad: cantidad.trim(),
        unidad: producto.unidad_base.abreviatura,
        factor_conversion: '1',
        costo_unitario: costo.trim(),
        descuento: '0',
        tipo_costo: tipo,
      })
      alCerrar()
    } catch (motivo) {
      setError(mensajeDeError(motivo, 'No se pudo añadir el producto.'))
    } finally {
      setGuardando(false)
    }
  }

  return (
    <Modal abierto alCerrar={alCerrar} bloqueado={guardando} ancho="amplio" titulo="Añadir producto"
      descripcion={proveedor ? `Productos de ${proveedor.nombre_comercial}` : 'Todos los productos del catálogo'}>
      {error && <Alerta tono="error" titulo="No se pudo añadir">{error}</Alerta>}
      {producto ? (
        <form className={estilos.formulario} noValidate onSubmit={(evento) => { evento.preventDefault(); void agregar() }}>
          <div className={manual.productoElegido}>
            <PackagePlus size={26} aria-hidden="true" />
            <div><span className={manual.codigo}>{producto.codigo_interno}</span><strong>{producto.nombre}</strong>
            <span className={manual.unidad}>Se recibe en {producto.unidad_base.nombre.toLowerCase()} ({producto.unidad_base.abreviatura})</span></div>
            <Boton variante="sutil" disabled={guardando} onClick={() => setProducto(null)}>Cambiar producto</Boton>
          </div>
          <div className={manual.comparacion} aria-live="polite" role="status">
            <span>Costo habitual: <strong>{producto.costo_habitual === null ? 'Sin referencia' : formatearImporte(producto.costo_habitual)}</strong></span>
            {comparacion.cargando && costoValido ? <span>Comparando…</span> : variacion && <>
              <InsigniaVariacion variacion={variacion} />
              {variacion.diferencia !== null && <span>Diferencia: {formatearImporte(variacion.diferencia)}</span>}
            </>}
            {comparacion.error && <span>No se pudo comparar el costo. Se revisará al añadir el producto.</span>}
          </div>
          <div className={estilos.reticula}>
            <Campo etiqueta={`Cantidad recibida (${producto.unidad_base.abreviatura})`} error={errores.cantidad}>
              <EntradaTexto autoFocus inputMode="numeric" value={cantidad} disabled={guardando} onChange={(e) => setCantidad(e.target.value)} />
            </Campo>
            <Campo etiqueta={`Costo por ${producto.unidad_base.abreviatura} ($)`} error={errores.costo} ayuda="Modifícalo si cambió en esta compra.">
              <EntradaTexto inputMode="decimal" value={costo} disabled={guardando} onChange={(e) => setCosto(e.target.value)} />
            </Campo>
            <Campo etiqueta="Tipo de costo">
              <Selector value={tipo} disabled={guardando} onChange={(e) => setTipo(e.target.value as TipoCosto)}>
                <option value="NORMAL">Costo normal</option>
                <option value="PROMOCIONAL">Promoción</option>
              </Selector>
            </Campo>
          </div>
          {tipo === 'PROMOCIONAL' && <p className={estilos.explicacion}>La promoción no reemplaza el costo habitual.</p>}
          <div className={estilos.acciones}><Boton type="submit" variante="primario" cargando={guardando}>Añadir a la entrada</Boton></div>
        </form>
      ) : (<>
        <div className={manual.alcance}><Building2 size={17} aria-hidden="true" />
          {proveedor ? proveedor.nombre_comercial : 'Sin proveedor · catálogo completo'}
        </div>
        <BuscadorProductos linea={{ codigo: null, descripcion: null, producto_id: null }} catalogos={catalogos}
          proveedorId={proveedor?.id}
          mensajeVacio={proveedor ? 'Este proveedor no tiene productos que coincidan. Prueba otra búsqueda o revisa sus productos en el catálogo.' : 'Prueba otro nombre o categoría. Puedes registrar productos nuevos en Productos.'}
          guardando={guardando} alElegir={(_id, elegido) => elegirProducto(elegido)} />
      </>)}
    </Modal>
  )
}
