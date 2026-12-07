# Interfaz y navegación — SIRA

Estado: implementado en la **issue 02**. Diseño elaborado con la skill `frontend-design` y aprobado por la dirección del proyecto (2026-12-07). Base: PRD §11 y RNF-09.

## Tema, público y tarea principal

- **Tema:** recepción de mercancía en un negocio de materiales de construcción o ferretería (los ejemplos del PRD son cemento y arena; RUC; USD/PAB).
- **Público:** una persona que registra facturas de proveedores, consulta existencias y decide qué reabastecer. Trabaja sobre todo en escritorio y a veces en una tableta junto a la mercancía.
- **Tarea principal:** registrar entradas sin errores y ver de inmediato qué falta. La interfaz debe ser una herramienta de trabajo rápida de leer, no un sitio de marketing.

## Dirección visual: "albarán de almacén", versión sobria

**Revisión del 2026-12-07** (segunda pasada con la skill `frontend-design`, a pedido de la dirección): interfaz más profesional, limpia y densa, propia de un sistema empresarial de inventario, con sidebar plegable. Se mantienen el origen de la identidad (el papel del albarán, el azul calco, el gris del cemento y el rojo de los sellos, con tipografía de rotulación DIN) y su único elemento memorable. Se retiran los rasgos que la hacían tosca o poco aprovechada: títulos de 40 px, sombras desplazadas "de papel", radios de 2 px que parecían sin terminar, controles altos y márgenes amplios.

### Color

Paleta neutra de cemento frío, una sola tinta de acción y señales reservadas a estados. Ningún degradado.

| Token | Hex | Uso | Contraste |
|---|---|---|---|
| `--cemento` | `#E8EAE7` | Fondo de la aplicación y del menú lateral | — |
| `--papel` | `#FCFCFB` | Hoja de trabajo, tarjetas, modales y controles | — |
| `--papel-tenue` | `#F3F4F2` | Encabezados de tabla, barra de filtros y pie de tarjeta | — |
| `--grafito` | `#1D2327` | Texto principal y tooltips | 15,5:1 sobre papel |
| `--grafito-suave` | `#565F66` | Texto secundario | 6,3:1 sobre papel, 5,4:1 sobre cemento |
| `--borde-control` | `#7C858B` | Bordes de campos y botones secundarios | 3,7:1 sobre papel (WCAG 1.4.11) |
| `--linea` / `--linea-suave` | `#D6DAD5` / `#E6E8E4` | Separadores y contornos de tarjeta | Decorativo; la información nunca depende solo de ellos |
| `--azul-calco` | `#24458F` | Acción primaria, enlaces y módulo activo | 8,8:1 sobre papel |
| `--rojo-sello` | `#B0301E` | Errores, acciones destructivas y AGOTADO | 6,2:1 sobre papel |
| `--ambar` / `--amarillo-senal` | `#7A5600` / `#F2C200` | Texto de advertencia (REABASTECER) / halo del anillo de foco | 6,5:1 / decorativo |
| `--verde-conforme` | `#2B6B3C` | Confirmaciones y DISPONIBLE | 6,3:1 sobre papel |

Ningún estado depende solo del color: siempre lleva texto e icono (PRD §11).

### Tipografía

- **Rótulos, navegación, botones y cifras:** Bahnschrift (DIN, incluida en Windows); respaldos `"DIN Alternate"` y `system-ui`. Sin descargas: la dirección no aprobó empaquetar fuentes.
- **Texto corrido y campos:** `"Segoe UI", system-ui, sans-serif`.
- **Escala densa** (razón ≈1,2): 12 · 13 · 14 · 15 · 18 · 22 · 28 px. El cuerpo usa 15 px y las tablas 14 px. El título de página usa 28 px en DIN Bold (antes 40 px: ahora deja más altura útil para la tabla). Los títulos de tarjeta usan 16 px semibold.
- Tablas en DIN SemiCondensed (`font-stretch: 87.5%`) con cifras tabulares alineadas a la derecha.
- Todo en minúscula de oración, sin mayúsculas espaciadas ni etiquetas sobre los títulos.

### Forma, superficie y movimiento

