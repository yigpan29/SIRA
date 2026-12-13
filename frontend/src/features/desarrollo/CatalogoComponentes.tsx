/**
 * Catálogo de componentes — SOLO EN DESARROLLO (`npm run dev`).
 * Permite revisar visualmente los componentes reutilizables antes de que los usen los
 * módulos reales. No está en el menú y no se incluye en la compilación de producción
 * (ver RutasApp). Los datos de esta página son de demostración y nunca llegan a la app.
 */
import { useState } from 'react'
import { CircleAlert, CircleCheck, PackageOpen, Plus, RefreshCw, TriangleAlert } from 'lucide-react'
import { Alerta } from '../../components/ui/Alerta'
import { BarraFiltros } from '../../components/ui/BarraFiltros'
import { Boton } from '../../components/ui/Boton'
import { BotonIcono } from '../../components/ui/BotonIcono'
import { Campana } from '../../components/ui/Campana'
import { AreaTexto, Campo, EntradaTexto, Selector } from '../../components/ui/Campo'
import { DialogoConfirmacion } from '../../components/ui/DialogoConfirmacion'
import { EncabezadoPagina } from '../../components/ui/EncabezadoPagina'
import { EstadoVacio } from '../../components/ui/EstadoVacio'
import { IndicadorCarga } from '../../components/ui/IndicadorCarga'
import { Insignia } from '../../components/ui/Insignia'
import { Modal } from '../../components/ui/Modal'
import { Paginacion } from '../../components/ui/Paginacion'
import { Tabla, type ColumnaTabla } from '../../components/ui/Tabla'
import { Tarjeta } from '../../components/ui/Tarjeta'
import { useAvisos } from '../../components/ui/contextoAvisos'
import { useTituloDocumento } from '../../hooks/useTituloDocumento'
import type { Alertas } from '../../types/alertas'
import estilos from './CatalogoComponentes.module.css'

interface FilaDemo {
  codigo: string
  nombre: string
  existencias: string
  reorden: string
  estado: 'critico' | 'advertencia' | 'exito'
}

const FILAS_DEMO: FilaDemo[] = [
  { codigo: 'DEMO-01', nombre: 'Producto de demostración A', existencias: '0,00', reorden: '20,00', estado: 'critico' },
  { codigo: 'DEMO-02', nombre: 'Producto de demostración B', existencias: '15,00', reorden: '20,00', estado: 'advertencia' },
  { codigo: 'DEMO-03', nombre: 'Producto de demostración C', existencias: '65,00', reorden: '20,00', estado: 'exito' },
]

const UNIDAD_DEMO = { id: 1, nombre: 'unidad', abreviatura: 'und', activo: true }

const ALERTAS_DEMO: Alertas = {
  total: 2,
  criticas: 1,
  advertencias: 1,
  alertas: [
    {
      producto_id: 1,
      codigo_interno: 'DEMO-01',
      nombre: 'Producto de demostración A',
      unidad_base: UNIDAD_DEMO,
      existencias: '0.0000',
      punto_reorden: '20.0000',
      faltante: '20.0000',
      estado: 'AGOTADO',
      nivel: 'CRITICA',
    },
    {
      producto_id: 2,
      codigo_interno: 'DEMO-02',
      nombre: 'Producto de demostración B',
      unidad_base: UNIDAD_DEMO,
      existencias: '15.0000',
      punto_reorden: '20.0000',
      faltante: '5.0000',
      estado: 'REABASTECER',
      nivel: 'ADVERTENCIA',
    },
  ],
}

const COLUMNAS: ColumnaTabla<FilaDemo>[] = [
  { clave: 'codigo', encabezado: 'Código', celda: (f) => f.codigo },
  { clave: 'nombre', encabezado: 'Nombre', celda: (f) => f.nombre },
  { clave: 'existencias', encabezado: 'Existencias', celda: (f) => f.existencias, alineacion: 'fin' },
  { clave: 'reorden', encabezado: 'Punto de reorden', celda: (f) => f.reorden, alineacion: 'fin' },
  {
    clave: 'estado',
    encabezado: 'Estado',
    celda: (f) =>
      f.estado === 'critico' ? (
        <Insignia tono="critico" icono={<CircleAlert />}>Agotado</Insignia>
      ) : f.estado === 'advertencia' ? (
        <Insignia tono="advertencia" icono={<TriangleAlert />}>Reabastecer</Insignia>
      ) : (
        <Insignia tono="exito" icono={<CircleCheck />}>Disponible</Insignia>
      ),
  },
]

