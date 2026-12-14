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
- **La barra superior se queda fija** (decisión de la dirección, 2026-12-13): acompaña al menú lateral, que ya era pegajoso, y no se va al bajar por una factura larga. Lleva su propio fondo de cemento y un filete que la separa de la hoja, porque el papel pasa por debajo. Se sitúa por debajo del panel del menú móvil y de su velo, de modo que al abrir el menú en una pantalla estrecha la barra queda cubierta como el resto.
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

Cuarta pasada (módulos Productos y Proveedores, issue 04):

| Primera idea | Por qué era genérica | Decisión final |
|---|---|---|
| Fila de cuatro tarjetas de indicadores ("Existencias", "Punto de reorden", "Estado", "Último movimiento") en el detalle de producto | Rasgo 4 y el héroe por defecto: número grande, etiqueta pequeña, repetido | Una sola **ficha de kárdex**: la cifra de existencias en DIN grande sobre papel rayado, con el filo de tinta del menú y el punto de reorden escrito como renglón de la ficha. Es el único elemento con voz propia de la pantalla |
| Historial de movimientos como lista de tarjetas con icono y color por tipo | Decoración que no se puede leer en columna | Tabla de libro mayor: cantidad con signo (entrada positiva, salida "−"), el saldo después de cada movimiento, en cifras tabulares alineadas a la derecha. Así se lee como el kárdex en papel |
| Píldoras de color sin texto para el estado de existencias | Dependen solo del color | `InsigniaExistencias` con icono y texto (Agotado, Reabastecer, Disponible, Inactivo), calculada en el backend |
| Formulario de salida que solo pide una cantidad | No muestra la consecuencia | Vista previa en forma de renglón de kárdex (saldo actual − salida = saldo resultante), calculada con `BigInt`. Si el resultado sería negativo, lo dice antes de enviar |
| Página aparte para gestionar categorías y unidades | Pantalla nueva fuera del menú del PRD §11 | Un modal dentro de Productos, con el conmutador Categorías / Unidades y edición en línea |

Quinta pasada (usabilidad de Productos y Proveedores, issue 04):

Problemas encontrados al recorrer los flujos antes de cambiar nada:

- Aplicar un filtro exigía escribir, elegir y pulsar "Aplicar filtros"; el estado del producto y el de existencias eran dos selectores que admitían combinaciones imposibles ("Activos" + "Inactivo").
- No se podía ordenar ninguna columna, ni ver cuántos registros había ni qué filtros estaban aplicados.
- Registrar una salida o un ajuste obligaba a abrir la ficha del producto (dos clics más y una carga de página) y al volver se perdían los filtros.
- La tabla de productos necesitaba desplazamiento horizontal en móvil, tableta y en 1024 px con el menú abierto.
- "Desactivar" era rojo en la ficha y competía con "Registrar salida", que es la tarea frecuente.
- Los formularios eran una rejilla de campos sin agrupar.

| Primera idea | Por qué era genérica | Decisión final |
|---|---|---|
| Fila de "chips" redondeados con contador por estado encima de la tabla | Rasgo del kit SaaS; el contador por estado necesitaba otra consulta y duplicaba la campana | **Pestañas de archivador** unidas al marco de la tabla, con el filo de tinta de 3 px de la ficha de kárdex en la activa y el icono del estado. Es el elemento con voz propia de esta pasada |
| Menú de tres puntos (kebab) con las acciones de la fila | Esconde la tarea frecuente detrás de un clic | Tres iconos siempre visibles con tooltip y nombre accesible completo ("Registrar salida de Cemento gris") |
| Acciones que solo aparecen al pasar el puntero | No funcionan con teclado ni en pantallas táctiles | Siempre visibles |
| Paginación con círculos numerados | Ocupa espacio y no dice cuántos registros hay | Rango "21–40 de 45 productos" con anterior/siguiente y "Filas por página" (20, 50, 100) |
| Orden de tres estados (asc, desc, sin orden) | El tercer estado es invisible | Dos estados; el orden por defecto vuelve al quitar los filtros |
| Tabla con desplazamiento horizontal en pantallas estrechas | Obliga a perder de vista la primera columna | Las columnas secundarias se ocultan según el ancho real de la tabla (consulta de contenedor) y, en teléfono, cada fila es una tarjeta con etiquetas |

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

Además, `/productos/:id` muestra el detalle de un producto (issue 04).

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
- **Excepción del documento de una factura** (`/api/v1/{entradas|facturas}/{id}/archivo`): `object-src 'self'`, `frame-ancestors 'self'` y `X-Frame-Options: SAMEORIGIN`. El visor incrusta el PDF en un `<object>` y el visor del navegador lo dibuja en un marco interno; con `'none'` y `DENY` ese marco se bloquea y la factura nunca se ve junto a la tabla. El resto del sitio conserva `'none'` y `DENY`, y el archivo se sigue sirviendo solo con sesión válida (RNF-04, CP-18).

## Productos y proveedores (issue 04)

Los datos son siempre los de PostgreSQL. Ninguna pantalla muestra cifras fijas.

- **Listado de productos** (`/productos`):
  - Búsqueda por nombre o código (interno o de proveedor) que se aplica sola 300 ms después de dejar de escribir; Intro la aplica en el acto y Esc o "Borrar búsqueda" la vacía. Categoría y proveedor se aplican al elegirlos.
  - **Vista** en pestañas: Activos (por defecto), Agotados, Por reabastecer, Disponibles, Inactivos y Todos. Sustituye a los dos selectores anteriores (estado del producto y estado de existencias) y elimina sus combinaciones imposibles. Se escribe en los mismos parámetros de URL (`estado`, `existencias`), así que los enlaces antiguos como `/productos?proveedor=7&estado=todos` siguen funcionando.
  - Franja con el total ("23 productos"), un chip por filtro aplicado con su botón "Quitar filtro…" y "Limpiar filtros".
  - Columnas Código, Producto (nombre y categoría), Estado, Existencias y Punto de reorden, ordenables en el servidor (`orden`). "Estado" ordena por urgencia. Los inactivos se atenúan.
  - Acciones de fila siempre visibles: "Registrar salida" y "Ajustar por conteo" (solo activos, abren `DialogoMovimiento` sin salir del listado y lo recargan al guardar) y "Abrir ficha".
  - Pie con el rango ("21–40 de 45 productos"), anterior/siguiente y "Filas por página".
  - Cualquier cambio de filtro, orden o tamaño de página vuelve a la página 1. Todo vive en la URL.
  - Acciones de la página: "Registrar producto" (principal; al guardar, abre el detalle) y "Categorías y unidades" (modal de catálogos).
- **Detalle de producto** (`/productos/:id`):
  - Ficha de kárdex, datos generales y códigos de proveedor con su factor de conversión.
  - Historial de movimientos paginado.
  - Acciones: "Registrar salida" (principal), ajuste por conteo, editar, y desactivar (secundario, ya no rojo: no borra nada y se revierte) o reactivar (con `DialogoConfirmacion`).
  - El enlace "Productos" de la ficha regresa al listado con los mismos filtros, orden y página desde los que se abrió la ficha.
  - Un producto inexistente muestra un estado "no encontrado" con enlace al listado.
