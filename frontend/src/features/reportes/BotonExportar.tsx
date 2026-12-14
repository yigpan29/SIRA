import { useEffect, useId, useRef, useState } from 'react'
import { ChevronDown, Download, FileSpreadsheet, FileText } from 'lucide-react'
import { exportarReporte, type FormatoExportacion } from '../../api/panel'
import { Boton } from '../../components/ui/Boton'
import { useAvisos } from '../../components/ui/contextoAvisos'
import { consultaEntradasReporte, consultaFacturas, consultaInventario, consultaVariaciones, type FiltrosUrlReportes } from './filtrosReportes'
import estilos from './BotonExportar.module.css'

export function BotonExportar({ filtros }: { filtros: FiltrosUrlReportes }) {
  const [abierto, abrir] = useState(false)
  const [preparando, preparar] = useState<FormatoExportacion | null>(null)
  const contenedor = useRef<HTMLDivElement>(null)
  const peticion = useRef<AbortController | null>(null)
  const bloqueado = useRef(false)
  const id = useId()
  const { avisar } = useAvisos()

  useEffect(() => () => peticion.current?.abort(), [])
  useEffect(() => {
    if (!abierto) return
    const fuera = (evento: PointerEvent) => {
      if (evento.target instanceof Node && !contenedor.current?.contains(evento.target)) abrir(false)
    }
    const teclado = (evento: KeyboardEvent) => {
      if (evento.key === 'Escape') { abrir(false); contenedor.current?.querySelector<HTMLButtonElement>('button')?.focus() }
    }
    document.addEventListener('pointerdown', fuera)
    document.addEventListener('keydown', teclado)
    return () => {
      document.removeEventListener('pointerdown', fuera)
      document.removeEventListener('keydown', teclado)
    }
  }, [abierto])

  const exportar = async (formato: FormatoExportacion) => {
    if (bloqueado.current) return
    bloqueado.current = true
    abrir(false)
    preparar(formato)
    const controlador = new AbortController()
    peticion.current = controlador
    try {
      const tipo = filtros.tipo === 'variaciones' ? 'variaciones-costo' : filtros.tipo
      const parametros = filtros.tipo === 'inventario' ? consultaInventario(filtros)
        : filtros.tipo === 'entradas' ? consultaEntradasReporte(filtros)
        : filtros.tipo === 'facturas' ? consultaFacturas(filtros) : consultaVariaciones(filtros)
      const { archivo, nombre } = await exportarReporte(tipo, parametros, formato, controlador.signal)
      if (controlador.signal.aborted) return
      const url = URL.createObjectURL(archivo)
      const enlace = document.createElement('a')
      enlace.href = url
      enlace.download = nombre
      document.body.appendChild(enlace)
      enlace.click()
      enlace.remove()
      window.setTimeout(() => URL.revokeObjectURL(url), 1000)
      avisar({ tono: 'exito', mensaje: `Reporte ${formato === 'pdf' ? 'PDF' : 'Excel'} preparado para descargar.` })
    } catch (error) {
      if (!controlador.signal.aborted) avisar({ tono: 'error', mensaje: error instanceof Error ? error.message : 'No se pudo exportar el reporte. Intenta de nuevo.' })
    } finally {
      bloqueado.current = false
      if (!controlador.signal.aborted) { preparar(null); contenedor.current?.querySelector<HTMLButtonElement>('button')?.focus() }
    }
  }

  return <div ref={contenedor} className={estilos.contenedor} onBlur={evento => {
    if (!evento.currentTarget.contains(evento.relatedTarget)) abrir(false)
  }}>
    <Boton variante="primario" icono={<Download size={16} aria-hidden="true" />}
      aria-expanded={abierto} aria-controls={id} cargando={preparando !== null}
      onClick={() => abrir(v => !v)}>
      {preparando ? `Preparando ${preparando === 'pdf' ? 'PDF' : 'Excel'}…` : 'Exportar'}
      {!preparando && <ChevronDown size={14} aria-hidden="true" />}
    </Boton>
    {abierto && <div id={id} className={estilos.opciones} role="group" aria-label="Formatos de exportación">
      <p>Exportar reporte completo</p>
      <button type="button" onClick={() => void exportar('pdf')}>
        <FileText size={20} aria-hidden="true" /><span><strong>PDF</strong><small>Documento listo para compartir</small></span>
      </button>
      <button type="button" onClick={() => void exportar('xlsx')}>
        <FileSpreadsheet size={20} aria-hidden="true" /><span><strong>Excel</strong><small>Hoja de cálculo con formato</small></span>
      </button>
      <span className={estilos.alcance}>Incluye todos los registros con los filtros aplicados.</span>
    </div>}
    {preparando && <span className={estilos.estado} role="status">Generando el archivo completo…</span>}
  </div>
}
