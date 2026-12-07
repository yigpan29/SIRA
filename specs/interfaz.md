# Interfaz y navegación — SIRA

Estado: implementado en la **issue 02**. Diseño elaborado con la skill `frontend-design` y aprobado por la dirección del proyecto (2026-12-07). Base: PRD §11 y RNF-09.

## Tema, público y tarea principal

- **Tema:** recepción de mercancía en un negocio de materiales de construcción o ferretería (los ejemplos del PRD son cemento y arena; RUC; USD/PAB).
- **Público:** una persona que registra facturas de proveedores, consulta existencias y decide qué reabastecer. Trabaja sobre todo en escritorio y a veces en una tableta junto a la mercancía.
- **Tarea principal:** registrar entradas sin errores y ver de inmediato qué falta. La interfaz debe ser una herramienta de trabajo rápida de leer, no un sitio de marketing.

## Dirección visual: "albarán de almacén"

Viene del mundo físico del usuario: el **papel del albarán y su copia en azul calco**, el **gris del cemento** del almacén, el **amarillo de la cinta de señalización** del suelo y el **rojo de los sellos** de "agotado". La tipografía viene de la **rotulación industrial DIN** de estanterías y señales.

### Color

| Token | Hex | Uso |
|---|---|---|
| `--cemento` | `#E3E6E2` | Fondo de la aplicación y del menú lateral (el suelo del almacén) |
| `--papel` | `#FBFBF8` | La hoja de trabajo: el área principal donde vive el contenido |
| `--grafito` | `#22272B` | Texto principal, contornos de foco |
| `--azul-calco` | `#2B4C9B` | Acciones primarias, enlaces, elemento activo |
| `--amarillo-senal` | `#F5C400` | Anillo de foco (cinta de seguridad) y advertencia (REABASTECER) |
| `--rojo-sello` | `#B83220` | Errores, acciones destructivas, estado crítico (AGOTADO), contador de la campana |

Complementarios: `--grafito-suave #5B646B` (texto secundario, contraste 5,8:1 sobre papel y 4,8:1 sobre cemento), `--linea #C9CEC8` (separadores), `--verde-conforme #2E7240` (confirmaciones, DISPONIBLE). Ningún estado depende solo del color: siempre lleva texto e icono (PRD §11).

### Tipografía

- **Rótulos, cifras y navegación:** Bahnschrift, la DIN variable incluida en Windows, con ejes de peso y ancho. Respaldos: `"DIN Alternate"` en macOS, luego `system-ui`. No requiere dependencias ni descargas (la dirección no aprobó empaquetar fuentes).
- **Texto corrido y formularios:** `"Segoe UI", system-ui, sans-serif`.
- **Escala** (razón ≈1,25, base 16 px): 13 · 14 · 16 · 20 · 25 · 32 · 40 px. El título de página usa 32–40 px en Bahnschrift Bold. Las tablas (encabezados y celdas) usan Bahnschrift SemiCondensed (`font-stretch: 87.5%`); las columnas numéricas añaden `font-variant-numeric: tabular-nums` para alinear existencias y costos.
- Todo en minúscula de oración. Sin etiquetas en mayúsculas espaciadas ni "eyebrows" encima de los títulos.

### Disposición

```text
Escritorio (≥ 960 px)
┌─ cemento ──────────────┬─────────────────────────────────────────────┐
│ SIRA                   │                               [campana]     │
│                        │ ┌─ hoja de papel ─────────────────────────┐ │
│  Dashboard             │ │ Productos                               │ │
│ ┌──────────────────────┘ │ Catálogo, existencias y reorden.        │ │
│ │Productos (pestaña unida a la hoja)                               │ │
│ └──────────────────────┐ │ [filtros ...]                 [acción]  │ │
│  Proveedores           │ │ tabla abierta, filas con separador      │ │
│  ...                   │ └─────────────────────────────────────────┘ │
│ ● Servicios conectados │                                             │
└────────────────────────┴─────────────────────────────────────────────┘

Móvil (< 960 px)
┌──────────────────────────────┐
│ [☰] SIRA            [campana]│
├──────────────────────────────┤
│ hoja de papel a todo el ancho│
└──────────────────────────────┘
☰ abre el menú como panel lateral superpuesto
```

- **Elemento memorable (el único):** el ítem activo del menú es una **pestaña de papel unida a la hoja de trabajo**, como la pestaña de una carpeta de albaranes. Lo demás es sobrio.
- Contenido alineado a la izquierda. Los textos (descripciones, estados vacíos) tienen un ancho máximo de lectura de 60 caracteres; la hoja ocupa el ancho disponible para que las tablas lo aprovechen, y estas se desplazan en horizontal si no caben.
- Radios con jerarquía, no uniformes: 2 px en controles (industrial), 8 px en la hoja y los modales. Sin sombras difusas genéricas: la hoja se separa del cemento solo por contraste de tono, sin borde, para que la pestaña activa se funda con ella sin una línea de corte. Los modales, los avisos y el menú móvil usan una sombra dura y corta, sin desenfoque (`--sombra-dura`).

### Movimiento

Solo en respuesta a acciones: el panel del menú en móvil se desliza, el modal aparece con un leve escalado y los avisos entran desde el borde. Con `prefers-reduced-motion` no hay animaciones.

## Revisión del plan frente a los valores por defecto (skill `frontend-design`)