- **Formulario de producto:**
  - Campos agrupados en tres secciones: **Identificación** (código interno solo al editar, porque al crear lo asigna el sistema; nombre, categoría, descripción), **Inventario** (unidad base, punto de reorden, existencias iniciales, estas solo al crear) y **Códigos de proveedor** (filas).
  - Los selectores ofrecen solo opciones activas, más el valor actual si ya está desactivado.
  - Los errores del backend (`409`, `422`) se muestran junto al campo. Los de `codigos_proveedor.N.*` van a su fila.
  - Reorden y existencias iniciales empiezan vacíos y son obligatorios. Con un "0" ya escrito, teclear "10" dejaba "100".
  - Si no cargan las categorías, unidades o proveedores, el formulario muestra el error con "Reintentar" en lugar de quedarse cargando.
- **Salidas y ajustes:**
  - `DialogoMovimiento` pide la cantidad (salida) o el conteo físico (ajuste) y el motivo, y muestra el saldo resultante.
  - El backend sigue siendo la autoridad: un `409` por existencias insuficientes se muestra en el diálogo.
  - Mientras se guarda, Esc y el clic en el fondo no cierran el diálogo, porque cerrarlo no cancelaría la operación. Lo mismo vale para los formularios de producto y proveedor.
- **Proveedores** (`/proveedores`):
  - Búsqueda automática por nombre comercial o RUC y pestañas Activos / Inactivos / Todos, con el mismo total, chips y paginación que Productos.
  - Columnas Proveedor y RUC ordenables (los que no tienen RUC van al final); Contacto con enlaces `tel:` y `mailto:` es secundaria.
  - Formulario modal agrupado en **Identificación** (nombre comercial, RUC) y **Contacto** (teléfono, correo, dirección).
  - Desactivar o reactivar con confirmación.
  - "Productos" abre el listado de productos filtrado por ese proveedor. Las facturas del proveedor se consultarán en el módulo Facturas (issue 06).
- **Cantidades y costos:** `lib/cantidades.ts` formatea con coma de miles y punto decimal ("1,250.5"). Valida con las mismas reglas que el backend: no negativas, hasta 4 decimales, y factor mayor que cero con hasta 6. Los importes y costos se muestran como `$12.50`: todos los importes de SIRA están en dólares (decisión de la dirección, 2026-12-12).
  - Al escribir, **solo el punto es decimal**. Una coma se rechaza con "Usa punto para los decimales (12.5) y no escribas separador de miles.". Si se aceptara como decimal, "1,250" copiado de la ficha se registraría como 1.25.
- **Fechas:** con el mes en letras ("8 dic 2026, 4:18 p. m."). `dateStyle: 'medium'` en `es-PA` da "12/08/2026", que se lee como 12 de agosto.
- **Listados:**
  - La vista inicial muestra solo los activos, así que un listado vacío dice "No hay productos activos" o "No hay proveedores activos" y explica cómo ver los desactivados.
  - Una página fuera de rango ofrece "Ir a la primera página".
  - Si la URL cambia por fuera de la barra (Atrás, el menú), los filtros la siguen.
  - Cada vista vacía explica su caso ("Ningún producto agotado", "No hay proveedores desactivados") y, si hay búsqueda o filtros, ofrece "Limpiar filtros".
  - Responsivo sin desplazamiento horizontal: las columnas `prioridad: 'secundaria'` se ocultan cuando la tabla mide 46 rem o menos (consulta de contenedor, así cuenta el menú lateral abierto). Por debajo de 600 px de ventana cada fila es una tarjeta con la etiqueta de cada dato, y los encabezados ordenables quedan como una barra de botones.
  - Los tooltips de las acciones de fila se abren a la izquierda: abiertos hacia abajo, el de la última fila creaba una barra de desplazamiento vertical dentro de la tabla.


## Componentes reutilizables (`src/components/ui/`)

| Componente | Función | Accesibilidad |
|---|---|---|
| `Boton` | Variantes `primario`, `secundario`, `peligro`, `sutil`; estados `cargando` y `noDisponible` | `aria-busy`; mientras carga o no está disponible usa `aria-disabled` e ignora los clics, así el botón no pierde el foco del teclado |
| `EncabezadoPagina` | Título, descripción, acciones y, opcionalmente, el sello del módulo (su icono del menú sobre tinta) | `h1` único por página; el sello es decorativo (`aria-hidden`) y no cambia el nombre del título |
| `Tabla` | Columnas tipadas con `orden` y `prioridad`; estados de carga, vacío y error; `pestanas`, `barra` y `pie` dentro de un mismo marco; filas atenuadas; tarjetas en teléfono | `caption`, `scope="col"`, alineación numérica a la derecha; encabezados ordenables como botón con `aria-sort`; cada celda lleva `data-etiqueta` para la vista en tarjetas |
| `Paginacion` | Rango "21–40 de 45 productos", anterior y siguiente, "Filas por página" (20, 50, 100; `lib/ordenListado.ts`) | `nav` con etiqueta; rango en `aria-live`; en los límites, `aria-disabled` (el foco no se pierde al llegar a la última página) |
| `CampoBusqueda` | Búsqueda con espera de 300 ms, Intro inmediato, Esc o botón para borrar | `input type="search"` con etiqueta; "Borrar búsqueda" con nombre accesible |
| `PestanasFiltro` | Pestañas de archivador para una dimensión de filtro, con icono y tono por opción | `role="group"` con etiqueta y botones `aria-pressed`; en móvil se desplazan en horizontal |
| `FiltrosAplicados` | Total de registros, un chip por filtro y "Limpiar filtros" | Lista "Filtros aplicados"; cada chip se quita con "Quitar filtro Categoría: Pinturas" |
| `EnlaceIcono` | Enlace con aspecto de `BotonIcono` y tooltip | Igual que `BotonIcono` |
| `BarraFiltros` | Agrupa filtros, con "Aplicar filtros" y "Limpiar". Productos y Proveedores ya no la usan (aplican al escribir o elegir) | `role="search"` |
| `Campo` + `EntradaTexto`, `Selector`, `AreaTexto` | Etiqueta, ayuda, error y marca de opcional | `label` asociado, `aria-invalid`, `aria-describedby` |
| `Modal` | Diálogo nativo `<dialog>`; `ancho="amplio"` (48 rem) para formularios con varias columnas (issue 04) | Foco atrapado, Esc cierra, el foco vuelve al disparador. Si el navegador lo cierra por su cuenta (Chrome, segundo Esc), se resincroniza: bloqueado se vuelve a mostrar |
| `DialogoConfirmacion` | Confirmar operaciones que alteran existencias o desactivan (PRD §11) | El botón nombra la acción ("Desactivar producto") |
| `ProveedorAvisos` / `useAvisos` | Mensajes de confirmación y error | Éxito e información en una zona `aria-live="polite"` y errores con `role="alert"` fuera de ella (sin doble anuncio); los errores no desaparecen solos; el plazo de 5 s se detiene con el puntero o el foco encima |
| `Alerta` | Mensaje en línea de error, advertencia, información o éxito | `role="alert"` en errores |
| `EstadoVacio` | Explica la ausencia de contenido y ofrece el siguiente paso | — |
| `IndicadorCarga` | Indicador con texto | `role="status"` |
| `Insignia` | Estado con icono y texto | No depende solo del color |
| `Campana` | Botón con contador y panel de alertas. Tipo `AlertaExistencias` en `types/alertas.ts`, provisional hasta el contrato de `GET /alertas` (issue 08) | `aria-expanded`, `aria-controls`; Esc, un clic fuera o salir con Tab cierran |
| `BotonIcono` | Botón solo con icono (barra superior, menú, acciones de tabla) | La etiqueta es el nombre accesible (`aria-label`) y el texto del tooltip, que lleva `aria-hidden` para no anunciarse dos veces |
| `Tarjeta` | Superficie de contenido con título, descripción, acciones y pie opcionales. Borde de 1 px, radio de 6 px y sin sombra | Con título es una región con nombre (`section` + `aria-labelledby`); el título puede ser `h2` o `h3` |
| `Tooltip.module.css` + `useTooltipDescartable` | Tooltip de texto a la derecha, a la izquierda o debajo del anfitrión, al pasar el puntero o al enfocar con el teclado | Se puede recorrer con el puntero sin que desaparezca y se oculta con Esc (WCAG 1.4.13). No sustituye al nombre accesible |

