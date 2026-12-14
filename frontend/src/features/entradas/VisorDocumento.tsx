import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react'
import { Download, ExternalLink, FileText, Hand, Maximize, MoveHorizontal, Minus, Plus } from 'lucide-react'
import type { ArchivoFactura } from '../../types/entradas'
import { formatearTamano, nombreDeTipo } from './validacionArchivo'
import estilos from './VisorDocumento.module.css'

// Parámetros de apertura de PDF que entiende el visor del navegador.
const AL_ANCHO = '#navpanes=0&view=FitH'

function ImagenDocumento({ url, nombre, onError }: { url: string; nombre: string; onError: () => void }) {
  const [zoom, setZoom] = useState(100)
  const [medidas, setMedidas] = useState({ ancho: 0, alto: 0 })
  const [proporcion, setProporcion] = useState(1)
  const [arrastrando, setArrastrando] = useState(false)
  const areaRef = useRef<HTMLDivElement>(null)
  const imagenRef = useRef<HTMLImageElement>(null)
  const zoomRef = useRef(zoom)
  const arrastre = useRef<{ x: number; y: number; izquierda: number; arriba: number } | null>(null)
  const ancla = useRef<{ x: number; y: number; destinoX: number; destinoY: number } | null>(null)

  useLayoutEffect(() => { zoomRef.current = zoom }, [zoom])

  const cambiarZoom = useCallback((valor: number, punto?: { x: number; y: number }) => {
    const siguiente = Math.max(25, Math.min(400, valor))
    if (siguiente === zoomRef.current) return
    const area = areaRef.current
    const imagen = imagenRef.current
    if (area && imagen) {
      const marco = area.getBoundingClientRect()
      const hoja = imagen.getBoundingClientRect()
      const destinoX = punto ? punto.x - marco.left : area.clientWidth / 2
      const destinoY = punto ? punto.y - marco.top : area.clientHeight / 2
      if (hoja.width && hoja.height) {
        ancla.current = {
          x: (marco.left + destinoX - hoja.left) / hoja.width,
          y: (marco.top + destinoY - hoja.top) / hoja.height,
          destinoX,
          destinoY,
        }
      }
    }
    setZoom(siguiente)
  }, [])

  useEffect(() => {
    const area = areaRef.current
    if (!area || typeof ResizeObserver === 'undefined') return
    const observador = new ResizeObserver(() => setMedidas({ ancho: area.clientWidth, alto: area.clientHeight }))
    observador.observe(area)
    return () => observador.disconnect()
  }, [])

  useEffect(() => {
    const area = areaRef.current
    if (!area) return
    const ampliarConRueda = (evento: WheelEvent) => {
      if (!evento.ctrlKey && !evento.metaKey) return
      evento.preventDefault()
      if (evento.deltaY === 0) return
      cambiarZoom(zoomRef.current + (evento.deltaY < 0 ? 25 : -25), { x: evento.clientX, y: evento.clientY })
    }
    area.addEventListener('wheel', ampliarConRueda, { passive: false })
    return () => area.removeEventListener('wheel', ampliarConRueda)
  }, [cambiarZoom])

  useLayoutEffect(() => {
    const area = areaRef.current
    const imagen = imagenRef.current
    const punto = ancla.current
    if (!area || !imagen || !punto) return
    const marco = area.getBoundingClientRect()
    const hoja = imagen.getBoundingClientRect()
    area.scrollLeft += hoja.left - marco.left + hoja.width * punto.x - punto.destinoX
    area.scrollTop += hoja.top - marco.top + hoja.height * punto.y - punto.destinoY
    ancla.current = null
  }, [zoom])

  const ajustar = (completa: boolean) => {
    const anchoDisponible = Math.max(1, medidas.ancho - 32)
    const altoDisponible = Math.max(1, medidas.alto - 32)
    ancla.current = null
    setZoom(completa ? Math.max(25, Math.min(100, altoDisponible / (anchoDisponible * proporcion) * 100)) : 100)
    if (areaRef.current) {
      areaRef.current.scrollLeft = 0
      areaRef.current.scrollTop = 0
    }
  }

  const anchoImagen = Math.max(1, medidas.ancho - 32) * zoom / 100

  return (
    <div className={estilos.visorImagen}>
      <div className={estilos.herramientas} role="group" aria-label="Zoom de la imagen">
        <div className={estilos.controlZoom}>
          <button type="button" aria-label="Reducir zoom" title="Reducir zoom (−)" disabled={zoom <= 25} onClick={() => cambiarZoom(zoom - 25)}>
            <Minus aria-hidden="true" size={18} />
          </button>
          <output aria-live="polite" aria-label="Nivel de zoom">{Math.round(zoom)}%</output>
          <button type="button" aria-label="Aumentar zoom" title="Aumentar zoom (+)" disabled={zoom >= 400} onClick={() => cambiarZoom(zoom + 25)}>
            <Plus aria-hidden="true" size={18} />
          </button>
        </div>
        <div className={estilos.ajustes}>
          <button type="button" aria-label="Ver imagen completa" title="Ver imagen completa" onClick={() => ajustar(true)}>
            <Maximize aria-hidden="true" size={16} /><span>Completa</span>
          </button>
          <button type="button" aria-label="Ajustar al ancho" title="Ajustar al ancho (0)" onClick={() => ajustar(false)}>
            <MoveHorizontal aria-hidden="true" size={16} /><span>Al ancho</span>
          </button>
        </div>
      </div>
      <div
        ref={areaRef}
        className={`${estilos.areaImagen} ${arrastrando ? estilos.arrastrando : ''}`}
        tabIndex={0}
        role="region"
        aria-label="Imagen de la factura; arrastra o usa las barras para desplazarla"
        onKeyDown={(evento) => {
          if (evento.key === '+' || evento.key === '=' || evento.key === '-') {
            evento.preventDefault()
            cambiarZoom(zoom + (evento.key === '-' ? -25 : 25))
          } else if (evento.key === '0') {
            evento.preventDefault()
            ajustar(false)
          }
        }}
        onPointerDown={(evento) => {
          if (evento.pointerType === 'touch' || evento.button !== 0 || !evento.isPrimary) return
          const area = evento.currentTarget
          arrastre.current = { x: evento.clientX, y: evento.clientY, izquierda: area.scrollLeft, arriba: area.scrollTop }
          area.setPointerCapture(evento.pointerId)
          setArrastrando(true)
        }}
        onPointerMove={(evento) => {
          if (!arrastre.current) return
          evento.currentTarget.scrollLeft = arrastre.current.izquierda - (evento.clientX - arrastre.current.x)
          evento.currentTarget.scrollTop = arrastre.current.arriba - (evento.clientY - arrastre.current.y)
        }}
        onPointerUp={(evento) => {
          if (evento.currentTarget.hasPointerCapture(evento.pointerId)) evento.currentTarget.releasePointerCapture(evento.pointerId)
          arrastre.current = null
          setArrastrando(false)
        }}
        onPointerCancel={() => { arrastre.current = null; setArrastrando(false) }}
        onLostPointerCapture={() => { arrastre.current = null; setArrastrando(false) }}
      >
        <div className={estilos.mesaImagen} style={{ width: medidas.ancho ? Math.max(medidas.ancho, anchoImagen + 32) : '100%' }}>
          <img ref={imagenRef} className={estilos.imagen} style={{ width: medidas.ancho ? anchoImagen : '100%' }} src={url}
            alt={`Factura cargada: ${nombre}`} draggable={false} onError={onError}
            onLoad={(evento) => setProporcion(evento.currentTarget.naturalHeight / evento.currentTarget.naturalWidth)} />
        </div>
      </div>
      <div className={estilos.ayudaImagen} aria-hidden="true">
        <span><Hand size={14} />Arrastra para mover</span>
        <span className={estilos.ayudaRueda}>Ctrl + rueda para ampliar</span>
      </div>
    </div>
  )
}

