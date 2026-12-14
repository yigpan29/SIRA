import { listarProductos } from '../../api/inventario'
import { Campo, Selector } from '../../components/ui/Campo'
import { useConsulta } from '../../hooks/useConsulta'

/** Tope de una página de `GET /productos`: con más, el filtro se acota por búsqueda. */
const POR_PAGINA = 100

/**
 * Filtro por producto de los reportes de facturas y de variaciones (RF-46, RF-47).
 *
 * Es un selector del catálogo, no un buscador: en los dos reportes el producto es un
 * filtro más de la barra y abrir un diálogo de búsqueda para elegirlo sería desproporcionado.
 * Cuando el catálogo no cabe en una página se dice con cuántos se está trabajando, en lugar
 * de ofrecer una lista incompleta como si fuera todo el catálogo.
 */
export function SelectorProducto({
  valor,
  alCambiar,
}: {
  /** Id del producto como texto, o cadena vacía para «todos». */
  valor: string
  alCambiar: (productoId: string) => void
}) {
  const consulta = useConsulta(
    (senal) => listarProductos({ orden: 'nombre', por_pagina: POR_PAGINA }, senal),
    [],
  )
  const productos = consulta.datos?.elementos ?? []
  const total = consulta.datos?.total ?? 0
  const elegido = productos.some((producto) => String(producto.id) === valor)

  return (
    <Campo
      etiqueta="Producto"
      opcional
      ayuda={
        total > productos.length
          ? `Se listan ${productos.length} de ${total} productos, en orden alfabético.`
          : undefined
      }
      error={consulta.error}
    >
      <Selector
        value={valor}
        onChange={(evento) => alCambiar(evento.target.value)}
        disabled={consulta.datos === null}
      >
        <option value="">Todos</option>
        {/*
          Un enlace del dashboard o de la ficha puede traer un producto que no está en esta
          página: se muestra por su número para no perder el filtro al tocar otro campo.
        */}
        {valor !== '' && !elegido && <option value={valor}>Producto n.º {valor}</option>}
        {productos.map((producto) => (
          <option key={producto.id} value={producto.id}>
            {producto.codigo_interno} · {producto.nombre}
          </option>
        ))}
      </Selector>
    </Campo>
  )
}