Componentes de layout (`src/components/layout/`) y hooks relacionados:

| Pieza | Función |
|---|---|
| `LayoutPrincipal` | Marco con `data-menu` = `expandido`, `contraido` o `movil`. En escritorio, el único botón "Contraer menú" / "Expandir menú" de la barra superior; en móvil, "Abrir menú" |
| `MenuLateral` | Menú de módulos con la marca, los enlaces y el estado de servicios. En escritorio no tiene botones propios; contraído, solo iconos con tooltip. En móvil, "Cerrar menú" en su cabecera |
| `EstadoServicios` | Estado de `GET /api/v1/salud`. Con `compacto` (menú contraído), el punto de color lleva el texto como tooltip y una copia para lectores de pantalla dentro de la región `role="status"` |
| `usePreferenciaMenu` | Guarda `{ contraido }` en `localStorage` (`sira.preferencias.menu`). Un valor ilegible o un almacenamiento no disponible vuelven al estado inicial (completo) sin error |

## Pruebas

Vitest + Testing Library + jsdom (decisión de la dirección, AGENTS §10): `npm test`. 117 pruebas en 15 archivos cubren navegación, menú lateral plegable (control único, contraer a iconos, tooltips, Esc y preferencia guardada), menú móvil (incluido el cambio a escritorio), `BotonIcono`, `Tarjeta`, `EncabezadoPagina`, campana, modales, avisos, tabla, paginación, filtros, formulario y estado de servicios. `src/test/simularSalud.ts` sustituye `fetch` para que ninguna prueba use la red. Con la issue 04 son 375 pruebas en 34 archivos, que cubren productos, proveedores, catálogos, movimientos, filtros en la URL, orden, búsqueda automática, pestañas, chips de filtros, paginación con tamaño de página y cantidades. Con la issue 05 son 410 pruebas en 37 archivos: la validación del archivo antes de subirlo, la carga por arrastre y por selección, el listado por estado, la pantalla de revisión (documento, datos leídos, líneas, coincidencias, avisos, fallos del servicio) y la fecha sin hora de la factura. `src/test/datosEntradas.ts` añade los constructores de las entradas. `src/test/simularApi.ts` simula la API con una tabla de rutas y `src/test/datosInventario.ts` tiene datos ficticios con la forma de los esquemas.

Accesibilidad adicional:

- El foco usa `outline: 2px solid transparent` además del halo: en Alto contraste de Windows (`forced-colors`) el navegador elimina las sombras y pinta el contorno.
- Abierto en móvil, el menú es un panel modal (`role="dialog"`, `aria-modal`); el resto de la página, incluido el enlace de salto, queda inerte. Al pasar a escritorio se cierra.
- Al navegar, el foco pasa a `main#contenido` sin anillo sobre la hoja. Las redirecciones (`/` → `/dashboard`) no mueven el foco.
- El estado de servicios distingue "Sin conexión con el servidor" (sin respuesta) de "El servidor respondió con un error" (respuesta 5xx o inválida).

---

## Entradas de inventario — issue 05 (RF-19 a RF-27)

Dos pantallas: el archivador de facturas y la mesa de revisión.

### Listado (`/entradas`)

La **bandeja de recepción** va arriba, antes que la tabla: lo primero que se hace aquí es dejar una factura que acaba de llegar con la mercancía. No es el rectángulo de línea discontinua con una nube de todas partes; es una bandeja de papel con el filo de tinta del menú a la izquierda, como la ficha de kárdex. Al arrastrar un archivo encima, el filo se vuelve cinta de señalización amarilla —el mismo amarillo del anillo de foco— y la bandeja "se abre" para recibir. Se puede arrastrar y soltar o elegir el archivo: en una tableta junto a la mercancía, lo segundo es lo único cómodo.

Debajo, el archivador de siempre: pestañas por estado (Por revisar, Sin procesar, Historial y Canceladas; el historial son solo las confirmadas y las canceladas tienen su propia pestaña), búsqueda por número de factura o nombre del archivo, orden y paginación, todo en la URL. La columna Documento lleva el número y, debajo, el nombre del archivo original.

Un archivo que ya está en otra entrada abre «Este archivo ya se cargó antes», con «Cargar de todos modos» o «Cancelar»; al cancelar no se guarda nada. Las entradas sin confirmar se cancelan desde su fila, y las que aún no se han leído, también desde la cabecera de su pantalla.

### Revisión (`/entradas/:id`)

El documento a la izquierda y lo que se leyó de él a la derecha, para comparar sin cambiar de pantalla (RF-27). Por debajo de 68 rem las columnas se apilan y el documento va primero: sin verlo no se revisa nada.

- **Visor:** una lámina de papel sobre la mesa de cemento. Las imágenes se muestran tal cual; los PDF, en el visor del propio navegador (`<object>`), sin traer una biblioteca de PDF al paquete. Incrustado se ve la hoja al ancho del recuadro, con la barra de herramientas del visor (zoom, rotación, impresión) y sin miniaturas (`#navpanes=0&view=FitH`). Si el navegador no lo dibuja, queda el enlace para abrirlo aparte. El archivo se pide al backend con la cookie de sesión.
- **Datos leídos:** rótulos en versalitas DIN, como los campos impresos de un talonario. En el borrador, subtotal, impuesto y total van en una franja de solo lectura, calculados de las líneas incluidas; el único importe que se escribe es el descuento global.
- **Líneas:** una tabla con el concepto, las cifras a la derecha y una columna "En el catálogo" que dice, con insignia y una frase, si el producto ya está registrado, si hay varios parecidos o si es nuevo.

