import { useState, type FormEvent } from 'react'
import { flushSync } from 'react-dom'
import { Plus, Trash2 } from 'lucide-react'
import { actualizarProducto, crearProducto } from '../../api/inventario'
import { Alerta } from '../../components/ui/Alerta'
import { Boton } from '../../components/ui/Boton'
import { BotonIcono } from '../../components/ui/BotonIcono'
import { AreaTexto, Campo, EntradaTexto, Selector } from '../../components/ui/Campo'
import { IndicadorCarga } from '../../components/ui/IndicadorCarga'
import { Modal } from '../../components/ui/Modal'
import { mensajeDeError } from '../../lib/erroresFormulario'
import type { ProductoDetalle } from '../../types/inventario'
import { etiquetaOpcion, type CatalogosProducto } from './useCatalogosProducto'
import formulario from '../proveedores/FormularioProveedor.module.css'
import estilos from './FormularioProducto.module.css'
import {
  aEntrada,
  erroresDelServidor,
  filaVacia,
  sinErrores,
  validarProducto,
  valoresIniciales,
  type CampoSimple,
  type ErroresFila,
  type ErroresProducto,
  type ValoresProducto,
} from './validacionProducto'

interface PropsFormularioProducto {
  abierto: boolean
  /** null: alta; un producto: edición (sin existencias: se mueven con salidas y ajustes). */
  producto: ProductoDetalle | null
  catalogos: CatalogosProducto | null
  /** Error al cargar los catálogos: sin él, el formulario esperaría para siempre. */
  errorCatalogos?: string | null
  alReintentarCatalogos?: () => void
  alCerrar: () => void
  alGuardar: (producto: ProductoDetalle) => void
}

/** Alta y edición de productos (RF-09 a RF-12, RF-14). */
export function FormularioProducto({
  abierto,
  producto,
  catalogos,
  errorCatalogos = null,
  alReintentarCatalogos,
  alCerrar,
  alGuardar,
}: PropsFormularioProducto) {
  // Mientras se guarda, Esc no cierra el diálogo: cerrarlo no cancelaría la petición.
  const [guardando, setGuardando] = useState(false)
  return (
    <Modal
      abierto={abierto}
      alCerrar={alCerrar}
      bloqueado={guardando}
      ancho="amplio"
      titulo={producto ? 'Editar producto' : 'Registrar producto'}
      descripcion={
        producto
          ? 'Las existencias no se editan aquí: registra una salida o un ajuste por conteo físico.'
          : 'El sistema asigna el código interno al guardar. Las cantidades se expresan en la medida base.'
      }
    >
      {abierto &&
        (catalogos ? (
          <Contenido
            producto={producto}
            catalogos={catalogos}
            alCerrar={alCerrar}
            alGuardar={alGuardar}
            guardando={guardando}
            setGuardando={setGuardando}
          />
        ) : errorCatalogos ? (
          <Alerta
            tono="error"
            titulo="No se pudieron cargar las categorías, medidas y proveedores"
            accion={alReintentarCatalogos && <Boton onClick={alReintentarCatalogos}>Reintentar</Boton>}
          >
            {errorCatalogos}
          </Alerta>
        ) : (
          <IndicadorCarga />
        ))}
    </Modal>
  )
}

