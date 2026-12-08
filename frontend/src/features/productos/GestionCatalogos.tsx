import { useState, type FormEvent } from 'react'
import { Check, Pencil, RotateCcw, X, CircleSlash } from 'lucide-react'
import {
  actualizarCategoria,
  actualizarUnidad,
  crearCategoria,
  crearUnidad,
  listarCategorias,
  listarUnidades,
} from '../../api/inventario'
import { Alerta } from '../../components/ui/Alerta'
import { DialogoConfirmacion } from '../../components/ui/DialogoConfirmacion'
import { Boton } from '../../components/ui/Boton'
import { BotonIcono } from '../../components/ui/BotonIcono'
import { Campo, EntradaTexto } from '../../components/ui/Campo'
import { IndicadorCarga } from '../../components/ui/IndicadorCarga'
import { Modal } from '../../components/ui/Modal'
import { useAvisos } from '../../components/ui/contextoAvisos'
import { useConsulta } from '../../hooks/useConsulta'
import { mensajeDeError } from '../../lib/erroresFormulario'
import type { Categoria, UnidadMedida } from '../../types/inventario'
import { InsigniaActivo } from './InsigniaEstado'
import estilos from './GestionCatalogos.module.css'

type Pestana = 'categorias' | 'unidades'

/**
 * Administración de categorías y unidades de medida (RF-10): alta, cambio de nombre y
 * desactivación. No se borran: productos registrados las referencian (RN-08).
 */
export function GestionCatalogos({ abierto, alCerrar }: { abierto: boolean; alCerrar: () => void }) {
  const [pestana, setPestana] = useState<Pestana>('categorias')

  return (
    <Modal
      abierto={abierto}
      alCerrar={alCerrar}
      ancho="amplio"
      titulo="Categorías y unidades de medida"
      descripcion="Desactivar no borra: los productos que ya las usan las conservan, pero no se ofrecen para productos nuevos."
    >
      {abierto && (
        <div className={estilos.contenido}>
          {/* Selector de catálogo: dos botones con estado (aria-pressed), no pestañas ARIA. */}
          <div className={estilos.pestanas} role="group" aria-label="Catálogo">
            <button
              type="button"
              aria-pressed={pestana === 'categorias'}
              className={estilos.pestana}
              onClick={() => setPestana('categorias')}
            >
              Categorías
            </button>
            <button
              type="button"
              aria-pressed={pestana === 'unidades'}
              className={estilos.pestana}
              onClick={() => setPestana('unidades')}
            >
              Unidades de medida
            </button>
          </div>
          <section className={estilos.panel} aria-label={pestana === 'categorias' ? 'Categorías' : 'Unidades de medida'}>
            {pestana === 'categorias' ? <Categorias /> : <Unidades />}
          </section>
        </div>
      )}
    </Modal>
  )
}

// ---------- categorías ----------

function Categorias() {
  const { avisar } = useAvisos()
  const consulta = useConsulta((senal) => listarCategorias(senal), [])
  const [nombre, setNombre] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [guardando, setGuardando] = useState(false)

  const crear = async (evento: FormEvent) => {
    evento.preventDefault()
    if (!nombre.trim()) {
      setError('Escribe el nombre de la categoría.')
      return
    }
    setGuardando(true)
    setError(null)
    try {
      const creada = await crearCategoria(nombre.trim())
      avisar({ tono: 'exito', mensaje: 'Categoría creada', detalle: creada.nombre })
      setNombre('')
      consulta.recargar()
    } catch (motivo) {
      setError(mensajeDeError(motivo))
    } finally {
      setGuardando(false)
    }
  }

  return (
    <>
      <form className={estilos.alta} onSubmit={crear} noValidate aria-label="Nueva categoría">
        <Campo etiqueta="Nueva categoría" error={error}>
          <EntradaTexto value={nombre} onChange={(e) => setNombre(e.target.value)} maxLength={100} placeholder="Por ejemplo, Cementos" />
        </Campo>
        <Boton type="submit" variante="primario" cargando={guardando} className={estilos.botonAlta}>
          Crear categoría
        </Boton>
      </form>
      <ListaCatalogo
        consulta={consulta}
        vacio="Todavía no hay categorías."
        renderFila={(c: Categoria) => (
          <FilaEditable
            key={c.id}
            activo={c.activo}
            nombreVisible={c.nombre}
            campos={[{ clave: 'nombre', etiqueta: 'Nombre', valor: c.nombre, maximo: 100 }]}
            alGuardar={async (valores) => {
              await actualizarCategoria(c.id, { nombre: valores.nombre })
              avisar({ tono: 'exito', mensaje: 'Categoría actualizada', detalle: valores.nombre })
              consulta.recargar()
            }}
            alCambiarActivo={async () => {
              await actualizarCategoria(c.id, { activo: !c.activo })
              avisar({ tono: 'exito', mensaje: c.activo ? 'Categoría desactivada' : 'Categoría reactivada', detalle: c.nombre })
              consulta.recargar()
            }}
          />
        )}
      />
    </>
  )
}