**«No legible», nunca un cero.** Es la regla de esta pantalla. En el contrato (PRD §8.1) `null` significa «no se pudo leer», y escribirlo como `0.00` sería inventar un dato. Todo valor ausente se escribe «No legible» en gris y cursiva, y quien revisa distingue de un vistazo un total de cero de un total que no se leyó. Lo mismo con el proveedor: si la factura no dejó leer el nombre, el campo lo dice en lugar de quedarse en blanco.

Lo que la IA anotó mientras leía (`advertencias`) se presenta como **"Anotación de la lectura"**, en tono de advertencia, no de error: la factura sí se leyó. El fallo del servicio de lectura es otra cosa y se muestra aparte, con un botón para reintentar. Cada anotación lleva una «x» («Quitar la anotación») que la oculta de forma permanente; los demás avisos no la tienen porque siguen vigentes hasta resolverse.

Nada de esta pantalla guarda cambios. El botón primario es **"Leer con IA"** (o "Volver a leer con IA" si ya se leyó): la lectura se pide a mano, no ocurre al cargar el archivo, para no gastar una llamada sin querer (RNF-13). Corregir líneas y confirmar la entrada son la issue 06.

| Pieza | Función |
|---|---|
| `ZonaCarga` | Bandeja de recepción: arrastrar y soltar o elegir archivo, con la validación de formato y tamaño del navegador |
| `VisorDocumento` | El documento original con su pie de ficha (nombre, formato, tamaño, ampliar, descargar) |
| `DatoLeido` / `ValorLeido` | Un dato leído con su rótulo; escribe «No legible» cuando falta |
| `TablaLineasLeidas` | Las líneas de la factura y lo que el catálogo tiene registrado |
| `InsigniasEntrada` | Estado de la entrada, coincidencia con el catálogo y marca de promoción |

## Revisión, confirmación y facturas — issue 06 (RF-27 a RF-39)

La mesa de revisión deja de ser un informe y pasa a ser **un formulario sobre el albarán**: el documento sigue a la izquierda, y a la derecha cada dato se corrige donde está escrito, sin diálogos ni modo edición.

### Corrección en el sitio (`/entradas/:id`)

- **`CampoRevision`** es el campo de esta pantalla: línea de escritura sola, sin caja. Guarda **al salir del campo** y solo si el valor cambió; `Intro` sale del campo, `Escape` revierte. Vacío significa `null`, no cero.
- El valor que manda es **el del servidor**: cada corrección devuelve la entrada recalculada y la pantalla se redibuja con ella. No hay estado local que pueda discrepar de lo guardado.
- **«No legible» frente a «Sin dato».** Un hueco en una factura que se leyó es una lectura fallida; en una entrada escrita a mano nadie intentó leer nada. La pantalla distingue las dos cosas en lugar de decir siempre lo mismo.
- **`TablaRevision`** presenta las líneas como un renglón cada una (ver «Cuarta revisión» más abajo). La variación se escribe con palabra e icono, nunca solo con color: «Sube +12 %», «Baja −8 %», «Primer costo». Sin costo anterior, **`N/D`** (RN-13).
- Una línea leída del documento **se excluye**, no se borra: queda tachada en gris con su insignia «Excluida», porque sigue estando en la factura. Las escritas a mano sí se borran (RF-30).
- **`DialogoProductoLinea`** resuelve el producto de una línea: buscar en el catálogo o proponer uno nuevo, en dos pestañas. La propuesta dice explícitamente que el producto **se creará al confirmar**, y el selector de proveedor hace lo mismo (RF-29).

### Cuarta revisión (2026-12-09), a pedido de la dirección: la revisión como tabla

La ficha por línea medía **265 px** y una factura de doce renglones ocupaba 3 317 px de lista y 4 944 px de página: casi cinco pantallas para revisar un albarán. Con el catálogo real cargado se vio que la revisión no se lee, **se recorre**. `LineaRevision` se retira y `TablaRevision` la sustituye: **51 px por renglón** y la misma factura en 803 px de tabla y 2 319 px de página, que caben de un vistazo.

**Tres tintas**, que es lo que de verdad hay que distinguir en esta pantalla:

| Registro | Tratamiento |
|---|---|
| Leído de la factura | grafito sobre papel, sin marco: es una transcripción |
| Editable | la celda enseña su filete azul calco al pasar por encima y al enfocar |
| Calculado | en azul, bajo la cifra de la que sale, y solo cuando difiere de ella |

**El filete del margen.** Cada renglón lleva 3 px de color a la izquierda con el estado de la línea —verde «lista», ámbar «pendiente», gris «excluida»—. Recorrer el margen con la vista dice qué falta sin leer una palabra; es el margen del albarán y el único gesto llamativo de la pantalla.

**Contadores que filtran.** `12 líneas · 11 pendientes · 0 listas · 1 excluida`, y cada ficha deja a la vista solo ese grupo. Con una factura larga, la revisión es vaciar la cuenta de pendientes. **El estado sale de los requisitos del backend**, no de una regla repetida en el navegador: «pendientes» es exactamente lo que impide confirmar (AGENTS §5). Un grupo en cero se queda como dato y no se ofrece como filtro.

**Qué se ve y qué se despliega.** En el renglón, cada dato una sola vez y centrado (salvo el concepto): concepto y producto, cantidad, unidad, factor, costo unitario, importe y clasificación. El descuento tiene columna solo si alguna línea lo trae; si no, se escribe en el despliegue. Las unidades que entran y el costo neto aparecen en azul bajo la cantidad o el costo solo cuando son distintos (RF-32). Al desplegar un renglón: las cifras del costo (ver «Quinta revisión»), existencias antes → después y lo que la IA anotó. El **factor se queda a la vista** aunque sea un dato secundario, porque sin él no se puede confirmar (RN-05) y esconder un campo obligatorio tras un desplegable es lo que vuelve penosos los sistemas de este tipo. Desde el 2026-12-10 el factor y la clasificación llegan con un **valor por omisión que calcula el backend** (`factor_efectivo`, `tipo_costo_efectivo`): la casilla del factor enseña como texto de ayuda el `1` que se aplicaría cuando la factura vende por unidad o ya viene en la unidad base, y el selector de clasificación abre en «Costo normal (por omisión)» mientras la línea no tenga descuento. Las dos siguen siendo editables y lo que la persona escriba manda; lo que desaparece es tener que escribir dos veces por línea lo que no había que decidir.

### Quinta revisión (2026-12-12), a pedido de la dirección: lo reconocido no se vuelve a preguntar

Tres cambios en la misma tabla, todos con componentes que ya existían.

**El producto reconocido llega asociado.** Las líneas que el catálogo identifica sin ambigüedad aparecen con su producto enlazado y el botón «Cambiar», no con «Sugerido: GEN-006 · …» y un «Elegir» que solo servía para repetir lo que la pantalla ya decía. Quien decide sigue decidiendo: cambiar el producto, darlo de alta como nuevo o excluir la línea se hace desde el mismo renglón, sin diálogos de confirmación añadidos. Lo que el catálogo no reconoce, o reconoce a medias, sigue pidiendo que se elija: ahí la decisión es real. Quien lo deja hecho es el backend (ver `architecture.md`); la tabla solo presenta lo que recibe.

