import { useState, type FormEvent } from 'react'
import { crearProveedor, actualizarProveedor } from '../../api/inventario'
import { Alerta } from '../../components/ui/Alerta'
import { Boton } from '../../components/ui/Boton'
import { AreaTexto, Campo, EntradaTexto } from '../../components/ui/Campo'
import { Modal } from '../../components/ui/Modal'
import { erroresPorCampo, mensajeDeError, textoOpcional } from '../../lib/erroresFormulario'
import type { Proveedor, ProveedorEntrada } from '../../types/inventario'
import estilos from './FormularioProveedor.module.css'
import { validarProveedor, valoresIniciales, type Errores, type Valores } from './validacionProveedor'

interface PropsFormularioProveedor {
  abierto: boolean
  /** null: alta; un proveedor: edición. */
  proveedor: Proveedor | null
  alCerrar: () => void
  alGuardar: (proveedor: Proveedor) => void
}

interface EstadoGuardado {
  guardando: boolean
  setGuardando: (valor: boolean) => void
}

/** Alta y edición de proveedores (RF-17): nombre comercial obligatorio, el resto opcional. */
export function FormularioProveedor({ abierto, proveedor, alCerrar, alGuardar }: PropsFormularioProveedor) {
  // Mientras se guarda, Esc no cierra el diálogo: cerrarlo no cancelaría la petición.
  const [guardando, setGuardando] = useState(false)
  return (
    <Modal
      abierto={abierto}
      alCerrar={alCerrar}
      bloqueado={guardando}
      titulo={proveedor ? 'Editar proveedor' : 'Registrar proveedor'}
      descripcion="Solo el nombre comercial es obligatorio. El RUC y los datos de contacto se pueden completar después."
    >
      {/* Se monta de nuevo en cada apertura: el formulario empieza con los datos actuales. */}
      {abierto && (
        <Contenido
          proveedor={proveedor}
          alCerrar={alCerrar}
          alGuardar={alGuardar}
          guardando={guardando}
          setGuardando={setGuardando}
        />
      )}
    </Modal>
  )
}

function Contenido({
  proveedor,
  alCerrar,
  alGuardar,
  guardando,
  setGuardando,
}: Omit<PropsFormularioProveedor, 'abierto'> & EstadoGuardado) {
  const [valores, setValores] = useState<Valores>(() => valoresIniciales(proveedor))
  const [errores, setErrores] = useState<Errores>({})
  const [errorGeneral, setErrorGeneral] = useState<string | null>(null)

  const cambiar = (campo: keyof Valores) => (valor: string) => {
    setValores((previos) => ({ ...previos, [campo]: valor }))
    setErrores((previos) => ({ ...previos, [campo]: undefined }))
  }

  const enviarFormulario = async (evento: FormEvent<HTMLFormElement>) => {
    evento.preventDefault()
    const encontrados = validarProveedor(valores)
    setErrores(encontrados)
    setErrorGeneral(null)
    if (Object.keys(encontrados).length > 0) {
      const primero = Object.keys(encontrados)[0]
      evento.currentTarget.querySelector<HTMLElement>(`[name="${primero}"]`)?.focus()
      return
    }
    const datos: ProveedorEntrada = {
      nombre_comercial: valores.nombre_comercial.trim(),
      ruc: textoOpcional(valores.ruc),
      telefono: textoOpcional(valores.telefono),
      correo: textoOpcional(valores.correo),
      direccion: textoOpcional(valores.direccion),
    }
    setGuardando(true)
    try {
      const guardado = proveedor ? await actualizarProveedor(proveedor.id, datos) : await crearProveedor(datos)
      alGuardar(guardado)
    } catch (error) {
      setErrores(erroresPorCampo(error) as Errores)
      setErrorGeneral(mensajeDeError(error))
    } finally {
      setGuardando(false)
    }
  }

  return (
    <form className={estilos.formulario} onSubmit={enviarFormulario} noValidate aria-label="Datos del proveedor">
      {errorGeneral && <Alerta tono="error" titulo="No se guardó el proveedor">{errorGeneral}</Alerta>}
      <fieldset className={estilos.grupo}>
        <legend className={estilos.leyenda}>Identificación</legend>
        <div className={`${estilos.campos} ${estilos.identificacion}`}>
          <Campo etiqueta="Nombre comercial" error={errores.nombre_comercial}>
            <EntradaTexto
              name="nombre_comercial"
              value={valores.nombre_comercial}
              onChange={(e) => cambiar('nombre_comercial')(e.target.value)}
              maxLength={200}
              autoComplete="organization"
            />
          </Campo>
          <Campo etiqueta="RUC" opcional error={errores.ruc} ayuda="Tal como aparece en sus facturas.">
            <EntradaTexto name="ruc" value={valores.ruc} onChange={(e) => cambiar('ruc')(e.target.value)} maxLength={30} />
          </Campo>
        </div>
      </fieldset>
      <fieldset className={estilos.grupo}>
        <legend className={estilos.leyenda}>Contacto</legend>
        <div className={estilos.campos}>
          <div className={estilos.fila}>
            <Campo etiqueta="Teléfono" opcional error={errores.telefono}>
              <EntradaTexto
                name="telefono"
                type="tel"
                value={valores.telefono}
                onChange={(e) => cambiar('telefono')(e.target.value)}
                maxLength={30}
                autoComplete="tel"
              />
            </Campo>
            <Campo etiqueta="Correo" opcional error={errores.correo}>
              <EntradaTexto
                name="correo"
                type="email"
                value={valores.correo}
                onChange={(e) => cambiar('correo')(e.target.value)}
                maxLength={254}
                autoComplete="email"
              />
            </Campo>
          </div>
          <Campo etiqueta="Dirección" opcional error={errores.direccion}>
            <AreaTexto
              name="direccion"
              value={valores.direccion}
              onChange={(e) => cambiar('direccion')(e.target.value)}
              maxLength={500}
              rows={2}
            />
          </Campo>
        </div>
      </fieldset>
      <div className={estilos.acciones}>
        <Boton variante="secundario" onClick={alCerrar} disabled={guardando}>
          Cancelar
        </Boton>
        <Boton variante="primario" type="submit" cargando={guardando}>
          {proveedor ? 'Guardar cambios' : 'Registrar proveedor'}
        </Boton>
      </div>
    </form>
  )
}
