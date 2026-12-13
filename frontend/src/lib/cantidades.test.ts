import { describe, expect, it } from 'vitest'
import {
  aEscalado,
  conUnidad,
  desdeEscalado,
  errorCantidad,
  errorFactor,
  sumarEntero,
  esNegativa,
  formatearCantidad,
  formatearImporte,
  normalizarDecimal,
  restar,
  sinCerosSobrantes,
} from './cantidades'

describe('errorCantidad', () => {
  it('exige un valor', () => {
    expect(errorCantidad('')).toBe('Este dato es obligatorio.')
    expect(errorCantidad('   ')).toBe('Este dato es obligatorio.')
  })

  it('rechaza cantidades negativas', () => {
    expect(errorCantidad('-1')).toBe('No puede ser negativa.')
    expect(errorCantidad(' -0.5')).toBe('No puede ser negativa.')
  })

  it('rechaza letras y formatos que no son números', () => {
    expect(errorCantidad('abc')).toBe('Escribe un número, por ejemplo 12 o 12.5.')
    expect(errorCantidad('12a')).toBe('Escribe un número, por ejemplo 12 o 12.5.')
    expect(errorCantidad('1.2.3')).toBe('Escribe un número, por ejemplo 12 o 12.5.')
    expect(errorCantidad('.5')).toBe('Escribe un número, por ejemplo 12 o 12.5.')
  })

  it('rechaza más de 4 decimales o más de 10 cifras enteras (NUMERIC(14,4))', () => {
    expect(errorCantidad('1.23456')).toBe('Admite hasta 10 cifras enteras y 4 decimales.')
    expect(errorCantidad('12345678901')).toBe('Admite hasta 10 cifras enteras y 4 decimales.')
    expect(errorCantidad('1.2345')).toBeNull()
    expect(errorCantidad('1234567890')).toBeNull()
  })

  it('acepta espacios alrededor', () => {
    expect(errorCantidad(' 7 ')).toBeNull()
  })

  it('rechaza la coma: "1,250" copiado de la ficha (miles) no se registra como 1.25', () => {
    const mensaje = 'Usa punto para los decimales (12.5) y no escribas separador de miles.'
    expect(errorCantidad('1,250')).toBe(mensaje)
    expect(errorCantidad('12,5')).toBe(mensaje)
    expect(errorCantidad('1,000', { positiva: true })).toBe(mensaje)
  })

  it('con `positiva`, el cero no es válido; sin ella, sí', () => {
    expect(errorCantidad('0', { positiva: true })).toBe('Debe ser mayor que 0.')
    expect(errorCantidad('0.0000', { positiva: true })).toBe('Debe ser mayor que 0.')
    expect(errorCantidad('0.0001', { positiva: true })).toBeNull()
    expect(errorCantidad('0')).toBeNull()
  })
})

describe('errorFactor', () => {
  it('es opcional: vacío es válido', () => {
    expect(errorFactor('')).toBeNull()
    expect(errorFactor('  ')).toBeNull()
  })

  it('admite hasta 6 decimales (NUMERIC(14,6)) y rechaza la coma', () => {
    expect(errorFactor('12')).toBeNull()
    expect(errorFactor('0.123456')).toBeNull()
    expect(errorFactor('1,000')).toBe('Usa punto para los decimales (12.5) y no escribas separador de miles.')
    expect(errorFactor('0.1234567')).toBe('Escribe un número con hasta 6 decimales, por ejemplo 12 o 0.5.')
    expect(errorFactor('123456789')).toBe('Escribe un número con hasta 6 decimales, por ejemplo 12 o 0.5.')
    expect(errorFactor('doce')).toBe('Escribe un número con hasta 6 decimales, por ejemplo 12 o 0.5.')
    expect(errorFactor('-1')).toBe('Escribe un número con hasta 6 decimales, por ejemplo 12 o 0.5.')
  })

  it('debe ser mayor que 0', () => {
    expect(errorFactor('0')).toBe('Debe ser mayor que 0.')
    expect(errorFactor('0.000000')).toBe('Debe ser mayor que 0.')
    expect(errorFactor('0.000001')).toBeNull()
  })
})