**Marca de variación en la columna del costo.** Bajo el costo unitario, y solo cuando el costo se movió: `↗ +4,57 %` en rojo sello, `↘ −5,37 %` en verde conforme, «Nuevo» en gris cuando el producto no tenía costo anterior. Si el costo es el de siempre, el renglón no dice nada: la ausencia de marca ya es la respuesta, y en una factura de cuarenta renglones las marcas que se ven son exactamente las que hay que mirar. No es solo color —la flecha y el signo dicen lo mismo (PRD §11)—, y no ocupa columna: nada se ensancha.

**La marca es el botón que despliega la fila.** Al abrirla, cuatro cifras rotuladas y un camino: *Costo anterior* · *Costo nuevo* · *Diferencia* (en la misma tinta que la marca) · *Variación* (la insignia «Sube +4,57 %», «Primer costo») · *Historial* con el enlace a las variaciones de costo del producto (RF-43). Sin costo anterior, *Costo anterior* dice «Sin registrar» y el porcentaje es **N/D**, nunca un 0 % inventado (RN-13). Los detalles siguen ocultos por omisión y se cierran donde se abrieron, sin salir de la página.

**El cajón, centrado** (pedido de la dirección, 2026-12-13). El despliegue no es una lista pegada al margen: es una tira de casillas **centrada** bajo su renglón, en papel blanco sobre el fondo tenue de la fila y con un filete fino entre casillas, como las columnas del albarán. Se ve que es un cajón abierto y no otra fila de la tabla, y la vista cae en el centro, que es donde están las cifras del costo. Esas tres —anterior, nuevo y diferencia— van en DIN un punto mayores que el resto, con el anterior en gris: es de dónde se viene, no a dónde se va.

### Sexta revisión (2026-12-13), a pedido de la dirección: contar de uno en uno

**Cantidad y factor llevan contador.** Dos pasos, «−» y «+», a los lados de la casilla, y las flechas ↑ ↓ del teclado hacen lo mismo. Se corrige de uno en uno —una caja de más, un tubo de menos—, que es como se corrige una factura cotejada con el bulto delante; escribir la cifra entera para cambiar un dígito era trabajo de sobra. Un paso guarda al instante, sin esperar a salir del campo: pulsar «+» ya es la decisión tomada. Lo que se escribe a mano sigue guardándose al salir, como el resto de las casillas. En reposo los dos pasos van en el gris del filete —en cuarenta renglones son ochenta botones y ninguno debe competir con las cifras— y toman tinta al acercarse a su casilla. El «−» se apaga cuando la cifra ya está en su suelo: un factor de 0 no convierte nada.

**Cantidad y factor son números enteros** (decisión de la dirección del proyecto, 2026-12-13). El factor responde a «cuántas unidades base trae una de las de la factura» —doce tubos por fardo, veinticinco sacos por paleta—; la cantidad, a cuánto entra al inventario. En SIRA las dos cuentas se hacen en piezas, y las dos pantallas donde se escriben —la tabla de revisión y el alta manual de una línea— avisan igual: «Escribe un número entero, por ejemplo 12». Las columnas siguen siendo `NUMERIC(14,4)` y `NUMERIC(14,6)` y el backend sigue admitiendo decimales: lo que la IA leyó de la factura se presenta tal cual y solo se rechaza lo que se escribe a mano. Consecuencia que conviene tener presente: un producto que se recibe en metros o en kilos ya no admite `100,5` en esta pantalla.

**El cajón, cuando no hay nada que enseñar.** Mientras la línea no tenga producto no hay costo habitual ni existencias de las que partir, y tres casillas diciendo «faltan datos» no son información. En su lugar, una sola casilla —*Falta el producto* · «Elígelo para ver el costo habitual y las existencias de esta línea»— en el sitio donde irán las cifras. Las casillas que sí tienen contenido, como el descuento, siguen ahí: el cajón es uno solo, no dos cajas apiladas. Con el producto elegido y sin costo en la factura, la casilla *Comparación de costo* dice qué falta escribir, en vez del antiguo «Faltan datos».

**Lo que hay que leer, al lado de las cifras.** La nota de línea excluida y lo que la lectura no pudo afirmar dejan de ser texto centrado a todo lo ancho: ocupan la mitad izquierda del cajón, en renglones alineados a la izquierda y a ancho de lectura, cada uno con su tinta —gris lo que informa, ámbar lo que pide una comprobación—, y la tira de cifras va a su derecha. El renglón ya tiene ese ancho; apilar las dos cosas solo estiraba la tabla hacia abajo. Sin notas, la tira se queda centrada; en pantallas estrechas las dos mitades se apilan.

**El pie cierra la cuenta** con la suma de los renglones incluidos, que es el subtotal. Si las líneas no coinciden con lo que imprime la factura, lo dice el aviso «Los totales no cuadran».

La cabecera de columnas se queda fija al desplazar. `CampoRevision` gana una variante compacta —misma lógica de guardado, sin rótulo visible porque lo pone la columna— en lugar de un segundo campo que pudiera discrepar.

### Confirmar y cancelar

`PanelConfirmacion` reúne lo que falta y las dos acciones. La lista de requisitos es **la del backend**: el botón se bloquea con `puede_confirmarse` y el servidor vuelve a comprobarlo todo. Los requisitos de la entrada se enumeran uno a uno; los de las líneas se resumen señalándolas («Completa los datos de 5 líneas: 1, 2, 3, 4 y 5»), porque cada renglón ya enseña sus propios huecos y una factura larga llenaría el panel de puntos repetidos.

Confirmar pide confirmación y dice lo que va a pasar antes de que pase. Al volver, `ResumenConfirmacion` cuenta lo que se registró —cada línea con su cantidad, sus existencias antes y después y su costo—, si se dieron de alta productos o un proveedor, y enlaza con la factura. Si la entrada ya estaba confirmada, lo dice y aclara que **no se volvió a sumar nada**. Cancelar avisa de que no toca el inventario y acepta un motivo.

Una entrada confirmada vuelve a presentarse en solo lectura (RN-09): ni campos, ni botón de confirmar, ni añadir líneas.

### Facturas (`/facturas`, `/facturas/:id`)

El archivador: número, fecha, proveedor, productos, total y estado, con búsqueda, filtros de proveedor, fechas y estado, y orden por fecha, número o total, todo en la URL (RF-39). Los filtros activos se muestran como marcas que se quitan de una en una.

El detalle es la factura tal como quedó registrada: el documento original a la izquierda —con el mismo visor de la revisión, ampliable y descargable (RF-38)— y a la derecha sus datos y sus líneas con **dos lecturas en paralelo**: lo que decía el documento y lo que entró de verdad al inventario. Una factura registrada a mano lo dice en lugar de dejar el hueco del documento vacío.

