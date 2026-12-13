import { useState } from 'react'
import { PackageSearch, Plus } from 'lucide-react'
import { consultarCodigoPrevisto } from '../../api/entradas'
import { listarProductos } from '../../api/inventario'
import { Alerta } from '../../components/ui/Alerta'
import { Boton } from '../../components/ui/Boton'
import { Campo, EntradaTexto, Selector } from '../../components/ui/Campo'
import { CampoBusqueda } from '../../components/ui/CampoBusqueda'
import { IndicadorCarga } from '../../components/ui/IndicadorCarga'
import { Modal } from '../../components/ui/Modal'
import { useConsulta } from '../../hooks/useConsulta'
import { conUnidad, errorCantidad } from '../../lib/cantidades'
import { mensajeDeError, textoOpcional } from '../../lib/erroresFormulario'
import type { CambiosLinea, LineaEntrada, ProductoPropuesto } from '../../types/entradas'
import type { ProductoResumen } from '../../types/inventario'
import { etiquetaOpcion, type CatalogosProducto } from '../productos/useCatalogosProducto'
import estilos from './DialogoProductoLinea.module.css'

const PRODUCTOS_POR_PAGINA = 12

/**
 * A qué producto corresponde una línea de la factura (RF-28), o cuál hay que registrar
 * para ella (RF-29).
 *
 * Las dos salidas son excluyentes y así lo exige el backend: la línea apunta a un
 * producto del catálogo o propone uno nuevo. El producto nuevo **no se crea aquí**: se
 * guarda como propuesta y nace al confirmar la entrada, dentro de la misma transacción
 * que su movimiento de inventario. Si el borrador se cancela, el catálogo queda intacto.
 */
export function DialogoProductoLinea({
  abierto,
  entradaId,
  linea,
  catalogos,
  alCerrar,
  alGuardar,
  proveedorId,
}: {
  abierto: boolean
  entradaId: number
  linea: LineaEntrada
  catalogos: CatalogosProducto | null
  alCerrar: () => void
  alGuardar: (cambios: CambiosLinea) => Promise<void>
  proveedorId?: number
}) {
  const [pestana, setPestana] = useState<'catalogo' | 'nuevo'>(
    linea.producto_nuevo ? 'nuevo' : 'catalogo',
  )
  const [guardando, setGuardando] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const guardar = async (cambios: CambiosLinea) => {
    setGuardando(true)
    setError(null)
    try {
      await alGuardar(cambios)
      alCerrar()
    } catch (motivo) {
      setError(mensajeDeError(motivo, 'No se pudo asociar el producto.'))
    } finally {
      setGuardando(false)
    }
  }

  return (
    <Modal
      abierto={abierto}
      alCerrar={alCerrar}
      bloqueado={guardando}
      ancho="amplio"
      titulo={`Producto de la línea ${linea.orden}`}
      descripcion={
        <>
          La factura dice <strong>{linea.descripcion ?? 'sin descripción'}</strong>
          {linea.codigo ? ` (código ${linea.codigo})` : ''}. Elige a qué producto del
          catálogo corresponde o registra uno nuevo.
        </>
      }
    >
      {error && (
        <Alerta tono="error" titulo="No se pudo guardar">
          {error}
        </Alerta>
      )}

      <div className={estilos.pestanas} role="tablist" aria-label="Cómo asociar el producto">
        <button
          type="button"
          role="tab"
          aria-selected={pestana === 'catalogo'}
          className={pestana === 'catalogo' ? estilos.pestanaActiva : estilos.pestana}
          onClick={() => setPestana('catalogo')}
        >
          <PackageSearch aria-hidden="true" size={16} />
          Buscar en el catálogo
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={pestana === 'nuevo'}
          className={pestana === 'nuevo' ? estilos.pestanaActiva : estilos.pestana}
          onClick={() => setPestana('nuevo')}
        >
          <Plus aria-hidden="true" size={16} />
          Registrar uno nuevo
        </button>
      </div>

      {pestana === 'catalogo' ? (
        <BuscadorProductos
          proveedorId={proveedorId}
          linea={linea}
          catalogos={catalogos}
          guardando={guardando}
          alElegir={(productoId) => guardar({ producto_id: productoId, producto_nuevo: null })}
        />
      ) : (
        <FormularioProductoPropuesto
          entradaId={entradaId}
          linea={linea}
          catalogos={catalogos}
          guardando={guardando}
          alProponer={(propuesta) => guardar({ producto_nuevo: propuesta, producto_id: null })}
        />
      )}
    </Modal>
  )
}

