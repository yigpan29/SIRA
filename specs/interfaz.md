# Interfaz y navegación — SIRA

Estado: implementado en la **issue 02**. Diseño elaborado con la skill `frontend-design` y aprobado por la dirección del proyecto (2026-12-07). Base: PRD §11 y RNF-09.

## Tema, público y tarea principal

- **Tema:** recepción de mercancía en un negocio de materiales de construcción o ferretería (los ejemplos del PRD son cemento y arena; RUC; USD/PAB).
- **Público:** una persona que registra facturas de proveedores, consulta existencias y decide qué reabastecer. Trabaja sobre todo en escritorio y a veces en una tableta junto a la mercancía.
- **Tarea principal:** registrar entradas sin errores y ver de inmediato qué falta. La interfaz debe ser una herramienta de trabajo rápida de leer, no un sitio de marketing.

## Dirección visual: "albarán de almacén", versión tinta azul calco

**Revisión del 2026-12-07** (segunda pasada con la skill `frontend-design`, a pedido de la dirección): interfaz más profesional, limpia y densa, propia de un sistema empresarial de inventario, con sidebar plegable. Se mantienen el origen de la identidad (el papel del albarán, el azul calco, el gris del cemento y el rojo de los sellos, con tipografía de rotulación DIN) y su único elemento memorable. Se retiran los rasgos que la hacían tosca o poco aprovechada: títulos de 40 px, sombras desplazadas "de papel", radios de 2 px que parecían sin terminar, controles altos y márgenes amplios.

### Color

**Tercera revisión (2026-12-07), a pedido de la dirección: "más colorido y premium".** Entre tres propuestas, la dirección eligió **tinta azul calco**: el menú lateral pasa a azul tinta profundo, como la tapa de un talonario de albaranes, y la pestaña activa de papel destaca aún más al unirse a la hoja. El azul de acción se aviva, la cinta amarilla de señalización marca la marca SIRA y el anillo de foco dentro del menú, y los neutros se enfrían hacia el azul para armonizar. Sigue sin degradados ni decoración: el color se concentra en el menú, el sello del módulo en el encabezado, las cabeceras de tabla y las acciones.

| Token | Hex | Uso | Contraste |
|---|---|---|---|
| `--tinta` | `#14234A` | Fondo del menú lateral y sello del módulo en el encabezado de página | — |
| `--tinta-elevada` / `--tinta-linea` | `#1F3263` / `#2C3D6B` | Hover y separadores dentro del menú | Decorativo |
| `--tinta-texto` | `#E9EEF9` | Texto del menú | 13,2:1 sobre tinta, 10,7:1 en hover |
| `--tinta-texto-suave` | `#A9B7D9` | Iconos, lema y estado de servicios en el menú | 7,6:1 sobre tinta, 6,2:1 en hover |
| `--cemento` | `#E6E9EF` | Fondo de la aplicación y barra superior | — |
| `--papel` | `#FCFCFB` | Hoja de trabajo, pestaña activa, tarjetas, modales y controles | — |
| `--papel-tenue` | `#F3F5F8` | Barra de filtros, pie de tarjeta y hover de filas | — |
| `--grafito` | `#1B2230` | Texto principal | 15,5:1 sobre papel |
| `--grafito-suave` | `#525C6F` | Texto secundario | 6,6:1 sobre papel, 5,5:1 sobre cemento |
| `--borde-control` | `#7A8496` | Bordes de campos y botones secundarios | 3,7:1 sobre papel (WCAG 1.4.11) |
| `--linea` / `--linea-suave` | `#D5DAE3` / `#E5E8EE` | Separadores y contornos de tarjeta | Decorativo; la información nunca depende solo de ellos |
| `--azul-calco` | `#2952C4` | Acción primaria, enlaces, icono del módulo activo | 6,6:1 sobre papel; papel sobre azul, 6,6:1 |
| `--azul-calco-hundido` / `--azul-calco-tenue` | `#1E40A0` / `#E8EEFB` | Hover de botones y texto activo / cabecera de tabla y fondo del icono de estado vacío | Hundido sobre tenue, 7,9:1 |
| `--rojo-sello` | `#B0301E` | Errores, acciones destructivas y AGOTADO | 6,2:1 sobre papel |
| `--ambar` / `--amarillo-senal` | `#7A5600` / `#F2C200` | Texto de advertencia (REABASTECER) / cinta de la marca y anillo de foco | 6,5:1 / 9,1:1 sobre tinta |
| `--verde-conforme` | `#2B6B3C` | Confirmaciones y DISPONIBLE | 6,3:1 sobre papel |