| Pieza | Función |
|---|---|
| `CampoRevision` | Campo corregible en el sitio, con validación y guardado al salir |
| `DatosEntradaEditables` | Datos de la factura y proveedor de la entrada, corregibles. El proveedor es una ficha con botones; lo calculado va en una franja aparte |
| `DialogoProveedor` | Elegir el proveedor del catálogo o registrar uno nuevo, en pestañas como el diálogo de producto (RF-28, RF-29) |
| `LineaRevision` | Ficha de una línea: producto, cifras y previsualización de lo que entraría |
| `DialogoProductoLinea` | Elegir el producto del catálogo o proponer uno nuevo |
| `PanelConfirmacion` | Requisitos, confirmar, cancelar y resumen de lo registrado |
| `PaginaFacturas` / `PaginaFactura` | Archivador de facturas y detalle con su documento |

## Variaciones de costo — issue 07 (RF-40 a RF-44)

El control de costos no tiene pantalla propia: se integra donde ya se trabajaba con ellos.

### En la revisión de una entrada (RF-32, RF-40, RF-41)

Ya estaba en la issue 06 y no cambia: al desplegar un renglón se ve el costo habitual, el costo nuevo y la variación con palabra e icono —«Sube +12 %», «Baja −8 %», «Sin cambio», «Primer costo»—, nunca solo con color. La clasificación normal/promocional la elige la persona en el selector de la línea, y la elección siempre manda (RN-16). Lo que la línea trae propuesto: **promocional si tiene descuento**, normal si no. **Un descuento es una oferta** (decisión de la dirección del proyecto, 2026-12-13): por eso se da. Como una promoción no sustituye el costo habitual (RN-14), un producto comprado siempre con descuento conserva el costo habitual de la última compra sin descuento, y si nunca tuvo una, se queda sin costo habitual y su variación sigue siendo «Primer costo».

### En la ficha del producto (`/productos/:id`, RF-43, RF-44)

Una sección **Variaciones de costo** entre los códigos de proveedor y el libro mayor de movimientos: primero a qué costo entra la mercancía, después cuánta hay. Es la misma tabla de albarán del resto del sistema, sin voz propia.

**Solo los cambios de precio** (decisión de la dirección del proyecto, 2026-12-12). Toda compra confirmada se sigue registrando —es parte del historial de entradas—, pero una compra al mismo costo no es una variación y llenaría la tabla de filas que no dicen nada. La primera compra sí aparece: es la que explica de dónde salió el costo habitual.

- **Encabezado:** «Compras confirmadas que cambiaron el costo, por *und* y sin impuesto. Las compras al mismo costo no aparecen aquí; quedan registradas en el historial de entradas. Una promoción conserva su costo real, pero no sustituye el costo habitual.» Dice qué se lista —para que nadie busque una compra que no va a encontrar— y las dos cosas que más se malinterpretan: la unidad de comparación (RN-12) y qué hace una promoción (RN-14).
- **Columnas:** Fecha · Proveedor · Origen · Costo anterior · **Costo por \<unidad base\>** · Variación: de qué costo a qué costo, cuánto cambió, cuándo y a quién. El costo pagado es la única cifra en DIN grande: es el dato que se viene a buscar. Ninguna se oculta al estrecharse la tabla; el costo anterior es la mitad de la comparación.
- **Origen** es el enlace a la factura (número y fecha) o a la entrada manual cuando la compra no tuvo documento. Es lo que permite comprobar una variación extraña contra el papel, así que **no se oculta** al estrecharse la tabla.
- **Variación:** el importe con su signo y, debajo, la insignia. Sin costo anterior: *Costo anterior* dice **N/D** y la insignia «Primer costo», sin porcentaje inventado (RN-13). La insignia «Sin cambio» sigue existiendo en la revisión de una entrada, donde sí hace falta avisar de que el costo no se movería; en esta tabla no aparece, porque esas compras no se listan.
- **Promoción:** insignia junto al costo que califica, no en una columna aparte, porque es una propiedad de esa cifra.
- **Filtros:** pestañas Todos / Costos normales / Promociones sobre la tabla, y encima el proveedor y el rango de fechas, que se aplican solos. El día elegido en «Desde» y «Hasta» se envía como el instante en que ese día empieza en la zona del navegador (`lib/fechas.ts`), no como fecha suelta: la columna guarda marcas de tiempo en UTC. El selector de proveedor ofrece **solo a quien vendió este producto**, no el catálogo entero, y no se vacía al filtrar. Los filtros aplicados se muestran como marcas que se quitan de una en una. Viven en el estado de la sección, no en la URL: la ficha del producto ya usa la URL para volver al listado como se dejó.
- **Sin variaciones:** «Sin variaciones de costo. El costo habitual se establece con la primera compra normal que confirmes. A partir de ahí, cada compra que cambie el costo aparece aquí…». Sin filtros ni pestañas que no filtrarían nada. Es la misma idea que la ficha de kárdex, donde el costo habitual dice «Pendiente de la primera compra normal».

---

## Dashboard, alertas y reportes — issue 08 (RF-03 a RF-08, RF-45 a RF-47)

### Dashboard (`/dashboard`)

**El orden de la pantalla es el de la urgencia, no el del PRD.** Quien entra por la mañana no
viene a leer totales: viene a ver qué falta. Primero **Reabastecimiento**, después el
**Recuento del inventario** y la **Distribución por estado**, y abajo lo que pasó
últimamente (facturas y variaciones recientes). Cinco tarjetas en una rejilla de áreas
declaradas, que se apila en una columna por debajo de 1100 px.

- **Reabastecimiento** resuelve RF-06 **y** RF-07 en un solo bloque. Cada renglón es el
  producto (nombre y código, enlace a su ficha), su carril y sus cifras: «15 de 20 sco». El
  carril se lee como una **varilla de medir**: la línea de puntos es el punto de reorden del
  producto y está siempre en el mismo sitio del carril, así que de un vistazo se ve quién
  está más lejos de alcanzarlo. Lo que se compara entre renglones es la distancia al umbral
  **propio** de cada producto, no las cantidades, que están en unidades distintas (no se
  comparan sacos con varillas). El gráfico y el listado serían los mismos productos con los
  mismos números: tenerlos dos veces solo daría ocasión de que un día no coincidan.
- **Recuento del inventario** es una **hoja de recuento**, un renglón por cifra, con los
  desgloses (disponibles, por reabastecer, agotados) escritos un paso adentro, bajo
  «Productos activos». Cada renglón es un enlace a su módulo **con el filtro ya aplicado**,
  que es lo que se quiere hacer después de leer la cifra (RF-03, RF-04).
- **Distribución por estado** (RF-05) es una **cinta medidora**: una sola barra continua con
  un tramo proporcional por estado y una leyenda con icono, texto, cantidad y porcentaje. La
  pregunta al entrar no es «qué porcentaje es cada estado», es «cuánto del almacén está en
  orden y cuánto no», y eso se lee en una barra; un anillo obligaría a comparar ángulos. Cada
  tramo y cada renglón de la leyenda abren Productos con ese estado filtrado.