| Primera idea | Por qué era genérica | Decisión final |
|---|---|---|
| Menú lateral azul marino oscuro con texto blanco | Es el panel de administración de cualquier SaaS | El menú comparte el gris cemento del fondo; solo la pestaña activa es papel |
| Contenido en tarjetas redondeadas con sombra suave | Rasgo 4 del "kit SaaS" | Una sola hoja de papel; las tablas van abiertas, sin tarjeta |
| Título de módulo en mayúsculas con letra espaciada | Rasgo 5 (etiquetas en mayúsculas) | Minúscula de oración en DIN Bold grande |
| Inter o Roboto | Tipografía por defecto | Bahnschrift (DIN), ligada a la rotulación de almacén |
| Monoespaciada para códigos y cifras | Rasgo 5 | DIN con cifras tabulares |
| Anillo de foco azul del navegador | Neutro, sin identidad | Contorno grafito con halo amarillo de señalización, siempre visible |

## Navegación y rutas

Una sola fuente de verdad, `src/routes/modulos.ts`, alimenta el menú lateral, las rutas y el título del documento.

| Ruta | Módulo (PRD §11) | Requisitos | Issue que lo implementa |
|---|---|---|---|
| `/` | Redirige a `/dashboard` | — | 02 |
| `/dashboard` | Dashboard | RF-03 a RF-08 | 08 |
| `/productos` | Productos | RF-09 a RF-16 | 04 |
| `/proveedores` | Proveedores | RF-17, RF-18 | 04 |
| `/entradas` | Entradas de inventario | RF-19 a RF-35 | 05, 06 |
| `/facturas` | Facturas | RF-36 a RF-39 | 06 |
| `/reportes` | Reportes | RF-45 a RF-48 | 08 |
| `/auditoria` | Auditoría | RF-49 a RF-51 | 09 |
| cualquier otra | Página no encontrada | — | 02 |

Mientras un módulo no esté implementado, su página muestra el encabezado del módulo y un estado vacío que explica qué podrá hacerse allí. **No se muestran datos de ejemplo** (AGENTS §1.3).

- **Campana:** el componente acepta la lista real de alertas. Hasta la issue 08 (`GET /alertas`, RF-08) no hay fuente de datos, así que no muestra contador y su panel lo explica. No se inventan alertas.
- **Cerrar sesión:** el encabezado reserva su lugar. El botón se añade con la autenticación (issue 03).
- **Estado de servicios:** el pie del menú consulta `GET /api/v1/salud` (issue 01) y muestra si la conexión es correcta.

## Componentes reutilizables (`src/components/ui/`)

| Componente | Función | Accesibilidad |
|---|---|---|
| `Boton` | Variantes `primario`, `secundario`, `peligro`, `sutil`; estados `cargando` y `noDisponible` | `aria-busy`; mientras carga o no está disponible usa `aria-disabled` e ignora los clics, así el botón no pierde el foco del teclado |
| `EncabezadoPagina` | Título, descripción y acciones de la página | `h1` único por página |
| `Tabla` | Columnas tipadas, estados de carga, vacío y error | `caption`, `scope="col"`, alineación numérica a la derecha |
| `Paginacion` | Página anterior y siguiente, "Página X de Y" | `nav` con etiqueta; en los límites, `aria-disabled` (el foco no se pierde al llegar a la última página) |
| `BarraFiltros` | Agrupa filtros, con "Aplicar filtros" y "Limpiar" | `role="search"` |
| `Campo` + `EntradaTexto`, `Selector`, `AreaTexto` | Etiqueta, ayuda, error y marca de opcional | `label` asociado, `aria-invalid`, `aria-describedby` |
| `Modal` | Diálogo nativo `<dialog>` | Foco atrapado, Esc cierra, el foco vuelve al disparador. Si el navegador lo cierra por su cuenta (Chrome, segundo Esc), se resincroniza: bloqueado se vuelve a mostrar |
| `DialogoConfirmacion` | Confirmar operaciones que alteran existencias o desactivan (PRD §11) | El botón nombra la acción ("Desactivar producto") |
| `ProveedorAvisos` / `useAvisos` | Mensajes de confirmación y error | Éxito e información en una zona `aria-live="polite"` y errores con `role="alert"` fuera de ella (sin doble anuncio); los errores no desaparecen solos; el plazo de 5 s se detiene con el puntero o el foco encima |
| `Alerta` | Mensaje en línea de error, advertencia, información o éxito | `role="alert"` en errores |
| `EstadoVacio` | Explica la ausencia de contenido y ofrece el siguiente paso | — |
| `IndicadorCarga` | Indicador con texto | `role="status"` |
| `Insignia` | Estado con icono y texto | No depende solo del color |
| `Campana` | Botón con contador y panel de alertas. Tipo `AlertaExistencias` en `types/alertas.ts`, provisional hasta el contrato de `GET /alertas` (issue 08) | `aria-expanded`, `aria-controls`; Esc, un clic fuera o salir con Tab cierran |

## Pruebas

Vitest + Testing Library + jsdom (decisión de la dirección, AGENTS §10): `npm test`. 91 pruebas en 11 archivos cubren navegación, menú móvil (incluido el cambio a escritorio), campana, modales, avisos, tabla, paginación, filtros, formulario y estado de servicios. `src/test/simularSalud.ts` sustituye `fetch` para que ninguna prueba use la red.

Accesibilidad adicional:

- El foco usa `outline: 2px solid transparent` además del halo: en Alto contraste de Windows (`forced-colors`) el navegador elimina las sombras y pinta el contorno.
- Abierto en móvil, el menú es un panel modal (`role="dialog"`, `aria-modal`); el resto de la página, incluido el enlace de salto, queda inerte. Al pasar a escritorio se cierra.
- Al navegar, el foco pasa a `main#contenido` sin anillo sobre la hoja. Las redirecciones (`/` → `/dashboard`) no mueven el foco.
- El estado de servicios distingue "Sin conexión con el servidor" (sin respuesta) de "El servidor respondió con un error" (respuesta 5xx o inválida).
