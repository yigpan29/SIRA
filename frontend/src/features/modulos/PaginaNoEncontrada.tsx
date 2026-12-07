import { MapPinOff } from 'lucide-react'
import { EncabezadoPagina } from '../../components/ui/EncabezadoPagina'
import { EnlaceBoton } from '../../components/ui/EnlaceBoton'
import { EstadoVacio } from '../../components/ui/EstadoVacio'
import { Tarjeta } from '../../components/ui/Tarjeta'
import { useTituloDocumento } from '../../hooks/useTituloDocumento'
import { RUTA_INICIO } from '../../routes/modulos'

export function PaginaNoEncontrada() {
  useTituloDocumento('Página no encontrada')
  return (
    <>
      <EncabezadoPagina titulo="Página no encontrada" />
      <Tarjeta>
        <EstadoVacio
          icono={<MapPinOff size={24} strokeWidth={1.75} />}
          titulo="Esta dirección no corresponde a ningún módulo"
          descripcion="Revisa la dirección o elige un módulo en el menú lateral."
          accion={
            <EnlaceBoton to={RUTA_INICIO} variante="primario">
              Ir al dashboard
            </EnlaceBoton>
          }
        />
      </Tarjeta>
    </>
  )
}