type EstadoTabla = 'datos' | 'cargando' | 'vacio' | 'error'

const ESTADOS_TABLA: { estado: EstadoTabla; etiqueta: string }[] = [
  { estado: 'datos', etiqueta: 'Con datos' },
  { estado: 'cargando', etiqueta: 'Cargando' },
  { estado: 'vacio', etiqueta: 'Vacía' },
  { estado: 'error', etiqueta: 'Con error' },
]

export default function CatalogoComponentes() {
  useTituloDocumento('Catálogo de componentes')
  const { avisar } = useAvisos()
  const [modal, setModal] = useState(false)
  const [confirmar, setConfirmar] = useState(false)
  const [pagina, setPagina] = useState(1)
  const [estadoTabla, setEstadoTabla] = useState<EstadoTabla>('datos')

  return (
    <>
      <EncabezadoPagina
        titulo="Catálogo de componentes"
        descripcion="Solo en desarrollo. Datos de demostración para revisar los componentes."
        acciones={<Boton variante="primario" icono={<Plus aria-hidden="true" />}>Acción primaria</Boton>}
      />

      <div className={estilos.rejilla}>
        <Tarjeta titulo="Botones e insignias" descripcion="Variantes de acción y estados con icono y texto.">
          <div className={estilos.pila}>
            <div className={estilos.fila}>
              <Boton variante="primario">Guardar cambios</Boton>
              <Boton variante="secundario">Cancelar</Boton>
              <Boton variante="peligro">Desactivar producto</Boton>
              <Boton variante="sutil">Ver detalle</Boton>
            </div>
            <div className={estilos.fila}>
              <Boton variante="primario" cargando>
                Guardando
              </Boton>
              <Boton disabled>No disponible</Boton>
              <BotonIcono etiqueta="Actualizar listado" icono={<RefreshCw aria-hidden="true" />} />
              <Campana alertas={ALERTAS_DEMO} />
            </div>
            <div className={estilos.fila}>
              <Insignia>Inactivo</Insignia>
              <Insignia tono="info">Borrador</Insignia>
              <Insignia tono="exito" icono={<CircleCheck />}>
                Disponible
              </Insignia>
              <Insignia tono="advertencia" icono={<TriangleAlert />}>
                Reabastecer
              </Insignia>
              <Insignia tono="critico" icono={<CircleAlert />}>
                Agotado
              </Insignia>
              <IndicadorCarga texto="Cargando productos…" />
            </div>
          </div>
        </Tarjeta>

        <Tarjeta
          titulo="Mensajes"
          descripcion="Mensajes en línea, avisos temporales y diálogos."
          pie={
            <>
              <span>Los avisos de error permanecen hasta cerrarlos.</span>
              <div className={estilos.fila}>
                <Boton onClick={() => avisar({ tono: 'exito', mensaje: 'Producto guardado' })}>Aviso de éxito</Boton>
                <Boton
                  onClick={() =>
                    avisar({ tono: 'error', mensaje: 'No se pudo guardar el producto', detalle: 'Revisa tu conexión y vuelve a intentarlo.' })
                  }
                >
                  Aviso de error
                </Boton>
                <Boton onClick={() => setModal(true)}>Abrir modal</Boton>
                <Boton variante="peligro" onClick={() => setConfirmar(true)}>
                  Confirmación
                </Boton>
              </div>
            </>
          }
        >
          <div className={estilos.pila}>
            <Alerta tono="error" titulo="No se pudo guardar el producto" accion={<Boton>Reintentar</Boton>}>
              El código interno ya está en uso por otro producto.
            </Alerta>
            <Alerta tono="advertencia" titulo="Los totales no cuadran">
              Revisa los importes antes de confirmar.
            </Alerta>
            <Alerta tono="info" titulo="Los datos extraídos requieren revisión" />
            <Alerta tono="exito" titulo="Entrada confirmada" />
          </div>
        </Tarjeta>
      </div>

      <section className={estilos.seccion} aria-labelledby="cat-tabla">
        <div className={estilos.cabeceraSeccion}>
          <h2 id="cat-tabla">Filtros, tabla y paginación</h2>
          <div className={estilos.fila} role="group" aria-label="Estado de la tabla de demostración">
            {ESTADOS_TABLA.map(({ estado, etiqueta }) => (
              <Boton
                key={estado}
                variante={estadoTabla === estado ? 'primario' : 'secundario'}
                aria-pressed={estadoTabla === estado}
                onClick={() => setEstadoTabla(estado)}
              >
                {etiqueta}
              </Boton>
            ))}
          </div>
        </div>
        <BarraFiltros alAplicar={() => avisar({ tono: 'info', mensaje: 'Filtros aplicados' })} alLimpiar={() => undefined}>
          <Campo etiqueta="Buscar" opcional>
            <EntradaTexto type="search" placeholder="Nombre o código" />
          </Campo>
          <Campo etiqueta="Estado de existencias" opcional>
            <Selector
              opciones={[
                { valor: '', etiqueta: 'Todos' },
                { valor: 'agotado', etiqueta: 'Agotado' },
                { valor: 'reabastecer', etiqueta: 'Reabastecer' },
              ]}
            />
          </Campo>
        </BarraFiltros>
        <Tabla
          titulo="Productos de demostración"
          columnas={COLUMNAS}
          filas={estadoTabla === 'datos' ? FILAS_DEMO : []}
          claveFila={(f) => f.codigo}
          cargando={estadoTabla === 'cargando'}
          error={estadoTabla === 'error' ? 'No se pudieron cargar los productos.' : null}
          alReintentar={() => setEstadoTabla('datos')}
          vacio={{ titulo: 'No hay productos que coincidan', descripcion: 'Cambia los filtros o registra un producto nuevo.' }}
        />
        <Paginacion pagina={pagina} totalPaginas={4} alCambiar={setPagina} />
      </section>

      <div className={estilos.rejilla}>
        <Tarjeta
          titulo="Formulario"
          descripcion="Etiqueta, ayuda, error y marca de opcional."
          pie={
            <>
              <span>Los campos sin marca son obligatorios.</span>
              <Boton variante="primario">Guardar producto</Boton>
            </>
          }
        >
          <div className={estilos.formulario}>
            <Campo etiqueta="Código interno" ayuda="Debe ser único en el catálogo.">
              <EntradaTexto defaultValue="DEMO-01" />
            </Campo>
            <Campo etiqueta="Nombre" error="El nombre es obligatorio.">
              <EntradaTexto />
            </Campo>
            <Campo etiqueta="Descripción" opcional>
              <AreaTexto rows={3} />
            </Campo>
          </div>
        </Tarjeta>

        <Tarjeta titulo="Estado vacío" descripcion="Explica la ausencia de contenido y ofrece el siguiente paso.">
          <EstadoVacio
            icono={<PackageOpen />}
            titulo="Todavía no hay productos"
            descripcion="Registra el primer producto para empezar a controlar sus existencias."
            accion={<Boton variante="primario">Registrar producto</Boton>}
          />
        </Tarjeta>
      </div>

      <Modal
        abierto={modal}
        alCerrar={() => setModal(false)}
        titulo="Registrar proveedor"
        descripcion="Modal de demostración con un formulario breve."
        pie={
          <>
            <Boton onClick={() => setModal(false)}>Cancelar</Boton>
            <Boton variante="primario" onClick={() => setModal(false)}>Guardar proveedor</Boton>
          </>
        }
      >
        <Campo etiqueta="Nombre comercial">
          <EntradaTexto />
        </Campo>
      </Modal>

      <DialogoConfirmacion
        abierto={confirmar}
        titulo="¿Desactivar este producto?"
        descripcion="Dejará de aparecer en nuevas entradas. Su historial se conserva y puedes reactivarlo después."
        textoConfirmar="Desactivar producto"
        tono="peligro"
        alConfirmar={async () => {
          await new Promise((resolver) => setTimeout(resolver, 2000))
          setConfirmar(false)
          avisar({ tono: 'exito', mensaje: 'Producto desactivado' })
        }}
        alCancelar={() => setConfirmar(false)}
      />
    </>
  )
}