- **Radios por jerarquía:** 4 px en controles, 6 px en tarjetas, tablas e insignias, y 8 px en la hoja y los modales. Nada en forma de píldora, salvo el contador de la campana.
- **Sombras:** solo en lo que flota sobre la página (modal, panel de la campana, avisos, menú móvil y tooltips): `--sombra-flotante`, corta y suave. Las tarjetas y tablas se separan con un borde de 1 px, sin sombra.
- **Movimiento discreto y solo en respuesta a acciones:** el sidebar cambia de ancho en 200 ms y el contenido se reacomoda con él; los tooltips aparecen con un fundido de 120 ms; el modal y los avisos entran con un desplazamiento corto. Con `prefers-reduced-motion` no hay animaciones.

### Disposición y sidebar plegable

```text
Expandido (≥ 960 px)                         Contraído                  Oculto
┌──────────────┬──────────────────────────┐  ┌──┬──────────────────────┐  ┌───────────────────────────┐
│ SIRA      [«]│ [⊟]                [🔔] │  │[»]│ [⊟]            [🔔] │  │ [⊞] SIRA            [🔔] │
│              │ ┌─ hoja ───────────────┐ │  │  │ ┌─ hoja ───────────┐ │  │ ┌─ hoja ──────────────┐ │
│  Dashboard   │ │ Productos   [acción] │ │  │▦ │ │ Productos        │ │  │ │ Productos           │ │
│┌─────────────┘ │ ──────────────────── │ │  │┌─┘ │ ───────────────  │ │  │ │ ─────────────────── │ │
││▣ Productos    │ [filtros…]          │ │  ││▣  │ [filtros…]      │ │  │ │ [filtros…]          │ │
│└─────────────┐ │ tabla               │ │  │└─┐ │ tabla           │ │  │ │ tabla               │ │
│ ● Conectado  │ └──────────────────────┘ │  │● │ └─────────────────┘ │  │ └─────────────────────┘ │
└──────────────┴──────────────────────────┘  └──┴──────────────────────┘  └───────────────────────────┘
[«] Contraer menú   [»] Expandir menú   [⊟] Ocultar menú   [⊞] Mostrar menú
```

- **Tres estados en escritorio:** expandido (240 px), contraído (64 px, solo iconos con tooltip) y oculto. La columna del contenido usa `grid-template-columns` con transición, así que la hoja ocupa el espacio liberado sin saltos.
- **Controles:** "Contraer menú" y "Expandir menú" están en la cabecera del sidebar. "Ocultar menú" y "Mostrar menú" están en la barra superior. Todos son botones con nombre accesible, `aria-controls` y `aria-expanded`, y tooltip.
- **Preferencia persistente:** `localStorage` (`sira.preferencias.menu`) guarda `{ contraido, oculto }`. Un valor ilegible o ausente vuelve a "expandido y visible". Al mostrar el menú se recupera el último ancho elegido.
- **Tooltips del menú contraído:** el nombre del módulo, que ya es el nombre accesible del enlace, se muestra como tooltip al pasar el puntero o al enfocar con el teclado. El tooltip se puede recorrer con el puntero sin que desaparezca y se oculta con Esc (WCAG 1.4.13).
- **Móvil (< 960 px):** el sidebar no se contrae; se abre como panel modal superpuesto desde el botón "Abrir menú", igual que antes. La preferencia de escritorio no se pierde.
- **Elemento memorable (el único):** el módulo activo es una pestaña de papel unida a la hoja de trabajo, con esquinas cóncavas, tanto expandido como contraído. Al ocultar el menú, la hoja recupera las cuatro esquinas redondeadas.
- **Espacio:** márgenes de la hoja de 12 px y relleno de 24 a 32 px. El contenido usa todo el ancho; solo los párrafos limitan su medida a 60–70 caracteres.

## Revisión del plan frente a los valores por defecto (skill `frontend-design`)

Primera pasada (diseño inicial):

| Primera idea | Por qué era genérica | Decisión final |
|---|---|---|
| Menú lateral azul marino oscuro con texto blanco | Es el panel de administración de cualquier SaaS | El menú comparte el gris cemento del fondo; solo la pestaña activa es papel |
| Contenido en tarjetas redondeadas con sombra suave | Rasgo 4 del "kit SaaS" | Una sola hoja de papel; las tablas van abiertas, sin tarjeta |
| Título de módulo en mayúsculas con letra espaciada | Rasgo 5 (etiquetas en mayúsculas) | Minúscula de oración en DIN Bold |
| Inter o Roboto | Tipografía por defecto | Bahnschrift (DIN), ligada a la rotulación de almacén |
| Monoespaciada para códigos y cifras | Rasgo 5 | DIN con cifras tabulares |
| Anillo de foco azul del navegador | Neutro, sin identidad | Contorno grafito con halo amarillo de señalización, siempre visible |