/**
 * El catálogo, para elegir sin escribir. La búsqueda arranca con lo que dice la factura
 * —casi siempre es lo que se busca (RF-23)—, pero se quita de un clic y entonces la lista
 * es el catálogo entero, acotable por categoría y ampliable de página en página. Antes al
 * resto del catálogo solo se llegaba escribiendo, que es justo lo que no se sabe cuando la
 * factura nombra el producto de otra manera.
 */
export function BuscadorProductos({
  linea,
  catalogos,
  guardando,
  alElegir,
  mensajeVacio = 'Afina la búsqueda, elige otra categoría o, si el producto todavía no está en el catálogo, regístralo en la otra pestaña.',
  proveedorId,
}: {
  linea: Pick<LineaEntrada, 'codigo' | 'descripcion' | 'producto_id'>
  catalogos: CatalogosProducto | null
  guardando: boolean
  alElegir: (productoId: number, producto: ProductoResumen) => void
  mensajeVacio?: string
  proveedorId?: number
}) {
  const [busqueda, setBusqueda] = useState(linea.codigo ?? linea.descripcion ?? '')
  const [categoria, setCategoria] = useState('')
  const [porPagina, setPorPagina] = useState(PRODUCTOS_POR_PAGINA)
  const consulta = useConsulta(
    (senal) =>
      listarProductos(
        {
          busqueda: busqueda.trim() || undefined,
          categoria_id: categoria ? Number(categoria) : undefined,
          proveedor_id: proveedorId,
          orden: 'nombre',
          por_pagina: porPagina,
        },
        senal,
      ),
    [busqueda, categoria, porPagina, proveedorId],
  )
  const productos = consulta.datos?.elementos ?? []
  const total = consulta.datos?.total ?? 0
  const acotado = busqueda.trim() !== '' || categoria !== ''

  // Cambiar de filtro vuelve a la primera tanda: lo que se amplió era para la anterior.
  const filtrarPor = (texto: string) => {
    setPorPagina(PRODUCTOS_POR_PAGINA)
    setBusqueda(texto)
  }
  const porCategoria = (valor: string) => {
    setPorPagina(PRODUCTOS_POR_PAGINA)
    setCategoria(valor)
  }
  const verTodo = () => {
    setPorPagina(PRODUCTOS_POR_PAGINA)
    setBusqueda('')
    setCategoria('')
  }

  return (
    <div className={estilos.buscador}>
      <div className={estilos.filtros}>
        <CampoBusqueda
          etiqueta="Buscar un producto por código o nombre"
          valor={busqueda}
          alBuscar={filtrarPor}
          placeholder="Código interno, nombre o código del proveedor"
        />
        <Campo etiqueta="Categoría">
          <Selector
            value={categoria}
            onChange={(evento) => porCategoria(evento.target.value)}
            disabled={catalogos === null}
          >
            <option value="">Todas las categorías</option>
            {(catalogos?.categorias ?? []).map((categoriaProducto) => (
              <option key={categoriaProducto.id} value={categoriaProducto.id}>
                {etiquetaOpcion(categoriaProducto.nombre, categoriaProducto.activo)}
              </option>
            ))}
          </Selector>
        </Campo>
      </div>

      {consulta.cargando && productos.length === 0 ? (
        <IndicadorCarga texto="Buscando productos…" />
      ) : consulta.error ? (
        <Alerta tono="error" titulo="No se pudo buscar">
          {consulta.error}
        </Alerta>
      ) : (
        <>
          <p className={estilos.recuento}>
            <span>
              {productos.length === 0
                ? 'Ningún producto del catálogo coincide.'
                : total > productos.length
                  ? `Mostrando ${productos.length} de ${total}${acotado ? ' que coinciden' : ' productos del catálogo'}.`
                  : acotado
                    ? `${total} ${total === 1 ? 'producto coincide' : 'productos coinciden'}.`
                    : `${total} ${total === 1 ? 'producto' : 'productos'} en el catálogo.`}
            </span>
            {acotado && (
              <button type="button" className={estilos.verTodo} onClick={verTodo}>
                {proveedorId ? 'Limpiar búsqueda' : 'Ver todo el catálogo'}
              </button>
            )}
          </p>

          {productos.length === 0 ? (
            <p className={estilos.vacio}>
              {mensajeVacio}
            </p>
          ) : (
            <>
              <ul className={estilos.resultados}>
                {productos.map((producto) => {
                  const elegido = linea.producto_id === producto.id
                  return (
                    <li key={producto.id}>
                      <button
                        type="button"
                        className={elegido ? estilos.resultadoElegido : estilos.resultado}
                        disabled={guardando || !producto.activo}
                        onClick={() => alElegir(producto.id, producto)}
                      >
                        <span className={estilos.codigoProducto}>{producto.codigo_interno}</span>
                        <span className={estilos.nombreProducto}>
                          {etiquetaOpcion(producto.nombre, producto.activo)}
                        </span>
                        <span className={estilos.detalleProducto}>
                          {conUnidad(producto.existencias, producto.unidad_base.abreviatura)} en existencias
                          {elegido ? ' · asociado a esta línea' : ''}
                        </span>
                      </button>
                    </li>
                  )
                })}
              </ul>
              {total > productos.length && (
                <button
                  type="button"
                  className={estilos.masProductos}
                  disabled={consulta.cargando}
                  onClick={() => setPorPagina((actual) => actual + PRODUCTOS_POR_PAGINA)}
                >
                  Ver más productos
                </button>
              )}
            </>
          )}
        </>
      )}
    </div>
  )
}

