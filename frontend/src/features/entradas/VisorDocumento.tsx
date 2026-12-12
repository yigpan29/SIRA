import { useState } from 'react'
import { Download, ExternalLink, FileText } from 'lucide-react'
import type { ArchivoFactura } from '../../types/entradas'
import { formatearTamano, nombreDeTipo } from './validacionArchivo'
import estilos from './VisorDocumento.module.css'

// Parámetros de apertura de PDF que entiende el visor del navegador.
const SOLO_LA_HOJA = '#toolbar=0&navpanes=0&view=FitH'

/**
 * El documento original, al lado de lo que se leyó de él (RF-27).
 *
 * Una imagen se muestra tal cual. Un PDF se muestra en un `<object>`: lo dibuja el visor
 * del propio navegador, sin traer una biblioteca de PDF al paquete (AGENTS §12). Si el
 * navegador no sabe mostrarlo, queda el enlace para abrirlo en otra pestaña.
 *
 * Incrustado se ve solo la hoja, al ancho del recuadro: sin barra de herramientas ni
 * miniaturas, que le quitan sitio a la factura. «Ampliar» abre el visor completo, con
 * zoom, rotación e impresión.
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
            <img
              className={estilos.imagen}
              src={url}
              alt={`Factura cargada: ${archivo.nombre_original}`}
              onError={() => setFalloImagen(true)}
            />
          )
        ) : (
          <object
            className={estilos.pdf}
            data={`${url}${SOLO_LA_HOJA}`}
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