Segunda pasada (rediseño sobrio con sidebar plegable):

| Primera idea | Por qué era genérica | Decisión final |
|---|---|---|
| Sidebar blanco, fondo gris-50, Inter y azul `#2563EB` | Es la plantilla de administración que sale para cualquier "sistema empresarial" | Se mantienen el cemento y la tinta azul calco propios. Solo se enfrían y oscurecen un punto para dar sobriedad |
| Tarjetas de indicadores redondeadas con sombra gris bajo cada una | Rasgo 4 | `Tarjeta` con borde de 1 px, radio de 6 px, sin sombra y con cabecera separada por una línea. Las sombras quedan solo para lo que flota |
| Tooltips con flecha, fondo negro puro y esquinas de píldora | Kit genérico | Tooltip grafito `#1D2327` de radio 4, en DIN 14 px, pegado al icono |
| Botón hamburguesa que alterna tres estados en ciclo | Estado oculto e impredecible | Dos controles explícitos, cada uno con su verbo: contraer/expandir y ocultar/mostrar |
| Sombra desplazada "de papel" (`4px 4px 0`) de la primera pasada | Se leía como un efecto, no como profundidad (la dirección pidió evitar sombras exageradas) | Sombra flotante corta y suave, solo en capas superpuestas |
| Títulos de 40 px | Desperdiciaban altura útil en una herramienta de trabajo | 28 px, con la jerarquía apoyada en peso y espacio |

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
| `BotonIcono` | Botón solo con icono (barra superior, menú, acciones de tabla) | La etiqueta es el nombre accesible (`aria-label`) y el texto del tooltip, que lleva `aria-hidden` para no anunciarse dos veces |
| `Tarjeta` | Superficie de contenido con título, descripción, acciones y pie opcionales. Borde de 1 px, radio de 6 px y sin sombra | Con título es una región con nombre (`section` + `aria-labelledby`); el título puede ser `h2` o `h3` |
| `Tooltip.module.css` + `useTooltipDescartable` | Tooltip de texto a la derecha o debajo del anfitrión, al pasar el puntero o al enfocar con el teclado | Se puede recorrer con el puntero sin que desaparezca y se oculta con Esc (WCAG 1.4.13). No sustituye al nombre accesible |

Componentes de layout (`src/components/layout/`) y hooks relacionados:

| Pieza | Función |
|---|---|
| `LayoutPrincipal` | Marco con `data-menu` = `expandido`, `contraido`, `oculto` o `movil`. En escritorio, el botón "Ocultar menú" / "Mostrar menú" de la barra superior; en móvil, "Abrir menú" |
| `MenuLateral` | Menú de módulos. En escritorio, "Contraer menú" / "Expandir menú" en su cabecera; contraído, solo iconos con el nombre como tooltip y `aria-label`; oculto, queda inerte |
| `EstadoServicios` | Estado de `GET /api/v1/salud`. Con `compacto` (menú contraído), el punto de color lleva el texto como tooltip y una copia para lectores de pantalla dentro de la región `role="status"` |
| `usePreferenciaMenu` | Guarda `{ contraido, oculto }` en `localStorage` (`sira.preferencias.menu`). Un valor ilegible o un almacenamiento no disponible vuelven al estado inicial (expandido y visible) sin error |

## Pruebas

Vitest + Testing Library + jsdom (decisión de la dirección, AGENTS §10): `npm test`. 114 pruebas en 14 archivos cubren navegación, menú lateral plegable (contraer, ocultar, tooltips, Esc y preferencia guardada), menú móvil (incluido el cambio a escritorio), `BotonIcono`, `Tarjeta`, campana, modales, avisos, tabla, paginación, filtros, formulario y estado de servicios. `src/test/simularSalud.ts` sustituye `fetch` para que ninguna prueba use la red.

Accesibilidad adicional:

- El foco usa `outline: 2px solid transparent` además del halo: en Alto contraste de Windows (`forced-colors`) el navegador elimina las sombras y pinta el contorno.
- Abierto en móvil, el menú es un panel modal (`role="dialog"`, `aria-modal`); el resto de la página, incluido el enlace de salto, queda inerte. Al pasar a escritorio se cierra.
- Al navegar, el foco pasa a `main#contenido` sin anillo sobre la hoja. Las redirecciones (`/` → `/dashboard`) no mueven el foco.
- El estado de servicios distingue "Sin conexión con el servidor" (sin respuesta) de "El servidor respondió con un error" (respuesta 5xx o inválida).