describe('aEscalado y desdeEscalado', () => {
  it('convierten a enteros de 0,0001 y de vuelta sin pérdida', () => {
    expect(aEscalado('12.5')).toBe(125000n)
    expect(aEscalado('21.0000')).toBe(210000n)
    expect(aEscalado('0.0001')).toBe(1n)
    expect(aEscalado('-1.5000')).toBe(-15000n)
    expect(aEscalado('7')).toBe(70000n)
  })

  it.each(['0', '1', '12.5', '0.0001', '-1.5', '9999999999.9999', '-0.0005', '1250.25'])(
    'ida y vuelta de %s',
    (texto) => {
      expect(desdeEscalado(aEscalado(texto))).toBe(texto)
    },
  )

  it('desdeEscalado quita los ceros sobrantes', () => {
    expect(desdeEscalado(210000n)).toBe('21')
    expect(desdeEscalado(125000n)).toBe('12.5')
    expect(desdeEscalado(0n)).toBe('0')
    expect(desdeEscalado(-5n)).toBe('-0.0005')
  })
})

describe('restar', () => {
  it('es exacto con decimales que en coma flotante no lo son', () => {
    // 0.3 - 0.1 en coma flotante da 0.19999999999999998.
    expect(restar('0.3', '0.1')).toBe('0.2')
    expect(restar('0.3000', '0.1')).toBe('0.2')
  })

  it('resta cantidades del backend y escritas por la persona', () => {
    expect(restar('21', '1.5')).toBe('19.5')
    expect(restar('21.0000', ' 1.5 ')).toBe('19.5')
    expect(restar('21.0000', '21')).toBe('0')
  })

  it('da resultados negativos cuando el sustraendo es mayor', () => {
    expect(restar('1', '2.5')).toBe('-1.5')
    expect(restar('0.0001', '0.0002')).toBe('-0.0001')
    expect(esNegativa(restar('21', '25'))).toBe(true)
    expect(esNegativa(restar('21', '21'))).toBe(false)
  })
})

describe('formatearCantidad', () => {
  it('agrupa miles con coma y usa punto decimal (es-PA)', () => {
    expect(formatearCantidad('1250.5000')).toBe('1,250.5')
    expect(formatearCantidad('1234567.0000')).toBe('1,234,567')
    expect(formatearCantidad('999.0000')).toBe('999')
  })

  it('quita los ceros sobrantes', () => {
    expect(formatearCantidad('21.0000')).toBe('21')
    expect(formatearCantidad('0.1000')).toBe('0.1')
    expect(formatearCantidad('0.0000')).toBe('0')
  })

  it('muestra el signo menos tipográfico y, si se pide, el más', () => {
    expect(formatearCantidad('-1.5000')).toBe('−1.5')
    expect(formatearCantidad('-1500.0000')).toBe('−1,500')
    expect(formatearCantidad('21.0000', { conSigno: true })).toBe('+21')
    expect(formatearCantidad('-21.0000', { conSigno: true })).toBe('−21')
    // El cero no lleva signo.
    expect(formatearCantidad('0.0000', { conSigno: true })).toBe('0')
  })

  it('conUnidad añade la abreviatura', () => {
    expect(conUnidad('1250.5000', 'und')).toBe('1,250.5 und')
    expect(conUnidad('-1.5000', 'sco', { conSigno: true })).toBe('−1.5 sco')
  })
})