Dentro del menú lateral, los tokens neutros (`--grafito`, `--grafito-suave`, `--cemento-oscuro`, `--linea`) se redefinen con su versión sobre tinta, de modo que `BotonIcono` y `EstadoServicios` se adaptan sin estilos propios. Los puntos de estado usan verde `#5CC98A` y rojo `#FF8A75` (7,4:1 y 6,7:1 sobre tinta). Los tooltips usan `--tooltip-fondo` y `--tooltip-texto`, fijados en `:root` para que no hereden la inversión. El anillo de foco del menú es amarillo con un filo de tinta, visible tanto sobre la tinta como sobre la pestaña de papel.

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

### Disposición y sidebar plegable a iconos

```text
Completo (≥ 960 px)                          Solo iconos
┌──────────────┬──────────────────────────┐  ┌────┬─────────────────────────────┐
│ SIRA         │ [⊟]                [🔔] │  │    │ [⊞] SIRA               [🔔] │
│              │ ┌─ hoja ───────────────┐ │  │    │ ┌─ hoja ──────────────────┐ │
│  Dashboard   │ │ Productos   [acción] │ │  │ ▦  │ │ Productos      [acción] │ │
│┌─────────────┘ │ ──────────────────── │ │  │┌───┘ │ ─────────────────────── │ │
││▣ Productos    │ [filtros…]          │ │  ││▣    │ [filtros…]             │ │
│└─────────────┐ │ tabla               │ │  │└───┐ │ tabla                  │ │
│ ● Conectado  │ └──────────────────────┘ │  │ ●  │ └─────────────────────────┘ │
└──────────────┴──────────────────────────┘  └────┴─────────────────────────────┘
[⊟] Contraer menú   [⊞] Expandir menú
```

- **Un solo control en escritorio** (decisión de la dirección, 2026-12-07: "solo quiero un botón de ocultar sidebar", "pero mantén que se vean los iconos"): el botón "Contraer menú" / "Expandir menú" de la barra superior, con nombre accesible, `aria-controls`, `aria-expanded` y tooltip.
  - Alterna entre el menú completo (240 px, iconos y nombres) y solo iconos (64 px). Los iconos siguen visibles y el menú nunca queda inerte ni desaparece.
  - Contraído, cada enlace conserva el nombre del módulo como nombre accesible y lo muestra como tooltip al pasar el puntero o al enfocar con el teclado; Esc oculta el tooltip. El estado de servicios se reduce al punto de color con su texto como tooltip.
  - Con el menú angosto, la marca SIRA pasa a la barra superior, junto al botón.
  - La cabecera del menú no tiene botón propio. Se retiraron el estado "oculto" (0 px) y el botón de la cabecera del menú de la versión anterior.
  - La columna usa `grid-template-columns` con transición, así que la hoja se reacomoda sin saltos.
