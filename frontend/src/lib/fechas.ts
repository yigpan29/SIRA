// Fechas: se guardan en UTC (timestamptz) y se presentan en la zona local (AGENTS §9).

// Mes con letras: `dateStyle: 'medium'` en es-PA da "12/08/2026", que se lee como 12 de agosto.
const FECHA_HORA = new Intl.DateTimeFormat('es-PA', {
  day: 'numeric',
  month: 'short',
  year: 'numeric',
  hour: 'numeric',
  minute: '2-digit',
})
const FECHA = new Intl.DateTimeFormat('es-PA', { dateStyle: 'long' })

/** "8 dic 2026, 3:45 p. m." en la zona horaria del navegador. */
export function formatearFechaHora(iso: string): string {
  return FECHA_HORA.format(new Date(iso))
}

/** "8 de diciembre de 2026". */
export function formatearFecha(iso: string): string {
  return FECHA.format(new Date(iso))
}

/**
 * "5 de diciembre de 2026" para una fecha **sin hora** (`2026-12-05`), como la fecha
 * impresa en una factura.
 *
 * No se usa `new Date('2026-12-05')`: eso se interpreta como medianoche UTC y, al
 * presentarlo en una zona al oeste de Greenwich, la factura del 5 aparecería como del 4.
 * Una fecha sin hora no tiene zona: se construye en la zona local.
 */
export function formatearFechaSola(fecha: string): string {
  const [anio, mes, dia] = fecha.split('-').map(Number)
  if (!anio || !mes || !dia) return fecha
  return FECHA.format(new Date(anio, mes - 1, dia))
}
