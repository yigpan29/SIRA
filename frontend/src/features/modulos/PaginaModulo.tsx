import { Construction } from 'lucide-react'
import { EncabezadoPagina } from '../../components/ui/EncabezadoPagina'
import { EstadoVacio } from '../../components/ui/EstadoVacio'
import { Tarjeta } from '../../components/ui/Tarjeta'
import { useTituloDocumento } from '../../hooks/useTituloDocumento'
import type { Modulo } from '../../routes/modulos'

/**
 * Página de un módulo cuya funcionalidad aún no se implementa. Explica qué podrá
 * hacerse allí, sin datos de ejemplo (AGENTS §1.3). Cada issue la reemplaza por la
 * página real del módulo en `features/<modulo>/`.
 */
export function PaginaModulo({ modulo }: { modulo: Modulo }) {
  useTituloDocumento(modulo.titulo)
  const Icono = modulo.icono
  return (
    <>
      <EncabezadoPagina
        titulo={modulo.titulo}
        descripcion={modulo.descripcion}
        icono={<Icono strokeWidth={1.75} />}
      />
      <Tarjeta>
        <EstadoVacio
          icono={<Construction size={24} strokeWidth={1.75} />}
          titulo="Este módulo todavía no está disponible"
          descripcion={modulo.proposito}
        />
      </Tarjeta>
    </>
  )
}
