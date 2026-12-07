import { useCallback, useEffect, useState } from 'react'
import { consultarSalud } from './api/salud'
import { ErrorApi } from './api/cliente'
import type { EstadoComponente, EstadoSalud } from './types/salud'

type Consulta =
  | { fase: 'cargando' }
  | { fase: 'listo'; salud: EstadoSalud }
  | { fase: 'error'; mensaje: string }

const TEXTO_ESTADO: Record<EstadoComponente, string> = {
  ok: 'Conectado',
  error: 'Con error',
}

function Indicador({ etiqueta, estado }: { etiqueta: string; estado: EstadoComponente }) {
  return (
    <li className="componente">
      <span>{etiqueta}</span>
      <span className={`estado estado-${estado}`}>
        <span aria-hidden="true">{estado === 'ok' ? '●' : '▲'}</span> {TEXTO_ESTADO[estado]}
      </span>
    </li>
  )
}

/**
 * Pantalla temporal de la issue 01: comprueba la comunicación
 * frontend → backend → PostgreSQL con datos reales del endpoint de salud.
 * El layout y la navegación definitivos se implementan en la issue 02.
 */
function App() {
  const [consulta, setConsulta] = useState<Consulta>({ fase: 'cargando' })

  const cargar = useCallback((senal?: AbortSignal) => {
    consultarSalud(senal)
      .then((salud) => setConsulta({ fase: 'listo', salud }))
      .catch((error: unknown) => {
        if (error instanceof DOMException && error.name === 'AbortError') return
        const mensaje = error instanceof ErrorApi ? error.message : 'Ocurrió un error inesperado.'
        setConsulta({ fase: 'error', mensaje })
      })
  }, [])

  useEffect(() => {
    const controlador = new AbortController()
    cargar(controlador.signal)
    return () => controlador.abort()
  }, [cargar])

  const verificarDeNuevo = () => {
    setConsulta({ fase: 'cargando' })
    cargar()
  }

  return (
    <main className="contenedor">
      <header>
        <h1>SIRA</h1>
        <p className="subtitulo">Sistema de Inventario y Registro Automatizado</p>
      </header>

      <section className="tarjeta" aria-labelledby="titulo-estado" aria-live="polite">
        <h2 id="titulo-estado">Estado de los servicios</h2>

        {consulta.fase === 'cargando' && <p>Verificando la conexión…</p>}

        {consulta.fase === 'error' && (
          <>
            <ul className="componentes">
              <Indicador etiqueta="API (backend)" estado="error" />
            </ul>
            <p className="mensaje-error" role="alert">{consulta.mensaje}</p>
          </>
        )}

        {consulta.fase === 'listo' && (
          <ul className="componentes">
            <Indicador etiqueta="API (backend)" estado="ok" />
            <Indicador etiqueta="Base de datos (PostgreSQL)" estado={consulta.salud.base_datos} />
            <Indicador etiqueta="Almacenamiento de archivos" estado={consulta.salud.archivos} />
            <li className="componente">
              <span>Versión del esquema</span>
              <code>{consulta.salud.revision_migracion ?? 'No disponible'}</code>
            </li>
          </ul>
        )}

        <button type="button" onClick={verificarDeNuevo} disabled={consulta.fase === 'cargando'}>
          Verificar de nuevo
        </button>
      </section>
    </main>
  )
}

export default App