describe('formatearImporte', () => {
  it('muestra siempre 2 decimales en dólares', () => {
    expect(formatearImporte('12.5000')).toBe('$12.50')
    expect(formatearImporte('0.1234')).toBe('$0.12')
    expect(formatearImporte('1500.0000')).toBe('$1,500.00')
  })

  it.each([
    ['1.6833', '$1.68'],
    ['1.6850', '$1.69'],
    ['999.9999', '$1,000.00'],
    ['-1.6850', '-$1.69'],
    ['-0.0001', '$0.00'],
    ['9999999999.9999', '$10,000,000,000.00'],
  ])('redondea %s a %s con precisión decimal', (valor, esperado) => {
    expect(formatearImporte(valor)).toBe(esperado)
  })
})

describe('sinCerosSobrantes y normalizarDecimal', () => {
  it('quita los ceros de la escala fija del backend', () => {
    expect(sinCerosSobrantes('21.0000')).toBe('21')
    expect(sinCerosSobrantes('100.0000')).toBe('100')
    expect(sinCerosSobrantes('0.500000')).toBe('0.5')
  })

  it('conserva los 6 decimales significativos de un factor', () => {
    expect(sinCerosSobrantes('0.123456')).toBe('0.123456')
    expect(sinCerosSobrantes('12.000001')).toBe('12.000001')
  })

  it('no toca los ceros de un entero sin punto', () => {
    expect(sinCerosSobrantes('100')).toBe('100')
  })

  it('normalizarDecimal solo recorta (no convierte la coma)', () => {
    expect(normalizarDecimal(' 12.5 ')).toBe('12.5')
    expect(normalizarDecimal('1,250')).toBe('1,250')
    expect(normalizarDecimal('7')).toBe('7')
  })
})

describe('errorFactor con factores enteros', () => {
  it('rechaza los decimales: el factor cuenta piezas', () => {
    expect(errorFactor('1.5', { entera: true })).toBe('Escribe un número entero, por ejemplo 12.')
    expect(errorFactor('0.5', { entera: true })).toBe('Escribe un número entero, por ejemplo 12.')
  })

  it('admite el entero, el vacío y sigue rechazando el cero', () => {
    expect(errorFactor('12', { entera: true })).toBeNull()
    expect(errorFactor('', { entera: true })).toBeNull()
    expect(errorFactor('0', { entera: true })).toBe('Debe ser mayor que 0.')
  })

  it('sin la opción, los decimales siguen valiendo', () => {
    expect(errorFactor('0.5')).toBeNull()
  })
})

describe('sumarEntero', () => {
  it('suma y resta de uno en uno', () => {
    expect(sumarEntero('20', 1)).toBe('21')
    expect(sumarEntero('20', -1)).toBe('19')
  })

  it('conserva los decimales que ya tuviera la cantidad', () => {
    expect(sumarEntero('100.5', 1)).toBe('101.5')
    expect(sumarEntero('100.5', -1)).toBe('99.5')
  })

  it('no baja del suelo', () => {
    expect(sumarEntero('1', -1, { minimo: '1' })).toBe('1')
    expect(sumarEntero('1', -1)).toBe('0')
  })

  it('con el campo vacío parte de cero', () => {
    expect(sumarEntero('', 1, { minimo: '1' })).toBe('1')
  })
})

describe('errorCantidad con cantidades enteras', () => {
  it('rechaza los decimales: lo que entra al inventario se cuenta en piezas', () => {
    expect(errorCantidad('20.5', { entera: true })).toBe('Escribe un número entero, por ejemplo 12.')
    expect(errorCantidad('0.5', { entera: true })).toBe('Escribe un número entero, por ejemplo 12.')
  })

  it('mantiene los demás avisos', () => {
    expect(errorCantidad('20', { entera: true })).toBeNull()
    expect(errorCantidad('0', { positiva: true, entera: true })).toBe('Debe ser mayor que 0.')
    expect(errorCantidad('-3', { entera: true })).toBe('No puede ser negativa.')
    expect(errorCantidad('1,250', { entera: true })).toBe(
      'Usa punto para los decimales (12.5) y no escribas separador de miles.',
    )
  })

  it('sin la opción, los decimales siguen valiendo', () => {
    expect(errorCantidad('20.5')).toBeNull()
  })
})