// ---------- unidades ----------

function Unidades() {
  const { avisar } = useAvisos()
  const consulta = useConsulta((senal) => listarUnidades(senal), [])
  const [nombre, setNombre] = useState('')
  const [abreviatura, setAbreviatura] = useState('')
  const [errores, setErrores] = useState<{ nombre?: string; abreviatura?: string; general?: string }>({})
  const [guardando, setGuardando] = useState(false)

  const crear = async (evento: FormEvent) => {
    evento.preventDefault()
    const encontrados = {
      nombre: nombre.trim() ? undefined : 'Escribe el nombre de la unidad.',
      abreviatura: abreviatura.trim() ? undefined : 'Escribe la abreviatura.',
    }
    setErrores(encontrados)
    if (encontrados.nombre || encontrados.abreviatura) return
    setGuardando(true)
    try {
      const creada = await crearUnidad(nombre.trim(), abreviatura.trim())
      avisar({ tono: 'exito', mensaje: 'Unidad creada', detalle: `${creada.nombre} (${creada.abreviatura})` })
      setNombre('')
      setAbreviatura('')
      consulta.recargar()
    } catch (motivo) {
      setErrores({ general: mensajeDeError(motivo) })
    } finally {
      setGuardando(false)
    }
  }

  return (
    <>
      <form className={estilos.alta} onSubmit={crear} noValidate aria-label="Nueva unidad de medida">
        <Campo etiqueta="Nueva unidad" error={errores.nombre}>
          <EntradaTexto value={nombre} onChange={(e) => setNombre(e.target.value)} maxLength={50} placeholder="Por ejemplo, Saco" />
        </Campo>
        <Campo etiqueta="Abreviatura" error={errores.abreviatura}>
          <EntradaTexto value={abreviatura} onChange={(e) => setAbreviatura(e.target.value)} maxLength={20} placeholder="sco" />
        </Campo>
        <Boton type="submit" variante="primario" cargando={guardando} className={estilos.botonAlta}>
          Crear unidad
        </Boton>
      </form>
      {errores.general && <Alerta tono="error" titulo="No se creó la unidad">{errores.general}</Alerta>}
      <ListaCatalogo
        consulta={consulta}
        vacio="Todavía no hay unidades de medida. Crea al menos una para registrar productos."
        renderFila={(u: UnidadMedida) => (
          <FilaEditable
            key={u.id}
            activo={u.activo}
            nombreVisible={`${u.nombre} (${u.abreviatura})`}
            campos={[
              { clave: 'nombre', etiqueta: 'Nombre', valor: u.nombre, maximo: 50 },
              { clave: 'abreviatura', etiqueta: 'Abreviatura', valor: u.abreviatura, maximo: 20 },
            ]}
            alGuardar={async (valores) => {
              await actualizarUnidad(u.id, { nombre: valores.nombre, abreviatura: valores.abreviatura })
              avisar({ tono: 'exito', mensaje: 'Unidad actualizada', detalle: valores.nombre })
              consulta.recargar()
            }}
            alCambiarActivo={async () => {
              await actualizarUnidad(u.id, { activo: !u.activo })
              avisar({ tono: 'exito', mensaje: u.activo ? 'Unidad desactivada' : 'Unidad reactivada', detalle: u.nombre })
              consulta.recargar()
            }}
          />
        )}
      />
    </>
  )
}

// ---------- piezas compartidas ----------

interface PropsLista<T> {
  consulta: { datos: T[] | null; cargando: boolean; error: string | null; recargar: () => void }
  vacio: string
  renderFila: (elemento: T) => React.ReactNode
}

