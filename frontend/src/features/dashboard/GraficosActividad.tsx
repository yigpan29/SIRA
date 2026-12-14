import { useState } from 'react'
import { Link } from 'react-router'
import { contarEntradasPorEstado } from '../../api/entradas'
import { Boton } from '../../components/ui/Boton'
import { Tarjeta } from '../../components/ui/Tarjeta'
import { useConsulta } from '../../hooks/useConsulta'
import type { EstadoEntrada } from '../../types/entradas'
import { DatoGrafico } from './DatoGrafico'
import estilos from './GraficosActividad.module.css'

const ESTADOS: Record<EstadoEntrada, string> = {
  BORRADOR: 'Borrador', PROCESANDO: 'Procesando', PENDIENTE_REVISION: 'Pendiente de revisión',
  CONFIRMADA: 'Confirmada', CANCELADA: 'Cancelada', REVERTIDA: 'Revertida',
}

/** Registros de entrada por estado (RF-04). Solo las confirmadas movieron existencias. */
export function GraficoEntradas({ version }: { version: number }) {
  const consulta = useConsulta(contarEntradasPorEstado, [version])
  const [vista, cambiarVista] = useState('todos')
  const datos = consulta.datos
  const filas = datos?.filter(f => vista === 'todos' || ['BORRADOR', 'PROCESANDO', 'PENDIENTE_REVISION'].includes(f.estado)) ?? []
  const maximo = Math.max(1, ...filas.map(f => f.total))
  return <Tarjeta titulo="Entradas de inventario"
    acciones={<select aria-label="Filtrar entradas del gráfico" value={vista} onChange={e => cambiarVista(e.target.value)} className={estilos.selector}>
      <option value="todos">Todos los estados</option><option value="pendientes">Por completar</option>
    </select>}>
    {consulta.cargando ? <p className={estilos.vacio} role="status">Cargando entradas…</p> : consulta.error ?
      <div role="alert"><p>{consulta.error}</p><Boton onClick={consulta.recargar}>Reintentar entradas</Boton></div> :
      !filas.some(f => f.total > 0) ? <p className={estilos.vacio}>No hay entradas en estos estados. <Link to="/entradas">Ir a Entradas</Link>.</p> :
      <div className={estilos.barras}>
        {filas.map(f => <DatoGrafico key={f.estado} texto={`${ESTADOS[f.estado]}: ${f.total} entradas`} className={estilos.filaEntrada}>
          <span>{f.estado === 'CONFIRMADA' || f.estado === 'BORRADOR' || f.estado === 'PENDIENTE_REVISION'
            ? <Link to={f.estado === 'CONFIRMADA' ? '/entradas?estado=historial' : f.estado === 'BORRADOR' ? '/entradas?estado=sin_procesar' : '/entradas'}>{ESTADOS[f.estado]}</Link>
            : ESTADOS[f.estado]}</span><span className={estilos.pista}>
            <span className={estilos.barraEntrada} data-estado={f.estado} style={{ width: `${f.total / maximo * 100}%` }} />
          </span><strong>{f.total}</strong>
        </DatoGrafico>)}
      </div>}
  </Tarjeta>
}
