import { describe, expect, it } from 'vitest'
import {
  consultaAuditoria,
  escribirFiltrosAuditoria,
  FILTROS_AUDITORIA_VACIOS,
  hayFiltrosAuditoria,
  leerFiltrosAuditoria,
} from './filtrosAuditoria'

const leer = (consulta: string) => leerFiltrosAuditoria(new URLSearchParams(consulta))

describe('Filtros del registro de auditoría en la URL', () => {
  it('sin parámetros, no hay filtros aplicados', () => {
    expect(leer('')).toEqual(FILTROS_AUDITORIA_VACIOS)
    expect(hayFiltrosAuditoria(leer(''))).toBe(false)
  })

  it('lee entidad, registro, acción, fechas, orden y página', () => {
    const filtros = leer(
      'entidad=producto&entidad_id=7&accion=SALIDA_REGISTRADA&desde=2026-12-01&hasta=2026-12-10&orden=fecha&pagina=2',
    )
    expect(filtros).toMatchObject({
      entidad: 'producto',
      entidadId: 7,
      accion: 'SALIDA_REGISTRADA',
      desde: '2026-12-01',
      hasta: '2026-12-10',
      orden: { campo: 'fecha', descendente: false },
      pagina: 2,
    })
    expect(hayFiltrosAuditoria(filtros)).toBe(true)
  })

  it('descarta una entidad, una acción o una fecha que la API no acepta', () => {
    const filtros = leer('entidad=contrasena&accion=PRODUCTO_BORRADO&desde=ayer&entidad_id=-3')
    expect(filtros).toMatchObject({ entidad: null, accion: null, desde: '', entidadId: null })
    expect(hayFiltrosAuditoria(filtros)).toBe(false)
  })

  it('lo que se lee de la URL se vuelve a escribir igual', () => {
    const consulta = 'busqueda=salida&entidad=producto&entidad_id=7&accion=SALIDA_REGISTRADA&orden=fecha&pagina=3'
    expect(escribirFiltrosAuditoria(leer(consulta)).toString()).toBe(new URLSearchParams(consulta).toString())
  })

  it('la página y el tamaño por omisión no ensucian la URL', () => {
    expect(escribirFiltrosAuditoria(FILTROS_AUDITORIA_VACIOS).toString()).toBe('')
  })

  it('los días elegidos viajan a la API como instantes del día local completo', () => {
    const consulta = consultaAuditoria(leer('desde=2026-12-01&hasta=2026-12-01'))
    const desde = new Date(consulta.desde!)
    const hasta = new Date(consulta.hasta!)
    // Rango semiabierto: el día elegido entra entero y dura exactamente 24 horas.
    expect(hasta.getTime() - desde.getTime()).toBe(24 * 60 * 60 * 1000)
    expect(desde.getHours()).toBe(0)
  })

  it('un filtro vacío no se envía a la API', () => {
    expect(consultaAuditoria(FILTROS_AUDITORIA_VACIOS)).toEqual({
      busqueda: undefined,
      entidad: undefined,
      entidad_id: undefined,
      accion: undefined,
      desde: undefined,
      hasta: undefined,
      orden: undefined,
      pagina: 1,
      por_pagina: 20,
    })
  })
})
