import { Link } from 'react-router'
import { FileText, PencilLine } from 'lucide-react'
import { formatearFechaSola } from '../../lib/fechas'
import type { CostoHistorico } from '../../types/inventario'
import estilos from './variaciones.module.css'

/**
 * De dónde salió el costo: la factura, si la compra tenía documento, o la entrada manual.
 * Es el enlace que permite verificar una variación extraña contra el papel (RF-43).
 */
export function OrigenCosto({ costo }: { costo: CostoHistorico }) {
  if (costo.factura) {
    const numero = costo.factura.numero_original ?? `Factura n.º ${costo.factura.id}`
    return (
      <Link to={`/facturas/${costo.factura.id}`} className={estilos.origen}>
        <FileText aria-hidden="true" size={14} />
        <span>
          {numero}
          {costo.factura.fecha && (
            <span className={estilos.tenue}> · {formatearFechaSola(costo.factura.fecha)}</span>
          )}
        </span>
      </Link>
    )
  }
  if (costo.entrada_id !== null) {
    return (
      <Link to={`/entradas/${costo.entrada_id}`} className={estilos.origen}>
        <PencilLine aria-hidden="true" size={14} />
        Entrada manual
      </Link>
    )
  }
  return <span className={estilos.tenue}>Sin origen registrado</span>
}