- **Facturas recientes** (RF-04) es la **columna de importes de un albarán, medida**: bajo
  cada total se dibuja una regla proporcional, desde el margen derecho hacia dentro, a escala
  de la mayor de las facturas listadas. Así «cuál fue la compra grande de estos días» se
  contesta sin leer cinco cifras seguidas, y la columna de totales se sigue leyendo como
  siempre. La escala es la de esas filas, no la del histórico: son las últimas registradas, no
  un total del mes. Un total que no se pudo leer **no dibuja regla** —no vale cero— y lo dice
  con palabras (RF-26).
- **Variaciones de costo recientes** (RF-04, RF-43) se dibujan sobre un **eje de cero**: la
  línea de puntos del centro es el costo que no se movió, lo que subió crece hacia la derecha
  en rojo y lo que bajó hacia la izquierda en verde, a escala de la mayor variación listada.
  Es la misma línea discontinua que marca el punto de reorden en el bloque de arriba: en este
  tablero una línea de puntos significa siempre «el valor que hay que mirar». Bajo la barra
  van el porcentaje con su signo y la diferencia en dinero, de modo que el dato se lee también
  sin el gráfico (PRD §11); sin costo anterior con el que comparar no hay barra y el
  porcentaje es **N/D**, nunca un 0 % inventado (RN-13), y una promoción se mide en tinta de
  acción, no en rojo, porque no sustituye al costo habitual (RN-14). La insignia de la
  variación se reserva para lo que la barra no puede decir —«Primer costo», «Sin cambio»,
  «Promoción»—: repetir «Sube +20 %» junto a «+20 %» sería la misma frase dos veces.
- **Sin alertas** la tarjeta lo dice con una frase y una marca de conforme, no con un hueco:
  «Todas las existencias están por encima de su punto de reorden. Las alertas aparecen aquí y
  en la campana en cuanto un movimiento las haga bajar.»
- **Con el catálogo vacío** no se muestran ceros: la pantalla invita a dar de alta el
  catálogo (AGENTS §1.3).
- **Una sola consulta** (`GET /dashboard`) y un botón «Actualizar» que recarga el tablero y la
  campana juntos: las dos miran las mismas existencias.

### Campana de alertas (RF-08)

La campana de la barra superior, que desde la issue 03 existía sin fuente, ya muestra las
alertas reales. El contador es el **total** de alertas vigentes (hasta «99+»), no la longitud
de la lista: el panel enseña las más urgentes y el pie dice «Se muestran las N más urgentes de
M» con enlaces a los listados filtrados. Cada alerta lleva el nombre del producto, su
situación redactada —«Sin existencias · punto de reorden 20 sco» o «15 sco · faltan 5 sco para
el punto de reorden»— y su insignia **Crítica** o **Advertencia**, con icono y texto: el nivel
nunca depende solo del color. Al pulsarla se abre la ficha del producto, que es donde se
registra la reposición. Si la consulta falla no hay contador y el panel lo dice; nunca se
muestra un 0 que parecería «todo en orden».

**Aviso de cambio de estado (RN-22).** Una salida, un ajuste o una entrada confirmada que
cruce el punto de reorden lo dice en un aviso aparte del de la operación: «Cemento gris quedó
agotado — Tiene una alerta crítica en la campana hasta que vuelva a haber existencias», o «…
superó su punto de reorden — Su alerta de reabastecimiento se resolvió y sale de la campana».
Una confirmación que cambie varios productos **resume en un aviso** en lugar de apilar uno por
línea, que es la forma segura de que no se lea ninguno. Los dos estados los devuelve el
backend: la interfaz no compara existencias con el umbral (RN-25).

### Reportes (`/reportes`)

**Cuatro reportes independientes en una sola pantalla**, en las mismas pestañas de archivador que
separan vistas en Productos y en Facturas: son cuatro consultas con sus propios filtros, y el menú lateral tiene una sola entrada «Reportes» (PRD §11). Bajo las pestañas, una
línea dice qué registros entran en el reporte que se está viendo; un reporte que no dice qué
cuenta se interpreta mal. Los filtros viven en la URL, así que un reporte filtrado se puede
guardar, enviar o reabrir con Atrás, y es así como llega el enlace del dashboard
(`/reportes?tipo=variaciones`). Cambiar de pestaña **no arrastra** los filtros de la anterior:
la categoría del inventario no significa nada en el de facturas.

- **Inventario** (RF-45): código, producto, categoría, existencias, punto de reorden,
  costo habitual y estado. Pestañas por estado —la pregunta con la que se abre el reporte es
  «qué hay que comprar»— y filtros de categoría y proveedor que se aplican solos. Sin costo
  habitual se escribe «Sin registrar», nunca un 0 (RN-15).
- **Entradas de inventario** (RF-46): todas las entradas manuales y por factura, incluidos borradores y canceladas. Columnas de entrada, origen, número de factura cuando existe, fecha de registro, proveedor, líneas, total y estado. Filtros de proveedor, producto, origen, estado y período local de registro; enlace al detalle de la entrada.
- **Facturas** (RF-46): solo facturas confirmadas o revertidas. Los filtros son proveedor, producto y período de la fecha impresa. Una captura manual con número se incluye aunque no haya adjunto; una entrada sin factura se consulta en Entradas.
- **Variaciones de costos** (RF-47): las columnas de la ficha del producto, escritas una sola
  vez en `features/costos`, más la columna del producto, porque aquí cada fila es de uno
  distinto. Pestañas Todas / Costos normales / Promociones y filtros de producto, proveedor y
  período.
- Las fechas se **aplican al pulsar**, no en cada tecla: un rango a medio escribir («desde» sin
  «hasta») devolvería un reporte que nadie pidió. Un rango invertido se avisa junto al campo y
  no se consulta.
- **Exportar a PDF o a Excel (RF-48):** un solo botón «Exportar» en la cabecera, con las dos
  opciones en un menú y una línea que dice qué se lleva: «Incluye todos los registros con los
  filtros aplicados». Es **un botón y no dos** porque el formato es una variante de la misma
  acción, no dos acciones distintas; y no hay diálogo de confirmación, porque descargar un
  archivo no destruye nada. Mientras se prepara, el botón lo dice («Preparando PDF…») y no
  admite un segundo clic: un reporte de miles de filas tarda, y dos descargas iguales no
  ayudan a nadie. El menú se cierra con Escape, con un clic fuera o al salir el foco, y el foco
  vuelve al botón. Un fallo se dice en un aviso, en español, y se puede reintentar sin recargar
  la pantalla.
- **Lo que se exporta es el reporte, no la página.** La descarga vuelve a consultar sin
  paginación: un filtro que da 300 filas exporta 300 aunque en pantalla se vean 20. El PDF
  lleva el encabezado de SIRA, la fecha de generación con su zona y los filtros escritos en
  palabras; el Excel, las mismas cabeceras, el encabezado congelado, autofiltro y formatos
  numéricos de verdad, para poder ordenar y sumar sin reescribir nada.

