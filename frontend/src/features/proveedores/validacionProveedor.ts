// Reglas del formulario de proveedores (RF-17), iguales a `schemas/proveedores.py`.
import type { Proveedor } from '../../types/inventario'

const PATRON_CORREO = /^[^@\s]+@[^@\s]+\.[^@\s]{2,}$/

export interface Valores {
  nombre_comercial: string
  ruc: string
  telefono: string
  correo: string
  direccion: string
}

export type Errores = Partial<Record<keyof Valores, string>>

export function valoresIniciales(proveedor: Proveedor | null): Valores {
  return {
    nombre_comercial: proveedor?.nombre_comercial ?? '',
    ruc: proveedor?.ruc ?? '',
    telefono: proveedor?.telefono ?? '',
    correo: proveedor?.correo ?? '',
    direccion: proveedor?.direccion ?? '',
  }
}

/** Mismas reglas que `schemas/proveedores.py`; el backend vuelve a validarlas (AGENTS §6). */
export function validarProveedor(valores: Valores): Errores {
  const errores: Errores = {}
  const nombre = valores.nombre_comercial.trim()
  if (!nombre) errores.nombre_comercial = 'Escribe el nombre comercial.'
  else if (nombre.length > 200) errores.nombre_comercial = 'Admite como máximo 200 caracteres.'
  if (valores.ruc.trim().length > 30) errores.ruc = 'Admite como máximo 30 caracteres.'
  if (valores.telefono.trim().length > 30) errores.telefono = 'Admite como máximo 30 caracteres.'
  const correo = valores.correo.trim()
  if (correo && !PATRON_CORREO.test(correo)) errores.correo = 'Escribe un correo válido, por ejemplo ventas@proveedor.com.'
  if (valores.direccion.trim().length > 500) errores.direccion = 'Admite como máximo 500 caracteres.'
  return errores
}