- **Preferencia persistente:** `localStorage` (`sira.preferencias.menu`) guarda `{ contraido }`. Un valor ilegible o ausente vuelve a "completo". Una preferencia de la versión anterior (`{ contraido, oculto }`) se acepta y solo se usa `contraido`.
- **Móvil (< 960 px):** el sidebar se abre como panel modal superpuesto desde el botón "Abrir menú", siempre completo, y se cierra con "Cerrar menú" o Esc. La preferencia de escritorio no se pierde.
- **Elemento memorable (el único):** el módulo activo es una pestaña de papel unida a la hoja de trabajo, con esquinas cóncavas, también con el menú contraído.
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
| Botón hamburguesa que alterna tres estados en ciclo | Estado oculto e impredecible | Un solo control con dos estados y su verbo: contraer/expandir (decisión de la dirección; antes eran dos controles) |
| Sombra desplazada "de papel" (`4px 4px 0`) de la primera pasada | Se leía como un efecto, no como profundidad (la dirección pidió evitar sombras exageradas) | Sombra flotante corta y suave, solo en capas superpuestas |
| Títulos de 40 px | Desperdiciaban altura útil en una herramienta de trabajo | 28 px, con la jerarquía apoyada en peso y espacio |

Tercera pasada (más colorido y premium, dirección "tinta azul calco" elegida por la dirección):

| Primera idea | Por qué era genérica | Decisión final |
|---|---|---|
| Menú azul marino `#0F172A` con iconos blancos y fila activa resaltada en azul brillante | Es el panel SaaS que la primera pasada descartó | El azul sale del papel calco (`#14234A`, más tinta que marino) y la pestaña activa no es un resaltado: es papel que se une a la hoja, el elemento memorable, ahora con más contraste |
| Degradado azul-violeta en el menú o en la cabecera | Rasgo 4 (degradados como decoración) | Colores planos. La profundidad viene del contraste tinta/papel, no de efectos |
| Color de acento distinto en cada tarjeta | Color sin información | El color se concentra en el menú, el sello del módulo, las cabeceras de tabla y las acciones. Los estados conservan sus colores semánticos |
| Anillo de foco azul sobre el menú oscuro | Se pierde sobre la tinta | Cinta amarilla de señalización con un filo de tinta (9,1:1 sobre tinta) |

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
- **Estado de servicios:** el pie del menú consulta `GET /api/v1/salud` (issue 01) y muestra si la conexión es correcta.

## Inicio de sesión y rutas protegidas (issue 03)

Diseñada con la skill `frontend-design` dentro de la dirección "tinta azul calco". Pantalla independiente a ventana completa, con su propio layout (pedido de la dirección). Versión vigente: "portada institucional".

**Layouts independientes (`routes/RutasApp.tsx`):**

- `LayoutAutenticacion` (`components/layout/`) envuelve `/iniciar-sesion`. Ocupa toda la ventana y no tiene menú lateral, barra superior, campana, enlace de salto ni navegación.
- `LayoutPrincipal` (menú lateral, barra superior y campana) solo se monta dentro de `RutaProtegida`, es decir, después de iniciar sesión.
- Una prueba falla si el inicio de sesión vuelve a quedar dentro del layout principal (comprobado por mutación).

**Versiones descartadas:**

- **Primera:** imitaba el marco de la aplicación, con columna de tinta y pestaña "Iniciar sesión". Se leía como un menú lateral sin opciones.
- **Segunda:** un albarán con línea de troquel y muescas sobre el cemento. La dirección la encontró "rara" y de fondo demasiado simple.
- **Tercera:** de tres propuestas formales (portada institucional, documento con membrete, formulario sobre blanco), la dirección eligió la **portada institucional**.

**La decisión: portada institucional a ventana completa.**

- **Panel de marca** (izquierda, unos 55 %, tinta):
  - **Retícula técnica:** líneas menores cada 24 px y mayores cada 120 px, que se desvanecen hacia los bordes con una máscara radial. Evoca el papel de planos (el "calco" de la marca) y es la única textura.
  - **Contenido:** la marca SIRA con su cinta amarilla, arriba. Al centro, el nombre completo, "Sistema de Inventario y Registro Automatizado", como titular en Bahnschrift de 32 a 44 px. Una regla amarilla corta y una frase llana sobre lo que hace el sistema.
  - **Pie:** el estado real de los servicios (es un diagnóstico, no navegación) y "© año SIRA".
