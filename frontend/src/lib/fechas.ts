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