/**
 * El documento original, al lado de lo que se leyó de él (RF-27).
 *
 * Una imagen permite zoom y desplazamiento. Un PDF se muestra en un `<object>`: lo dibuja el visor
 * del propio navegador, sin traer una biblioteca de PDF al paquete (AGENTS §12). Si el
 * navegador no sabe mostrarlo, queda el enlace para abrirlo en otra pestaña.
 *
 * Incrustado se ve la hoja al ancho del recuadro, con la barra de herramientas del visor
 * (zoom, rotación, impresión) y sin miniaturas, que le quitan sitio a la factura.
 * «Ampliar» lo abre en otra pestaña.
 *
 * El archivo se pide al backend con la cookie de sesión: no está en ninguna ruta pública
 * (RNF-04, CP-18). Por eso son enlaces normales y no rutas de la aplicación. La URL la da
 * quien lo usa: la del borrador en revisión o la de la factura ya registrada (RF-38).
 */
export function VisorDocumento({
  archivo,
  url,
  urlDescarga,
}: {
  archivo: ArchivoFactura
  url: string
  urlDescarga: string
}) {
  const [falloImagen, setFalloImagen] = useState(false)
  const esImagen = archivo.tipo_mime.startsWith('image/')

  const respaldo = (texto: string, accion: string) => (
    <div className={estilos.respaldo}>
      <FileText aria-hidden="true" size={28} strokeWidth={1.5} />
      <p>{texto}</p>
      <a className={estilos.enlace} href={url} target="_blank" rel="noreferrer">
        <ExternalLink aria-hidden="true" size={16} />
        {accion}
      </a>
    </div>
  )

  return (
    <figure className={estilos.visor}>
      <div className={esImagen ? estilos.lamina : `${estilos.lamina} ${estilos.laminaPdf}`}>
        {esImagen ? (
          falloImagen ? (
            respaldo('No se pudo mostrar la imagen aquí.', 'Abrirla en otra pestaña')
          ) : (
            <ImagenDocumento
              key={url}
              url={url}
              nombre={archivo.nombre_original}
              onError={() => setFalloImagen(true)}
            />
          )
        ) : (
          <object
            className={estilos.pdf}
            data={`${url}${AL_ANCHO}`}
            type={archivo.tipo_mime}
            aria-label={`Factura ${archivo.nombre_original}`}
          >
            {respaldo('Tu navegador no muestra el PDF aquí.', 'Abrirlo en otra pestaña')}
          </object>
        )}
      </div>
      <figcaption className={estilos.pie}>
        <span className={estilos.identificacion}>
          <span className={estilos.nombre} title={archivo.nombre_original}>
            {archivo.nombre_original}
          </span>
          <span className={estilos.datos}>
            {nombreDeTipo(archivo.tipo_mime)} · {formatearTamano(archivo.tamano_bytes)}
          </span>
        </span>
        <span className={estilos.acciones}>
          <a className={estilos.enlace} href={url} target="_blank" rel="noreferrer">
            <ExternalLink aria-hidden="true" size={16} />
            Ampliar
          </a>
          <a className={estilos.enlace} href={urlDescarga}>
            <Download aria-hidden="true" size={16} />
            Descargar
          </a>
        </span>
      </figcaption>
    </figure>
  )
}