- **Panel de acceso** (derecha, papel, el único `main`):
  - título "Iniciar sesión" de 32 px, "Ingresa con la cuenta administrativa de SIRA.", mensajes y formulario;
  - una nota formal separada por una línea fina: "Acceso restringido. Si no tienes las credenciales, solicítalas a la persona responsable del sistema.".
- **Sobriedad:** sin sombras, degradados decorativos, ilustraciones ni animaciones. Lo formal sale de la proporción, la tipografía y el aire.

```text
┌───────────────────────────────┬──────────────────────────────┐
│ ▌SIRA            (retícula)   │                              │
│                               │   Iniciar sesión             │
│ Sistema de Inventario y       │   Ingresa con la cuenta…     │
│ Registro Automatizado         │   Usuario    [____________]  │
│ ──                            │   Contraseña [_________ 👁]  │
│ Registra facturas de compra…  │   [    Iniciar sesión    ]   │
│                               │   ─────────────────────────  │
│ ● Servicios conectados  © SIRA│   Acceso restringido. …      │
└───────────────────────────────┴──────────────────────────────┘
```

**Tamaños de pantalla:**

| Ancho | Disposición |
|---|---|
| Desde 1024 px | Panel de marca y panel de acceso en proporción 11 : 9 (el de acceso mide al menos 26 rem) |
| De 768 a 1023 px | Los dos paneles a partes iguales |
| Menos de 768 px | Banda de tinta arriba (marca, nombre del sistema y estado de servicios, sin la frase ni el año) y el formulario debajo, alineado arriba |

Verificado en el navegador a 1440 × 900, 1280 × 800, 1024 × 768, 768 × 1024 y 375 × 812, sin desbordamiento horizontal.

**Campos y botón:**

- Miden 44 px de alto (en los módulos, 36), porque son la única tarea de la pantalla y se usan también en pantallas táctiles.
- Mientras se envía:
  - los campos quedan de solo lectura, con fondo tenue;
  - el botón muestra el indicador de carga (`aria-busy`) e ignora nuevos envíos;
  - su texto no cambia, para que la acción conserve su nombre.

**Comportamiento:**

| Caso | Lo que ve la persona |
|---|---|
| Campos vacíos | "Ingresa tu usuario." / "Ingresa tu contraseña." junto al campo (`aria-invalid`), y el foco en el primer campo inválido |
| Credenciales incorrectas (401) | Alerta de error "Usuario o contraseña incorrectos.", igual si el usuario no existe |
| Bloqueo (429) | El mensaje del servidor: "Demasiados intentos fallidos. Espera N minutos e inténtalo de nuevo." |
| Sin conexión | "No se pudo conectar con el servidor." |
| Sesión expirada | Aviso informativo "Tu sesión expiró. Inicia sesión de nuevo." y, tras iniciar sesión, vuelta a la página donde estaba |
| Cerró sesión | "Cerraste sesión." |
| Bloq Mayús activado al escribir la contraseña | Icono ámbar en el campo y la ayuda "Bloq Mayús está activado." (descripción accesible del campo) |
| Verificando la sesión al abrir la página | La portada completa con "Verificando sesión…" en el panel de acceso, sin salto de diseño al aparecer el formulario |
| Servicio ocupado (503) | El mensaje del servidor: "El servicio está ocupado. Inténtalo de nuevo en unos segundos." |

- **Contraseña visible:** el botón "Mostrar contraseña" / "Ocultar contraseña" (`BotonIcono`) está dentro del campo. Su nombre cambia con el estado, así que no lleva además `aria-pressed`, para que no se anuncie dos veces.
- **Autocompletado:** `autocomplete="username"` y `"current-password"`, para los gestores de contraseñas.

**Rutas protegidas:**

