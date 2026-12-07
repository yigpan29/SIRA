import { useId, type ReactNode } from 'react'
import estilos from './Tarjeta.module.css'

interface PropsTarjeta {
  /** Título de la sección; si se omite, la tarjeta no tiene cabecera. */
  titulo?: string
  descripcion?: ReactNode
  /** Acciones de la sección, alineadas a la derecha de la cabecera. */
  acciones?: ReactNode
  /** Pie con información secundaria o acciones finales. */
  pie?: ReactNode
  /** Nivel del título dentro de la página (por defecto h2, bajo el h1 del encabezado). */
  nivelTitulo?: 2 | 3
  /** Sin relleno interior: para contenido que llega al borde, como una tabla. */
  sinRelleno?: boolean
  children: ReactNode
}

/**
 * Sección de contenido sobre la hoja de trabajo: borde de 1 px, sin sombra (specs/interfaz.md).
 * Con título se expone como región con nombre para lectores de pantalla.
 */
export function Tarjeta({ titulo, descripcion, acciones, pie, nivelTitulo = 2, sinRelleno = false, children }: PropsTarjeta) {
  const idTitulo = useId()
  const Titulo = nivelTitulo === 2 ? 'h2' : 'h3'

  return (
    <section className={estilos.tarjeta} aria-labelledby={titulo ? idTitulo : undefined}>
      {titulo && (
        <header className={estilos.cabecera}>
          <div className={estilos.textos}>
            <Titulo id={idTitulo} className={estilos.titulo}>
              {titulo}
            </Titulo>
            {descripcion && <p className={estilos.descripcion}>{descripcion}</p>}
          </div>
          {acciones && <div className={estilos.acciones}>{acciones}</div>}
        </header>
      )}
      <div className={sinRelleno ? undefined : estilos.cuerpo}>{children}</div>
      {pie && <footer className={estilos.pie}>{pie}</footer>}
    </section>
  )
}