### Segunda revisión del dashboard (2026-12-13), a pedido de la dirección

- **Reabastecimiento dibuja lo que se puede medir.** Las barras son las de los productos por
  reabastecer, donde la distancia al punto de reorden dice cuánto falta; los agotados están en
  cero y su barra siempre mediría lo mismo, así que se enumeran como fichas con su nombre,
  encima del gráfico y enlazadas a su ficha. El contador «N agotados» y el enlace al listado
  completo no cambian, de modo que nada desaparece de la pantalla: cambia la forma de leerlo.
- **Inversión por proveedor** (RF-04), en el sitio que dejó la evolución de costos: una barra
  por proveedor con lo que suman sus facturas confirmadas, medida contra el que más suma, con
  el importe al lado y enlace a sus facturas. Es la pregunta «a quién le estamos comprando»,
  que antes solo se podía contestar sumando a mano en el reporte de facturas.
- **Fuera «Evolución de costos».** Tenía buscador, selector de producto y selector de tipo de
  costo: tres controles y una serie que había que elegir antes de ver nada, es decir, una
  pantalla de análisis dentro del panel. El historial completo sigue en la ficha del producto y
  en el reporte de variaciones; el dashboard conserva el eje de variaciones recientes.
- **Menos texto.** Se retiraron las descripciones de las tarjetas, los pies explicativos
  («Mostrando 4 de 12 alertas…», «Conteo de registros · Todos los períodos») y el selector de
  prioridad. El título de la tarjeta y el propio gráfico ya dicen lo que decía el párrafo; lo
  que no se puede deducir mirando —qué es la línea de puntos— se queda, porque eso sí hace
  falta.

### Revisión del plan frente a los valores por defecto (skill `frontend-design`)

Novena pasada (dashboard y reportes, issue 08):

| Primera idea | Por qué era genérica | Decisión final |
|---|---|---|
| Fila de cuatro tarjetas de indicadores arriba del dashboard (número grande, etiqueta pequeña) | Rasgo 4 y el héroe por defecto; ya se rechazó dos veces en este sistema (ficha de kárdex, pestañas de archivador) | **Hoja de recuento**: un renglón por cifra, los desgloses sangrados, cada renglón enlazado a su módulo con el filtro aplicado |
| Anillo (dónut) para la distribución por estado | Es el gráfico que sale en cualquier panel; obliga a comparar ángulos | **Cinta medidora**: una barra continua con tramos proporcionales y leyenda con cifra y porcentaje |
| Barras de existencias con la escala de cada producto | Comparar sacos con varillas no significa nada | Carril con la **marca del punto de reorden siempre en el mismo sitio**: se compara la distancia al umbral propio |
| Un gráfico de reorden y, debajo, la lista de productos a reabastecer | Los mismos productos y los mismos números dos veces en la misma pantalla | Un solo bloque: producto, carril, cifras e insignia en cada renglón |
| Instalar una biblioteca de gráficos (Recharts, Chart.js) | Dependencia nueva para dos gráficos sencillos, y la elección está pendiente de la dirección (AGENTS §13.4) | CSS y aritmética en `BigInt`, con la misma precisión que el resto de las cantidades (RN-18) |
| Un reporte por proveedor y otro por categoría, además de los tres | Amplía el alcance del PRD §5.9 | Proveedor y categoría son **filtros** de los tres reportes; las rutas vigentes se limitan a los cuatro reportes autorizados |
| Una pantalla por reporte en el menú lateral | Inventa módulos que el PRD §11 no tiene | Una pantalla con pestañas de archivador, el patrón que ya usan Productos y Facturas |
| Alertas con una «X» para descartarlas y un «marcar como leídas» | Sugiere que una alerta es un registro que se gestiona | Las alertas se calculan en consulta y se resuelven reponiendo existencias (RN-23, RN-24): no hay nada que descartar |

Décima pasada (más gráficos en el dashboard, a petición de la dirección del proyecto):

| Primera idea | Por qué era genérica | Decisión final |
|---|---|---|
| Añadir un gráfico de compras por mes y otro de valor del inventario | Son indicadores que el PRD no pide (RF-03 a RF-07) y exigirían consultas nuevas: ampliar el alcance por iniciativa propia (AGENTS §1, §12) | Se queda **fuera**; se escala a la dirección del proyecto como decisión de alcance |
| Barras verticales y un donut más para llenar la pantalla | Un tablero se satura cuando cada bloque pide la misma atención; lo urgente deja de destacar | Los dos gráficos nuevos van **dentro de las tarjetas que ya existían**, sin crear superficies nuevas, y se dibujan discretos: lo urgente sigue siendo Reabastecimiento |
| Una paleta de colores por serie para las variaciones | El color por serie no significa nada aquí: lo que importa es si subió o bajó | **Rojo sello / verde conforme** por sentido, azul calco para las promociones, y siempre con el porcentaje con signo al lado |
| Reutilizar el carril del reorden tal cual para las variaciones | La escala del reorden empieza en cero; una variación tiene dos lados | **Eje de cero** en el centro, con la misma línea de puntos del reorden: un solo vocabulario gráfico en todo el tablero |
# Rediseño visual del dashboard — 13 de diciembre de 2026

Solicitud de dirección: priorizar gráficos interactivos y redistribuir indicadores sin cambiar reglas (RF-03 a RF-08, RF-43). Sustituye las decisiones anteriores del dashboard sobre ausencia de KPI y cinta en vez de dona.

Plan visual revisado con `frontend-design`: azul tinta #14234a para jerarquía, azul calco #2952c4 para actividad, verde #2b6b3c para disponible, ámbar #b58a12 para reorden, rojo #b0301e para agotados y papel #fcfcfb. Se conserva Bahnschrift para títulos/cifras y Segoe UI para lectura. Evitar una cuadrícula de tarjetas idénticas: un recuento horizontal compacto precede una composición asimétrica con dona y barras de atención; actividad y evolución quedan debajo. Alineación izquierda, cifras tabulares y leyendas siempre visibles.

```
Indicadores enlazados: catálogo / estados / proveedores / facturas
Dona de estados       | Barras de existencias y punto de reorden
Entradas por estado   | Evolución de costos por producto
Facturas recientes    | Variaciones recientes
```

Interacción: segmentos y leyendas enlazan a filtros; barras muestran detalle al enfocar o pasar el puntero; filtro de prioridad en reorden; selector de producto y tipo en evolución. Los datos provienen de los endpoints existentes, con PostgreSQL como origen: `/dashboard`, `/entradas/conteos`, `/productos` (búsqueda) y `/productos/{id}/costos`. El histórico muestra hasta 30 registros recientes del historial de variaciones del producto elegido (incluye primer costo y promociones; omite compras normales sin cambio), con moneda y unidad, sin unir tipos ni monedas distintas. Los porcentajes nulos siguen siendo N/D y las promociones no sustituyen costos habituales. No se añaden dependencias, datos de demostración ni escrituras de inventario.