- `/iniciar-sesion` es la única ruta pública. `RutaProtegida` envuelve el layout, los módulos, la página 404 y el catálogo.
- Mientras verifica la sesión, muestra "Verificando sesión…". Si no hay sesión, redirige al inicio de sesión recordando el destino; solo se aceptan rutas internas, así que no hay redirección abierta.
- Si la verificación falla por red o 5xx, ofrece "Reintentar" en lugar de expulsar a la persona.
- `ProveedorSesion` vuelve a validar la sesión al recuperar el foco de la ventana. Cualquier `401` de un endpoint privado la marca como expirada.

**Barra superior:** muestra "Sesión iniciada como admin", que se oculta en móvil, y "Cerrar sesión" (botón con texto en escritorio, `BotonIcono` en móvil). Si el cierre falla, avisa y no finge que se cerró.

**Seguridad del frontend:**

- La cookie de sesión es `HttpOnly`: el código no la lee.
- El token CSRF vive solo en memoria (ni `localStorage` ni la URL). Al recargar, `ProveedorSesion` lo recupera con `GET /sesion`, siempre que la respuesta siga vigente.
- nginx envía CSP `default-src 'self'` y `frame-ancestors 'none'`, además de `nosniff` y `Referrer-Policy`.

## Componentes reutilizables (`src/components/ui/`)

| Componente | Función | Accesibilidad |
|---|---|---|
| `Boton` | Variantes `primario`, `secundario`, `peligro`, `sutil`; estados `cargando` y `noDisponible` | `aria-busy`; mientras carga o no está disponible usa `aria-disabled` e ignora los clics, así el botón no pierde el foco del teclado |
| `EncabezadoPagina` | Título, descripción, acciones y, opcionalmente, el sello del módulo (su icono del menú sobre tinta) | `h1` único por página; el sello es decorativo (`aria-hidden`) y no cambia el nombre del título |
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
| `LayoutPrincipal` | Marco con `data-menu` = `expandido`, `contraido` o `movil`. En escritorio, el único botón "Contraer menú" / "Expandir menú" de la barra superior; en móvil, "Abrir menú" |
| `MenuLateral` | Menú de módulos con la marca, los enlaces y el estado de servicios. En escritorio no tiene botones propios; contraído, solo iconos con tooltip. En móvil, "Cerrar menú" en su cabecera |
| `EstadoServicios` | Estado de `GET /api/v1/salud`. Con `compacto` (menú contraído), el punto de color lleva el texto como tooltip y una copia para lectores de pantalla dentro de la región `role="status"` |
| `usePreferenciaMenu` | Guarda `{ contraido }` en `localStorage` (`sira.preferencias.menu`). Un valor ilegible o un almacenamiento no disponible vuelven al estado inicial (completo) sin error |

## Pruebas

Vitest + Testing Library + jsdom (decisión de la dirección, AGENTS §10): `npm test`. 117 pruebas en 15 archivos cubren navegación, menú lateral plegable (control único, contraer a iconos, tooltips, Esc y preferencia guardada), menú móvil (incluido el cambio a escritorio), `BotonIcono`, `Tarjeta`, `EncabezadoPagina`, campana, modales, avisos, tabla, paginación, filtros, formulario y estado de servicios. `src/test/simularSalud.ts` sustituye `fetch` para que ninguna prueba use la red.

Accesibilidad adicional:

- El foco usa `outline: 2px solid transparent` además del halo: en Alto contraste de Windows (`forced-colors`) el navegador elimina las sombras y pinta el contorno.
- Abierto en móvil, el menú es un panel modal (`role="dialog"`, `aria-modal`); el resto de la página, incluido el enlace de salto, queda inerte. Al pasar a escritorio se cierra.
- Al navegar, el foco pasa a `main#contenido` sin anillo sobre la hoja. Las redirecciones (`/` → `/dashboard`) no mueven el foco.
- El estado de servicios distingue "Sin conexión con el servidor" (sin respuesta) de "El servidor respondió con un error" (respuesta 5xx o inválida).
