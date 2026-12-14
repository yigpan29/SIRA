// Datos de prueba del registro de auditoría (issue 09), con el mismo patrón que el resto:
// valores razonables y `cambios` para lo que cada prueba necesite.
import type { EventoAuditoria, EventoAuditoriaDetalle } from '../types/auditoria'

export function eventoAuditoria(cambios: Partial<EventoAuditoria> = {}): EventoAuditoria {
  return {
    id: 1,
    fecha: '2026-12-10T15:45:00Z',
    actor: 'admin',
    accion: 'SALIDA_REGISTRADA',
    entidad: 'producto',
    entidad_id: 7,
    etiqueta_entidad: 'Cemento gris 42.5 kg',
    campos_cambiados: 1,
    ...cambios,
  }
}

export function eventoDetalle(cambios: Partial<EventoAuditoriaDetalle> = {}): EventoAuditoriaDetalle {
  return {
    ...eventoAuditoria(),
    cambios: [
      { campo: 'existencias', anterior: '25.5000', posterior: '20.0000', cambio: true },
      { campo: 'tipo', anterior: null, posterior: 'SALIDA', cambio: false },
      { campo: 'motivo', anterior: null, posterior: 'Consumo en obra', cambio: false },
    ],
    ...cambios,
  }
}