function ListaCatalogo<T>({ consulta, vacio, renderFila }: PropsLista<T>) {
  if (consulta.cargando && !consulta.datos) return <IndicadorCarga />
  if (consulta.error) {
    return (
      <Alerta tono="error" titulo={consulta.error} accion={<Boton onClick={consulta.recargar}>Reintentar</Boton>} />
    )
  }
  if (!consulta.datos || consulta.datos.length === 0) return <p className={estilos.vacio}>{vacio}</p>
  return <ul className={estilos.lista}>{consulta.datos.map(renderFila)}</ul>
}

interface CampoEditable {
  clave: string
  etiqueta: string
  valor: string
  maximo: number
}

interface PropsFilaEditable {
  activo: boolean
  nombreVisible: string
  campos: CampoEditable[]
  alGuardar: (valores: Record<string, string>) => Promise<void>
  alCambiarActivo: () => Promise<void>
}

/** Fila de un catálogo: se lee como texto y se edita en el sitio, sin abrir otro diálogo. */
function FilaEditable({ activo, nombreVisible, campos, alGuardar, alCambiarActivo }: PropsFilaEditable) {
  const [editando, setEditando] = useState(false)
  const [valores, setValores] = useState<Record<string, string>>({})
  const [error, setError] = useState<string | null>(null)
  const [ocupado, setOcupado] = useState(false)
  const [confirmando, setConfirmando] = useState(false)

  const empezar = () => {
    setValores(Object.fromEntries(campos.map((c) => [c.clave, c.valor])))
    setError(null)
    setEditando(true)
  }

  const ejecutar = async (accion: () => Promise<void>) => {
    setOcupado(true)
    setError(null)
    try {
      await accion()
      setEditando(false)
    } catch (motivo) {
      setError(mensajeDeError(motivo))
    } finally {
      setOcupado(false)
    }
  }

  const guardar = (evento: FormEvent) => {
    evento.preventDefault()
    const recortados = Object.fromEntries(Object.entries(valores).map(([k, v]) => [k, v.trim()]))
    if (Object.values(recortados).some((v) => v === '')) {
      setError('Completa todos los datos.')
      return
    }
    void ejecutar(() => alGuardar(recortados))
  }

  return (
    <li className={estilos.fila}>
      {editando ? (
        <form className={estilos.edicion} onSubmit={guardar} noValidate aria-label={`Editar ${nombreVisible}`}>
          {campos.map((campo) => (
            <Campo key={campo.clave} etiqueta={campo.etiqueta}>
              <EntradaTexto
                value={valores[campo.clave] ?? ''}
                onChange={(e) => setValores((previos) => ({ ...previos, [campo.clave]: e.target.value }))}
                maxLength={campo.maximo}
              />
            </Campo>
          ))}
          <div className={estilos.accionesFila}>
            <BotonIcono type="submit" etiqueta="Guardar" icono={<Check aria-hidden="true" size={16} />} disabled={ocupado} />
            <BotonIcono etiqueta="Cancelar edición" icono={<X aria-hidden="true" size={16} />} onClick={() => setEditando(false)} />
          </div>
        </form>
      ) : (
        <>
          <span className={activo ? estilos.nombre : `${estilos.nombre} ${estilos.inactivo}`}>{nombreVisible}</span>
          <InsigniaActivo activo={activo} />
          <div className={estilos.accionesFila}>
            <BotonIcono
              etiqueta={`Cambiar nombre de ${nombreVisible}`}
              icono={<Pencil aria-hidden="true" size={16} />}
              ladoTooltip="abajoFin"
              onClick={empezar}
            />
            <BotonIcono
              etiqueta={activo ? `Desactivar ${nombreVisible}` : `Reactivar ${nombreVisible}`}
              icono={activo ? <CircleSlash aria-hidden="true" size={16} /> : <RotateCcw aria-hidden="true" size={16} />}
              ladoTooltip="abajoFin"
              disabled={ocupado}
              // Desactivar pide confirmación (PRD §11); reactivar no quita nada y se aplica directo.
              onClick={() => (activo ? setConfirmando(true) : void ejecutar(alCambiarActivo))}
            />
          </div>
        </>
      )}
      {error && (
        <p className={estilos.error} role="alert">
          {error}
        </p>
      )}
      <DialogoConfirmacion
        abierto={confirmando}
        titulo={`Desactivar ${nombreVisible}`}
        descripcion="Los productos que ya la usan la conservan. No se ofrecerá para productos nuevos hasta reactivarla."
        textoConfirmar="Desactivar"
        tono="peligro"
        alConfirmar={async () => {
          await alCambiarActivo()
          setConfirmando(false)
        }}
        alCancelar={() => setConfirmando(false)}
      />
    </li>
  )
}
