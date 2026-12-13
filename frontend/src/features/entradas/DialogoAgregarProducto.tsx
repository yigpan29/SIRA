import { useState } from 'react'
import { Alerta } from '../../components/ui/Alerta'
import { Boton } from '../../components/ui/Boton'
import { Campo, EntradaTexto, Selector } from '../../components/ui/Campo'
import { Modal } from '../../components/ui/Modal'
import { errorCantidad } from '../../lib/cantidades'
import { mensajeDeError } from '../../lib/erroresFormulario'
import type { LineaNueva, TipoCosto } from '../../types/entradas'
import type { ProductoResumen } from '../../types/inventario'
import type { CatalogosProducto } from '../productos/useCatalogosProducto'
import { BuscadorProductos } from './DialogoProductoLinea'
import estilos from './DialogoProductoLinea.module.css'

export function DialogoAgregarProducto({ catalogos, alCerrar, alAgregar }: {
  catalogos: CatalogosProducto | null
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

  const agregar = async () => {
    if (!producto) return
    const problemas: Record<string, string> = {}
    const errorNumero = errorCantidad(cantidad, { positiva: true })
    const errorCosto = errorCantidad(costo)
    if (!cantidad.trim()) problemas.cantidad = 'Escribe la cantidad que recibiste.'
    else if (errorNumero) problemas.cantidad = errorNumero
    if (!costo.trim()) problemas.costo = 'Escribe el costo por unidad.'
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
      descripcion="Elige un producto del catálogo e indica cuánto recibiste y su costo de compra.">
      {error && <Alerta tono="error" titulo="No se pudo añadir">{error}</Alerta>}
      {producto ? (
        <form className={estilos.formulario} noValidate onSubmit={(evento) => { evento.preventDefault(); void agregar() }}>
          <div>
            <strong>{producto.codigo_interno} · {producto.nombre}</strong>
            <p className={estilos.explicacion}>Ingresa la cantidad en {producto.unidad_base.nombre.toLowerCase()} ({producto.unidad_base.abreviatura}).</p>
            <Boton variante="sutil" disabled={guardando} onClick={() => setProducto(null)}>Cambiar producto</Boton>
          </div>
          <div className={estilos.reticula}>
            <Campo etiqueta={`Cantidad recibida (${producto.unidad_base.abreviatura})`} error={errores.cantidad}>
              <EntradaTexto autoFocus inputMode="decimal" value={cantidad} disabled={guardando} onChange={(e) => setCantidad(e.target.value)} />
            </Campo>
            <Campo etiqueta={`Costo por ${producto.unidad_base.abreviatura} ($)`} error={errores.costo}>
              <EntradaTexto inputMode="decimal" value={costo} disabled={guardando} onChange={(e) => setCosto(e.target.value)} />
            </Campo>
            <Campo etiqueta="Tipo de costo">
              <Selector value={tipo} disabled={guardando} onChange={(e) => setTipo(e.target.value as TipoCosto)}>
                <option value="NORMAL">Costo normal</option>
                <option value="PROMOCIONAL">Promoción</option>
              </Selector>
            </Campo>
          </div>
          <div className={estilos.acciones}><Boton type="submit" variante="primario" cargando={guardando}>Añadir a la entrada</Boton></div>
        </form>
      ) : (
        <BuscadorProductos linea={{ codigo: null, descripcion: null, producto_id: null }} catalogos={catalogos}
          mensajeVacio="Prueba otro nombre o categoría. Si el producto todavía no existe, regístralo primero en Productos."
          guardando={guardando} alElegir={(_id, elegido) => setProducto(elegido)} />
      )}
    </Modal>
  )
}