/** Producto por dar de alta al confirmar (RF-29). Mismos datos que el alta normal. */
function FormularioProductoPropuesto({
  entradaId,
  linea,
  catalogos,
  guardando,
  alProponer,
}: {
  entradaId: number
  linea: LineaEntrada
  catalogos: CatalogosProducto | null
  guardando: boolean
  alProponer: (propuesta: ProductoPropuesto) => void
}) {
  const propuesta = linea.producto_nuevo
  const [nombre, setNombre] = useState(propuesta?.nombre ?? linea.descripcion ?? '')
  const [unidadElegida, setUnidadElegida] = useState<string | null>(
    propuesta ? String(propuesta.unidad_base_id) : null,
  )
  const unidadFactura = linea.unidad?.trim().toLocaleLowerCase('es') ?? ''
  const unidadSugerida = unidadFactura
    ? catalogos?.unidades.find(
        (candidata) =>
          candidata.activo &&
          [candidata.nombre, candidata.abreviatura].some(
            (valor) => valor.toLocaleLowerCase('es') === unidadFactura,
          ),
      )
    : null
  const unidad = unidadElegida ?? (unidadSugerida ? String(unidadSugerida.id) : '')
  const [categoria, setCategoria] = useState(
    propuesta?.categoria_id ? String(propuesta.categoria_id) : '',
  )
  const [puntoReorden, setPuntoReorden] = useState(propuesta?.punto_reorden ?? '')
  const [codigoProveedor, setCodigoProveedor] = useState(
    propuesta?.codigo_proveedor ?? linea.codigo ?? '',
  )
  const [errores, setErrores] = useState<Record<string, string>>({})
  // Lo calcula el backend con la misma regla que la confirmación (AGENTS §5).
  const previsto = useConsulta(
    (senal) =>
      consultarCodigoPrevisto(
        entradaId,
        linea.id,
        {
          categoria_id: categoria ? Number(categoria) : undefined,
          codigo_proveedor: codigoProveedor.trim() || undefined,
        },
        senal,
      ),
    [entradaId, linea.id, categoria, codigoProveedor],
  )

  const enviar = () => {
    const problemas: Record<string, string> = {}
    if (!nombre.trim()) problemas.nombre = 'Este dato es obligatorio.'
    if (!unidad) problemas.unidad_base_id = 'Elige la medida base del producto.'
    const errorReorden = puntoReorden.trim() ? errorCantidad(puntoReorden) : null
    if (errorReorden) problemas.punto_reorden = errorReorden
    setErrores(problemas)
    if (Object.keys(problemas).length > 0) return
    alProponer({
      nombre: nombre.trim(),
      unidad_base_id: Number(unidad),
      categoria_id: categoria ? Number(categoria) : null,
      punto_reorden: puntoReorden.trim() || '0',
      codigo_proveedor: textoOpcional(codigoProveedor),
    })
  }

  if (!catalogos) return <IndicadorCarga texto="Cargando medidas y categorías…" />

  return (
    <div className={estilos.formulario}>
      <p className={estilos.explicacion}>
        El producto se crea <strong>al confirmar la entrada</strong>, junto con su primer
        movimiento. Mientras tanto queda aquí como propuesta, así que cancelar el borrador
        no deja productos sueltos en el catálogo.
      </p>
      <div className={estilos.codigoPrevisto} role="status">
        <span>
          Código interno que se le asignará:{' '}
          <strong>{previsto.cargando ? '…' : (previsto.datos?.codigo ?? 'se asigna al confirmar')}</strong>
        </span>
        <span className={estilos.notaCodigo}>
          Depende de la categoría. Si antes de confirmar se registra otro producto de la
          misma, tomará el siguiente.
        </span>
      </div>
      <div className={estilos.reticula}>
        <Campo etiqueta="Nombre" error={errores.nombre}>
          <EntradaTexto value={nombre} onChange={(e) => setNombre(e.target.value)} />
        </Campo>
        <Campo
          etiqueta="Medida base"
          error={errores.unidad_base_id}
          ayuda={unidadElegida === null && unidadSugerida ? 'Sugerida según la factura; puedes cambiarla.' : undefined}
        >
          <Selector value={unidad} onChange={(e) => setUnidadElegida(e.target.value)}>
            <option value="">Elige una medida</option>
            {catalogos.unidades.map((u) => (
              <option key={u.id} value={u.id}>
                {etiquetaOpcion(`${u.nombre} (${u.abreviatura})`, u.activo)}
              </option>
            ))}
          </Selector>
        </Campo>
        <Campo etiqueta="Categoría" opcional>
          <Selector value={categoria} onChange={(e) => setCategoria(e.target.value)}>
            <option value="">Sin categoría</option>
            {catalogos.categorias.map((c) => (
              <option key={c.id} value={c.id}>
                {etiquetaOpcion(c.nombre, c.activo)}
              </option>
            ))}
          </Selector>
        </Campo>
        <Campo
          etiqueta="Punto de reorden"
          opcional
          error={errores.punto_reorden}
          ayuda="En la medida base. Por debajo de este nivel el producto avisa (RF-07)."
        >
          <EntradaTexto
            value={puntoReorden}
            inputMode="decimal"
            onChange={(e) => setPuntoReorden(e.target.value)}
          />
        </Campo>
        <Campo
          etiqueta="Código del proveedor"
          opcional
          ayuda="Se guarda con las unidades por medida de la línea: la próxima factura ya lo reconoce."
        >
          <EntradaTexto value={codigoProveedor} onChange={(e) => setCodigoProveedor(e.target.value)} />
        </Campo>
      </div>
      <div className={estilos.acciones}>
        <Boton variante="primario" cargando={guardando} onClick={enviar}>
          {propuesta ? 'Actualizar la propuesta' : 'Usar este producto nuevo'}
        </Boton>
      </div>
    </div>
  )
}