function Contenido({
  producto,
  catalogos,
  alCerrar,
  alGuardar,
  guardando,
  setGuardando,
}: Pick<PropsFormularioProducto, 'producto' | 'alCerrar' | 'alGuardar'> & {
  catalogos: CatalogosProducto
  guardando: boolean
  setGuardando: (valor: boolean) => void
}) {
  const esAlta = producto === null
  const [valores, setValores] = useState<ValoresProducto>(() => valoresIniciales(producto))
  const [errores, setErrores] = useState<ErroresProducto>({ campos: {}, codigos: {} })
  const [errorGeneral, setErrorGeneral] = useState<string | null>(null)

  const cambiar = (campo: CampoSimple, valor: string) => {
    setValores((previos) => ({ ...previos, [campo]: valor }))
    setErrores((previos) => ({ ...previos, campos: { ...previos.campos, [campo]: undefined } }))
  }

  const cambiarFila = (clave: number, campo: keyof ErroresFila, valor: string) => {
    setValores((previos) => ({
      ...previos,
      codigos: previos.codigos.map((fila) => (fila.clave === clave ? { ...fila, [campo]: valor } : fila)),
    }))
    setErrores((previos) => ({
      ...previos,
      codigos: { ...previos.codigos, [clave]: { ...previos.codigos[clave], [campo]: undefined } },
    }))
  }

  const quitarFila = (clave: number) =>
    setValores((previos) => ({ ...previos, codigos: previos.codigos.filter((fila) => fila.clave !== clave) }))

  // Para asociaciones nuevas solo se ofrecen registros activos; el valor actual se conserva aunque
  // se haya desactivado después (RN-08), marcado como inactivo.
  const unidadActual = producto?.unidad_base.id
  const categoriaActual = producto?.categoria?.id
  const unidades = catalogos.unidades.filter((u) => u.activo || u.id === unidadActual)
  const categorias = catalogos.categorias.filter((c) => c.activo || c.id === categoriaActual)
  const proveedoresActuales = new Set(producto?.codigos_proveedor.map((c) => c.proveedor.id))
  const proveedoresPara = (seleccionado: string) =>
    catalogos.proveedores.filter(
      (p) => p.activo || String(p.id) === seleccionado || proveedoresActuales.has(p.id),
    )
  const abreviatura = catalogos.unidades.find((u) => String(u.id) === valores.unidad_base_id)?.abreviatura

  const enviarFormulario = async (evento: FormEvent<HTMLFormElement>) => {
    evento.preventDefault()
    const encontrados = validarProducto(valores, esAlta)
    const formularioActual = evento.currentTarget
    // flushSync: los campos deben llevar ya `aria-invalid` cuando se busca el primero para
    // enfocarlo; sin él, la consulta corre antes de que React vuelva a renderizar.
    flushSync(() => {
      setErrores(encontrados)
      setErrorGeneral(null)
    })
    if (!sinErrores(encontrados)) {
      formularioActual.querySelector<HTMLElement>('[aria-invalid="true"]')?.focus()
      return
    }
    setGuardando(true)
    try {
      const entrada = aEntrada(valores)
      let guardado: ProductoDetalle
      if (producto) {
        const { existencias_iniciales: _sinExistencias, ...cambios } = entrada
        guardado = await actualizarProducto(producto.id, cambios)
      } else {
        guardado = await crearProducto(entrada)
      }
      alGuardar(guardado)
    } catch (error) {
      setErrores(erroresDelServidor(error, valores.codigos))
      setErrorGeneral(mensajeDeError(error))
    } finally {
      setGuardando(false)
    }
  }

  const sinUnidades = unidades.length === 0

  return (
    <form className={formulario.formulario} onSubmit={enviarFormulario} noValidate aria-label="Datos del producto">
      {errorGeneral && <Alerta tono="error" titulo="No se guardó el producto">{errorGeneral}</Alerta>}
      {sinUnidades && (
        <Alerta tono="advertencia" titulo="No hay medidas activas">
          Crea una en "Categorías y medidas" antes de registrar productos.
        </Alerta>
      )}

      <fieldset className={formulario.grupo}>
        <legend className={formulario.leyenda}>Identificación</legend>
        <div className={`${formulario.campos} ${estilos.identificacion}`}>
          {!esAlta && (
            <Campo etiqueta="Código interno" error={errores.campos.codigo_interno} ayuda="Único. Se guarda en mayúsculas.">
              <EntradaTexto
                name="codigo_interno"
                value={valores.codigo_interno}
                onChange={(e) => cambiar('codigo_interno', e.target.value)}
                maxLength={50}
                autoComplete="off"
                className={estilos.mayusculas}
              />
            </Campo>
          )}
          <Campo etiqueta="Nombre" error={errores.campos.nombre}>
            <EntradaTexto name="nombre" value={valores.nombre} onChange={(e) => cambiar('nombre', e.target.value)} maxLength={200} />
          </Campo>
          <Campo etiqueta="Categoría" opcional error={errores.campos.categoria_id}>
            <Selector name="categoria_id" value={valores.categoria_id} onChange={(e) => cambiar('categoria_id', e.target.value)}>
              <option value="">Sin categoría</option>
              {categorias.map((c) => (
                <option key={c.id} value={String(c.id)}>
                  {etiquetaOpcion(c.nombre, c.activo)}
                </option>
              ))}
            </Selector>
          </Campo>
          <Campo etiqueta="Descripción" opcional error={errores.campos.descripcion}>
            <AreaTexto
              name="descripcion"
              value={valores.descripcion}
              onChange={(e) => cambiar('descripcion', e.target.value)}
              maxLength={2000}
              rows={2}
            />
          </Campo>
        </div>
      </fieldset>

      <fieldset className={formulario.grupo}>
        <legend className={formulario.leyenda}>Inventario</legend>
        <div className={`${formulario.campos} ${estilos.inventario}`}>
          <Campo
            etiqueta="Medida base"
            error={errores.campos.unidad_base_id}
            ayuda={esAlta ? 'Existencias, salidas y reorden se cuentan en esta medida.' : 'No se puede cambiar si el producto ya tiene movimientos.'}
          >
            <Selector name="unidad_base_id" value={valores.unidad_base_id} onChange={(e) => cambiar('unidad_base_id', e.target.value)}>
              <option value="">Elige una medida</option>
              {unidades.map((u) => (
                <option key={u.id} value={String(u.id)}>
                  {etiquetaOpcion(`${u.nombre} (${u.abreviatura})`, u.activo)}
                </option>
              ))}
            </Selector>
          </Campo>
          <Campo
            etiqueta={abreviatura ? `Punto de reorden (${abreviatura})` : 'Punto de reorden'}
            error={errores.campos.punto_reorden}
            ayuda="Con estas existencias o menos, el producto pasa a «por reabastecer». 0 si aún no lo defines."
          >
            <EntradaTexto
              name="punto_reorden"
              inputMode="decimal"
              value={valores.punto_reorden}
              onChange={(e) => cambiar('punto_reorden', e.target.value)}
              className={estilos.cifra}
            />
          </Campo>
          {esAlta && (
            <Campo
              etiqueta={abreviatura ? `Existencias iniciales (${abreviatura})` : 'Existencias iniciales'}
              error={errores.campos.existencias_iniciales}
              ayuda="Lo que hay hoy en el almacén; 0 si aún no hay. Genera el movimiento inicial."
            >
              <EntradaTexto
                name="existencias_iniciales"
                inputMode="decimal"
                value={valores.existencias_iniciales}
                onChange={(e) => cambiar('existencias_iniciales', e.target.value)}
                className={estilos.cifra}
              />
            </Campo>
          )}
        </div>
      </fieldset>

      <fieldset className={formulario.grupo}>
        <legend className={formulario.leyenda}>Códigos de proveedor</legend>
        <div className={`${formulario.campos} ${estilos.codigos}`}>
          <p className={estilos.explicacion}>
            El código con el que cada proveedor identifica este producto en sus facturas. Las unidades por medida indican cuánto
            contiene cada medida del proveedor en la medida base (por ejemplo, 100 tornillos por paquete).
          </p>
          {valores.codigos.length > 0 && (
            <ul className={estilos.listaCodigos}>
              {valores.codigos.map((fila, indice) => {
                const erroresFila = errores.codigos[fila.clave] ?? {}
                return (
                  <li key={fila.clave} className={estilos.filaCodigo}>
                    <Campo etiqueta={`Proveedor ${indice + 1}`} error={erroresFila.proveedor_id}>
                      <Selector value={fila.proveedor_id} onChange={(e) => cambiarFila(fila.clave, 'proveedor_id', e.target.value)}>
                        <option value="">Elige un proveedor</option>
                        {proveedoresPara(fila.proveedor_id).map((p) => (
                          <option key={p.id} value={String(p.id)}>
                            {etiquetaOpcion(p.nombre_comercial, p.activo)}
                          </option>
                        ))}
                      </Selector>
                    </Campo>
                    <Campo etiqueta={`Código ${indice + 1}`} error={erroresFila.codigo}>
                      <EntradaTexto
                        value={fila.codigo}
                        onChange={(e) => cambiarFila(fila.clave, 'codigo', e.target.value)}
                        maxLength={100}
                        className={estilos.mayusculas}
                      />
                    </Campo>
                    <Campo etiqueta={`Unidades por medida ${indice + 1}`} opcional error={erroresFila.factor_conversion}>
                      <EntradaTexto
                        inputMode="decimal"
                        value={fila.factor_conversion}
                        onChange={(e) => cambiarFila(fila.clave, 'factor_conversion', e.target.value)}
                        className={estilos.cifra}
                      />
                    </Campo>
                    <BotonIcono
                      etiqueta={`Quitar código ${indice + 1}`}
                      icono={<Trash2 aria-hidden="true" size={16} />}
                      ladoTooltip="abajoFin"
                      className={estilos.quitar}
                      onClick={() => quitarFila(fila.clave)}
                    />
                  </li>
                )
              })}
            </ul>
          )}
          <Boton
            variante="sutil"
            icono={<Plus aria-hidden="true" size={16} />}
            onClick={() => setValores((previos) => ({ ...previos, codigos: [...previos.codigos, filaVacia()] }))}
          >
            Agregar código de proveedor
          </Boton>
        </div>
      </fieldset>

      <div className={formulario.acciones}>
        <Boton variante="secundario" onClick={alCerrar} disabled={guardando}>
          Cancelar
        </Boton>
        <Boton variante="primario" type="submit" cargando={guardando} noDisponible={sinUnidades}>
          {producto ? 'Guardar cambios' : 'Registrar producto'}
        </Boton>
      </div>
    </form>
  )
}
