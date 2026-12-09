import { describe, expect, it } from 'vitest'
import { formatearTamano, MAXIMO_MB, nombreDeTipo, validarArchivo } from './validacionArchivo'

function archivo(nombre: string, tipo: string, bytes: number): File {
  // Un File con el tamaño pedido sin reservar memoria: se parchea `size`.
  const resultado = new File([''], nombre, { type: tipo })
  Object.defineProperty(resultado, 'size', { value: bytes })
  return resultado
}

const UN_MB = 1024 * 1024

describe('validarArchivo: primera capa de la validación de la factura (RF-19)', () => {
  it('acepta PDF, JPEG y PNG dentro del límite', () => {
    expect(validarArchivo(archivo('factura.pdf', 'application/pdf', UN_MB))).toBeNull()
    expect(validarArchivo(archivo('foto.jpg', 'image/jpeg', 3 * UN_MB))).toBeNull()
    expect(validarArchivo(archivo('foto.JPEG', 'image/jpeg', UN_MB))).toBeNull()
    expect(validarArchivo(archivo('escaneo.png', 'image/png', 19 * UN_MB))).toBeNull()
  })

  it('acepta un archivo sin tipo declarado si la extensión es de las admitidas', () => {
    // Al arrastrar desde algunos gestores de archivos, el navegador no asigna tipo.
    expect(validarArchivo(archivo('factura.pdf', '', UN_MB))).toBeNull()
  })

  it('rechaza otros formatos y lo dice con el nombre del archivo', () => {
    const motivo = validarArchivo(archivo('hoja.xlsx', 'application/vnd.ms-excel', UN_MB))
    expect(motivo).toBe('«hoja.xlsx» no es una factura en PDF, JPEG o PNG.')
    expect(validarArchivo(archivo('nota.txt', 'text/plain', 10))).not.toBeNull()
    expect(validarArchivo(archivo('sin-extension', '', 10))).not.toBeNull()
  })

  it('rechaza una extensión admitida con un tipo que no lo es', () => {
    // Un .pdf que el navegador declara como otra cosa: el backend lo rechazaría igual.
    expect(validarArchivo(archivo('factura.pdf', 'application/zip', UN_MB))).not.toBeNull()
  })

  it('rechaza un archivo vacío', () => {
    expect(validarArchivo(archivo('factura.pdf', 'application/pdf', 0))).toBe('«factura.pdf» está vacío.')
  })

  it('rechaza lo que pasa del límite y dice cuánto mide y cuál es el límite', () => {
    const motivo = validarArchivo(archivo('escaneo.png', 'image/png', 21 * UN_MB))
    expect(motivo).toBe(`«escaneo.png» mide 21 MB y el límite es ${MAXIMO_MB} MB.`)
  })

  it('acepta justo el límite', () => {
    expect(validarArchivo(archivo('factura.pdf', 'application/pdf', MAXIMO_MB * UN_MB))).toBeNull()
  })
})

describe('formatearTamano y nombreDeTipo', () => {
  it('escribe el tamaño en la unidad que se lee de un vistazo', () => {
    expect(formatearTamano(512)).toBe('512 B')
    expect(formatearTamano(2048)).toBe('2 kB')
    expect(formatearTamano(1_572_864)).toBe('1.5 MB')
  })

  it('nombra el formato en términos de la persona, no en MIME', () => {
    expect(nombreDeTipo('application/pdf')).toBe('PDF')
    expect(nombreDeTipo('image/jpeg')).toBe('JPEG')
    expect(nombreDeTipo('image/png')).toBe('PNG')
    expect(nombreDeTipo('image/webp')).toBe('documento')
  })
})
