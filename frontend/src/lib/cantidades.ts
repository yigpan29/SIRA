// Cantidades decimales sin coma flotante (RN-18).
//
// El backend envía y recibe cantidades como texto ("21.0000"). Para validar lo que escribe
// la persona y previsualizar existencias resultantes (PRD §7.2) se opera con enteros
// BigInt escalados a 4 decimales, la escala de NUMERIC(14,4). Nunca con `Number`.

const ESCALA_CANTIDAD = 4
const FACTOR = 10n ** BigInt(ESCALA_CANTIDAD)

/** Hasta 10 cifras enteras y 4 decimales, como NUMERIC(14,4). Solo punto decimal. */
const PATRON_CANTIDAD = /^\d{1,10}(\.\d{1,4})?$/
/** Factor de conversión, NUMERIC(14,6): hasta 8 cifras enteras y 6 decimales. */
const PATRON_FACTOR = /^\d{1,8}(\.\d{1,6})?$/

/**
 * La interfaz muestra la coma como separador de miles ("1,250.5"). Aceptarla como decimal
 * haría que "1,250" copiado de la ficha se registrara como 1.25, así que se rechaza.
 */
const MENSAJE_COMA = 'Usa punto para los decimales (12.5) y no escribas separador de miles.'

/** Quita los espacios de los extremos. */
export function normalizarDecimal(texto: string): string {
  return texto.trim()
}

/** Cantidad escrita por la persona → error en español, o null si es válida. */
export function errorCantidad(texto: string, { positiva = false } = {}): string | null {
  const valor = texto.trim()
  if (valor === '') return 'Este dato es obligatorio.'
  if (valor.startsWith('-')) return 'No puede ser negativa.'
  if (valor.includes(',')) return MENSAJE_COMA
  if (!PATRON_CANTIDAD.test(valor)) {
    return /^\d+(\.\d+)?$/.test(valor)
      ? 'Admite hasta 10 cifras enteras y 4 decimales.'
      : 'Escribe un número, por ejemplo 12 o 12.5.'
  }
  if (positiva && aEscalado(valor) === 0n) return 'Debe ser mayor que 0.'
  return null
}

/** Factor de conversión (opcional en el formulario): null si es válido o está vacío. */
export function errorFactor(texto: string): string | null {
  const valor = texto.trim()
  if (valor === '') return null
  if (valor.includes(',')) return MENSAJE_COMA
  if (!PATRON_FACTOR.test(valor)) return 'Escribe un número con hasta 6 decimales, por ejemplo 12 o 0.5.'
  if (/^[0.]+$/.test(valor)) return 'Debe ser mayor que 0.'
  return null
}

/** "12.5" → 125000n (unidades de 0,0001). Acepta signo negativo (cantidades del libro mayor). */
export function aEscalado(texto: string): bigint {
  const valor = normalizarDecimal(texto)
  const negativo = valor.startsWith('-')
  const [entera, decimales = ''] = valor.replace(/^[-+]/, '').split('.')
  const escalado =
    BigInt(entera || '0') * FACTOR + BigInt((decimales + '0'.repeat(ESCALA_CANTIDAD)).slice(0, ESCALA_CANTIDAD))
  return negativo ? -escalado : escalado
}

/** 125000n → "12.5" (sin ceros sobrantes). */
export function desdeEscalado(valor: bigint): string {
  const negativo = valor < 0n
  const absoluto = negativo ? -valor : valor
  const entera = absoluto / FACTOR
  const decimales = (absoluto % FACTOR).toString().padStart(ESCALA_CANTIDAD, '0').replace(/0+$/, '')
  return `${negativo ? '-' : ''}${entera}${decimales ? `.${decimales}` : ''}`
}

/** "21.0000" → "21", "0.500000" → "0.5": para poner un valor del backend en un campo editable. */
export function sinCerosSobrantes(texto: string): string {
  return texto.includes('.') ? texto.replace(/0+$/, '').replace(/\.$/, '') : texto
}

/** a − b con decimales exactos: "21" − "1.5" = "19.5". */
export function restar(a: string, b: string): string {
  return desdeEscalado(aEscalado(a) - aEscalado(b))
}

export function esNegativa(texto: string): boolean {
  return aEscalado(texto) < 0n
}

/**
 * Presentación en la interfaz: separador de miles y sin ceros sobrantes ("1,250.5").
 * Panamá usa punto decimal y coma de miles (es-PA). Se formatea el texto, sin pasar por Number.
 */
export function formatearCantidad(texto: string, { conSigno = false } = {}): string {
  const valor = desdeEscalado(aEscalado(texto))
  const negativo = valor.startsWith('-')
  const [entera, decimales] = valor.replace('-', '').split('.')
  const miles = entera.replace(/\B(?=(\d{3})+(?!\d))/g, ',')
  const signo = negativo ? '−' : conSigno && valor !== '0' ? '+' : ''
  return `${signo}${miles}${decimales ? `.${decimales}` : ''}`
}

/** Cantidad con su unidad: "20 und". */
export function conUnidad(texto: string, abreviatura: string, opciones?: { conSigno?: boolean }): string {
  return `${formatearCantidad(texto, opciones)} ${abreviatura}`
}

/**
 * Costo unitario en la moneda operativa USD/PAB (RN-20), con al menos 2 decimales y hasta
 * los 4 de la columna: "12.50 USD", "0.1234 USD".
 */
export function formatearCosto(texto: string): string {
  return formatearImporte(texto, 'USD')
}

/**
 * Importe en la moneda que indica el documento. Una factura en otra moneda conserva la
 * suya: SIRA no convierte nada sin una tasa validada (RN-20). Sin moneda legible se
 * muestra la cifra sola, para no afirmar una que no está en la factura.
 */
export function formatearImporte(texto: string, moneda: string | null): string {
  const valor = desdeEscalado(aEscalado(texto))
  const [entera, decimales = ''] = valor.split('.')
  const miles = entera.replace(/\B(?=(\d{3})+(?!\d))/g, ',')
  const cifra = `${miles}.${decimales.padEnd(2, '0')}`
  return moneda ? `${cifra} ${moneda}` : cifra
}
