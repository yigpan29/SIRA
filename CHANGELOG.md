# Changelog

Formato basado en [Keep a Changelog](https://keepachangelog.com/es-ES/1.1.0/). Cada entrada indica la issue de origen.

## [Sin publicar]

### Cambiado — Reportes independientes y consulta de canceladas (issues 06 y 08, 2026-12-14)

- Cuatro reportes: Inventario, Entradas de inventario, Facturas y Variaciones de costos, conservando el diseño y las exportaciones PDF y Excel.
- Entradas reúne todas las entradas manuales y por factura; filtra por proveedor, producto, origen, estado y fecha de registro, con paginación y orden por fecha.
- Facturas incluye únicamente documentos registrados (confirmados o revertidos). Una captura manual con número se conserva aunque no tenga adjunto; una entrada sin factura queda fuera del módulo y del reporte de Facturas.
- Pantalla y exportación comparten consulta y filtros; las exportaciones incluyen el resultado completo. No hay cambios de esquema ni dependencias nuevas.
- Pestaña Canceladas en Entradas para consultar los registros que antes solo figuraban en el recuento.
- Cambios locales pendientes de revisión humana, sin commits ni push.


### Revisado — Coherencia documental y registro de IA (issue 10, 2026-12-13)

- Registro de contribuciones de Claude reorganizado por modelos, roles, skills,
  actividades, resultados y decisiones humanas; añadido `ai-log.md` para interacciones.
- Outcome ampliado con problema, objetivo y resultados esperados. Modelo corregido
  para reflejar asociaciones preseleccionadas y rastro monetario en JSONB.
- API y arquitectura completadas con validación monetaria, revisión manual y segunda
  lectura selectiva ya existentes; 51 operaciones OpenAPI contrastadas sin diferencias.
- Discrepancias de segunda lectura y clasificación por descuento frente a RNF-13 y
  RN-16 señaladas para decisión humana. Sin cambios funcionales ni nuevas suites.
- Entrega actualizada con el commit documental humano `c8676ed`; ajustes posteriores
  pendientes de revisión y commit manual.

### Documentado — Preparación de entregables (issue 10, 2026-12-13)

- README actualizado con estado real, instalación local, configuración, pruebas y
  procedimiento de respaldo/restauración conjunta en un proyecto aislado.
- Outcome y reglas de negocio añadidos; arquitectura revisada con `architecture-patterns`,
  diagrama final con MCP y modelo de datos actualizado a las seis migraciones.
- API contrastada con 51 operaciones OpenAPI. Matriz de aceptación global, inventario
  de entregables, trazabilidad Git/GitHub y guion de demostración consolidados.
- Evidencia conservada: backend **845**, frontend **611** y MCP **26** pruebas aprobadas;
  tipado, lint y build correctos. Restauración aislada de SQL y ocho documentos verificada.
- Sin nuevas funcionalidades, despliegue externo, commits ni operaciones de publicación.
  Revisión humana, evidencia de revisión de PR y ensayo final de presentación pendientes.

### Corregido — Consulta de auditoría (issue 09)

- Los campos modificados del listado y del detalle cuentan solo los valores anteriores
  que cambiaron. Los datos de un alta y los metadatos de una operación permanecen
  visibles sin destacarse como modificaciones (RF-50).
- La búsqueda admite caracteres numéricos no decimales, como `²`, sin intentar
  convertirlos en identificadores ni provocar un error interno (RF-51).
- Pruebas de regresión para las altas, las salidas y sus marcas de cambio en la interfaz.

### Cambiado — Facturas canceladas visibles, descuento en 0 y menos pasos en la revisión (issue 08, 2026-12-13)

Tres ajustes pedidos por la dirección del proyecto sobre lo ya implementado.

- **El listado y el reporte de facturas muestran también las canceladas.** Antes se
  escondían salvo que se filtrara por ese estado, así que una cancelación desaparecía del
  módulo donde se la busca. El filtro de estado sigue ahí para aislarlas o excluirlas, y la
  fila cancelada se dibuja atenuada (RF-34, RF-39). Los importes del dashboard no cambian:
  solo suman facturas confirmadas.
- **Un descuento que la factura no trae se muestra como 0**, no como «Sin dato», en la
  revisión de la entrada, en los datos generales y en el detalle de la factura. Es lo que
  ya hacía el cálculo del costo neto (RN-12). El contrato de extracción no cambia: para la
  IA, ausente sigue siendo `null`, nunca cero (PRD §8.1).
- **La asociación automática de productos reconocidos mira el mismo proveedor que la
  pantalla de revisión.** Si el proveedor está solo sugerido por coincidencia exacta y
  nadie lo ha elegido todavía, la revisión encontraba el producto por el código de ese
  proveedor pero la asociación no lo asociaba, y la línea pedía «Elegir» algo que el
  sistema ya reconocía (RF-23, RF-28). El criterio vive ahora una sola vez, en
  `entradas.proveedor_efectivo`.


### Añadido — Datos de demostración: fichas completas y compras con variaciones (issue 08, 2026-12-13)

`python -m app.sembrar_demostracion` deja la instalación con volumen suficiente para
enseñarla: cada producto registrado con su descripción, su categoría y su punto de reorden,
y un historial de compras del que salen las variaciones de costo del dashboard y del
reporte de variaciones.

- **Escribe con los servicios de la aplicación, no en la base de datos.** Las compras se
  registran como entradas manuales con factura y se **confirman**, que es lo único que mueve
  existencias y escribe costos (RN-02, RN-12); las existencias se dejan en la cifra declarada
  con una salida de almacén (RF-13). Ninguna cifra de pantalla está escrita a mano.
- **Cuatro categorías nuevas** —Adhesivos y selladores, Fijaciones, Jardinería y riego y
  Seguridad— y la reclasificación de lo que estaba donde no correspondía (el sellador
  acrílico y el pegamento de PVC salieron de «Pinturas» y «Herramientas»).
- **Doce compras a cuatro proveedores**, repartidas entre septiembre y diciembre de 2026, con
  tres compras por producto: la primera fija el costo habitual y las siguientes producen la
  variación. Siete llegan en promoción, que queda en el historial y **no** sustituye el costo
  habitual (RN-14).
- Es **idempotente**: una factura ya registrada para ese proveedor se omite (RN-06). Un
  producto desactivado no se compra ni se reactiva: eso lo decide quien lleva el catálogo
  (RN-08).
- Los datos están en `backend/app/datos/demostracion.json` y son **ficticios**; el propio
  archivo lo dice. Son datos de demostración, no funcionalidad simulada: las cifras las
  siguen calculando los servicios de verdad.

### Añadido — Exportación de los reportes a PDF y Excel (issue 08, RF-48, 2026-12-13)

Los tres reportes se descargan en PDF y en Excel desde un **único botón «Exportar»** en la
cabecera de la pantalla, con las dos opciones y una nota de qué se lleva: «Incluye todos los
registros con los filtros aplicados».

- **Se exporta el reporte, no la página.** La descarga vuelve a consultar sin paginación, así
  que un filtro que devuelve 300 filas exporta 300, aunque en pantalla se vean 20.
- **PDF** con encabezado de SIRA, fecha y hora de generación con su zona horaria, los filtros
  aplicados escritos en palabras («Categoría: Herramientas (n.º 3) | Desde: 01/12/2026
  (incluido)») y una tabla que repite el encabezado en cada página, con pie y numeración. En
  apaisado, y en A3 cuando el reporte tiene más de diez columnas.
- **Excel** con las mismas cinco líneas de cabecera, encabezados fijos (`A8` congelada),
  autofiltro, anchos por columna y **formato numérico de verdad**: importes con dos decimales,
  costos y cantidades con cuatro, porcentajes con signo y fechas como fechas, de modo que la
  hoja se puede ordenar y sumar sin reescribir nada. Un dato ausente es `N/D`, nunca un cero.
- Todo texto que venga de un proveedor o un producto se escribe como texto, nunca como
  fórmula.
- Un reporte sin filas se exporta igual: documento válido, con encabezados y la frase «No se
  encontraron registros con los filtros aplicados».

**Nuevas rutas de API:** `GET /reportes/inventario/exportar`, `GET /reportes/facturas/exportar`
y `GET /reportes/variaciones-costo/exportar`, con `formato` (`pdf` o `xlsx`) y `zona_horaria`,
además de los mismos filtros del reporte.

**Dependencias nuevas:** `reportlab` (PDF con tablas multipágina) y `openpyxl` (Excel con
formatos numéricos), exigidas por RF-48; `pypdf` solo para las pruebas.

### Cambiado — El dashboard, más visual y sin texto de más (issue 08, 2026-12-13)

A pedido de la dirección del proyecto:

- **Reabastecimiento dibuja las barras de los productos por reabastecer.** La barra de un
  agotado siempre mide cero y, con muchos agotados, desplazaba del gráfico justo a los
  productos cuya barra dice algo. Los agotados se enumeran ahora como fichas con su nombre,
  enlazadas a su ficha, encima del gráfico; el contador y el enlace al listado completo no
  cambian.
- **Añadida la «Inversión por proveedor»** (RF-04): cuánto suman las facturas confirmadas de
  cada proveedor, hasta seis, de mayor a menor, con la barra medida contra el que más suma y el
  importe al lado. Enlaza al reporte de facturas y cada proveedor a sus facturas.
- **Retirada la «Evolución de costos»** del dashboard: era una pantalla de análisis dentro del
  panel —con buscador, selector de producto y selector de tipo de costo— y el historial
  completo sigue estando en la ficha de cada producto y en el reporte de variaciones.
- **Menos texto:** se retiraron las descripciones de las tarjetas, los pies explicativos y el
  selector de prioridad, que repetían lo que la propia tarjeta ya enseña.

### Añadido — Dashboard, puntos de reorden, alertas y reportes (issue 08, 2026-12-13)

**Dashboard (`/dashboard`, RF-03 a RF-07).** Primera pantalla de la aplicación, ordenada por
urgencia y no por el orden del PRD: qué hay que reabastecer hoy, después el recuento del
catálogo y la distribución por estado, y al final las facturas y las variaciones de costo
recientes. Todo llega en **una sola consulta**, así que las cifras, los gráficos y las listas
corresponden al mismo instante de la base de datos.

- **Recuento del inventario:** productos activos con su desglose (disponibles, por reabastecer,
  agotados), proveedores activos y facturas registradas. Cada renglón abre su módulo **con el
  filtro ya aplicado**.
- **Distribución por estado:** una cinta con un tramo proporcional por estado, con cifra y
  porcentaje; cada tramo abre Productos con ese estado filtrado.
- **Existencias frente al punto de reorden:** un carril por producto, con la marca del umbral
  siempre en el mismo sitio, sus cifras («15 de 20 sco») y el enlace a su ficha. Es a la vez el
  listado de productos que requieren reabastecimiento.
- **Facturas recientes:** bajo cada total, una regla proporcional a escala de la mayor de las
  facturas listadas, para ver cuál fue la compra grande sin leer cifra por cifra. Un total que
  no se pudo leer no dibuja regla.
- **Variaciones de costo recientes:** un eje de cero —la línea de puntos es el costo sin
  cambio— con lo que subió hacia la derecha y lo que bajó hacia la izquierda, a escala de la
  mayor variación listada, con el porcentaje y la diferencia en dinero al lado. Sin costo
  anterior no hay barra y el porcentaje es «N/D» (RN-13); una promoción se mide en tinta de
  acción, no en rojo (RN-14).
- Sin alertas lo dice con una frase; con el catálogo vacío invita a darlo de alta en lugar de
  mostrar ceros.

**Alertas de existencias (RF-08).** La campana de la barra superior, que existía sin fuente
desde la issue 03, ya muestra las alertas reales: contador con el total vigente, las más
urgentes primero (críticas antes que advertencias y, dentro de cada nivel, lo que está más
lejos de su punto de reorden), cada una con su situación redactada y su nivel con icono y
texto, y enlace a la ficha del producto. Una alerta **no se crea ni se descarta**: se calcula
al consultar, hay como máximo una por producto y desaparece sola cuando las existencias
superan el punto de reorden. Los productos desactivados no generan alertas.

- **Aviso de cambio de estado:** una salida, un ajuste o una entrada confirmada que cruce el
  punto de reorden lo dice en un aviso propio, y la campana se actualiza en el momento. Una
  confirmación que cambie varios productos resume en un aviso.

**Reportes (`/reportes`, RF-45 a RF-47).** Los tres del PRD, en pestañas dentro de una sola
pantalla, con sus filtros guardados en la URL:

- **Inventario y puntos de reorden:** existencias, punto de reorden, costo habitual y estado,
  con pestañas por estado y filtros de categoría y proveedor.
- **Facturas registradas:** por proveedor, por producto y por período (la fecha impresa en el
  documento).
- **Variaciones de costos:** aumentos, disminuciones y promociones, con filtros de producto,
  proveedor, tipo de costo y período.

Los tres son las consultas de sus módulos con los filtros del reporte, así que sus cifras son
las de Productos, Facturas y el historial de costos por construcción. La exportación a PDF y
Excel (RF-48) se añadió después, en esta misma rama; está descrita más arriba.

**Nuevas rutas de API:** `GET /dashboard`, `GET /alertas`, `GET /reportes/inventario`,
`GET /reportes/facturas` y `GET /reportes/variaciones-costo`, todas privadas y de solo lectura.
`POST /productos/{id}/movimientos` devuelve además `estado_anterior`, y
`POST /entradas/{id}/confirmar` devuelve `estado_anterior` y `estado_posterior` por línea.

**Sin migración y sin dependencias nuevas.** Las alertas y el estado de reorden se calculan en
la consulta con la única función que los decide (`services/reorden`), que es la misma que usan
el listado de productos, los filtros, la campana y los reportes; no hay tabla de alertas ni
tareas programadas. Los dos gráficos están hechos con CSS y aritmética en `BigInt`: no se
añadió biblioteca de gráficos, porque elegirla sigue siendo una decisión pendiente de la
dirección del proyecto.

### Cambiado — Instrucciones de lectura de facturas escaneadas (issue 05, 2026-12-13)

- **Las instrucciones del modelo distinguen las columnas de precio.** El costo unitario es el precio de una unidad antes del descuento de la fila y el importe es el de la línea entera, ya descontado y sin impuestos, nunca el precio de una unidad ni la columna de total que incluye el impuesto.
- **El descuento de la línea se recoge siempre, y siempre en dinero.** Si la factura lo imprime en dinero, se copia; si lo imprime en porcentaje, se convierte sobre las cifras de esa misma fila y el porcentaje queda anotado en la línea; si solo imprime el precio de lista y el ya descontado, es la diferencia por la cantidad. Sigue sin contarse dos veces: con un descuento en dinero, el costo unitario es el precio sin descontar.
- **Emparejar por posición, leyendo columna por columna.** Un escaneo algo girado imprime las columnas de la derecha más arriba que la descripción de su propia fila. Las instrucciones piden contar las descripciones, recorrer cada columna entera comprobando que da ese mismo número de valores y emparejar por posición, además del ejemplo resuelto de la comprobación por fila y de cuadrar la suma de los importes con el neto impreso.
- **La unidad se copia de su columna, fila por fila.** En una misma factura conviven `und`, `Paquete` y otras presentaciones; ya no se uniforman.
- **Una fila sin descuento se lee como 0, no como dato faltante.** Si la factura imprime `0.00` en la columna de descuento, o los dos precios coinciden, el descuento es `0`; queda vacío solo cuando la columna no se puede leer.
- **Una línea con descuento llega propuesta como promocional.** Un descuento es una oferta, a criterio de la dirección: son lo mismo, por eso se da. La propuesta se cambia en el selector de la línea antes de confirmar, y como una promoción no sustituye el costo habitual, un producto comprado siempre con descuento mantiene el costo habitual de su última compra sin descuento.
- **La moneda sale del símbolo impreso** (`B/.`, `$`, `€`) en lugar de quedar vacía, y los códigos y lotes se copian carácter por carácter, con lo dudoso anotado en la línea.
- **Nuevo `OPENAI_ESFUERZO_RAZONAMIENTO`** (por omisión `medium`), con el tope de tokens de salida en 48000 porque el razonamiento consume ese mismo tope, y el tiempo de espera de la llamada en 150 s.

### Cambiado — La barra superior se queda fija (2026-12-13)

- La barra con la marca, el botón de contraer el menú, la campana y la sesión deja de irse al desplazar la página: se queda arriba, como el menú lateral. Con el menú móvil abierto, el panel y su velo siguen cubriéndola.

### Cambiado — Contador en cantidad y factor, y cifras enteras (issue 07, 2026-12-13)

- **Contador.** La cantidad y el factor de cada línea se ajustan con «−» y «+» a los lados de la casilla, o con las flechas ↑ ↓ del teclado. Un paso guarda al instante; lo que se escribe a mano sigue guardándose al salir del campo. El «−» se apaga cuando la cifra ya está en su suelo.
- **La cantidad y el factor son números enteros**, a pedido de la dirección: lo que entra al inventario y las unidades base que trae cada bulto se cuentan en piezas. Rige en la tabla de revisión y en el alta manual de una línea, con el mismo aviso. Las columnas no cambian (`NUMERIC(14,4)` y `NUMERIC(14,6)`) y el backend sigue admitiendo decimales: solo se rechaza lo que se escribe a mano, no lo que se leyó de la factura.
- **El despliegue de una línea sin producto** deja de mostrar tres casillas con «faltan datos»: dice una sola vez qué falta hacer, en el sitio donde irán las cifras. Las notas de la línea —excluida, observaciones de la lectura— pasan a renglones alineados a la izquierda y a ancho de lectura, a la izquierda del cajón, con la tira de cifras a su derecha: el despliegue ocupa el ancho del renglón en lugar de estirar la tabla hacia abajo.

### Cambiado — Lo que el catálogo reconoce ya no se vuelve a preguntar (2026-12-13)

A pedido de la dirección, la revisión de una entrada deja hecho lo que la entrada ya sabe.

- **Proveedor.** Al leer la factura, si el catálogo la identifica sin ambigüedad (mismo RUC o mismo nombre), ese proveedor queda elegido. Se cambia y se quita como siempre; quitarlo no lo repone. Con varias candidatas, o sin ninguna, sigue decidiendo la persona.
- **Productos.** Cada línea cuyo producto el catálogo reconoce sin ambigüedad —el código de ese proveedor, el código interno o el mismo nombre— llega asociada, y se cambia desde el propio renglón. Elegir el proveedor a mano asocia las líneas que sus códigos identifican: era el caso de la factura cuyo RUC se leyó mal, en la que había que repetir producto por producto lo que ya estaba identificado.
- Nada de esto registra nada: un producto desactivado no se asocia, lo ambiguo y lo nuevo se quedan sin asignar, y el inventario y los costos siguen moviéndose solo al confirmar la entrada.

### Añadido — Indicador de variación de costo en la tabla de revisión (issue 07, 2026-12-13)

- Bajo el costo unitario de cada línea, y **solo cuando el costo se movió**: `↗ +4,57 %` en rojo, `↘ −5,37 %` en verde, «Nuevo» cuando el producto no tenía costo anterior. Si el costo es el de siempre, la fila no dice nada. No es una columna nueva y no es solo color: la flecha y el signo dicen lo mismo.
- El indicador abre el detalle de su propia fila: costo anterior, costo nuevo, diferencia, variación porcentual y un enlace al historial de costos del producto. Oculto por omisión, sin salir de la página.

### Añadido — Variaciones de costo en la ficha del producto (issue 07, 2026-12-12)

- La ficha de cada producto tiene una sección **Variaciones de costo**: fecha, proveedor, origen, costo anterior, costo pagado por unidad base y diferencia. El origen enlaza con la factura, o con la entrada manual cuando la compra no tuvo documento.
- **Solo los cambios de precio.** Toda compra confirmada se sigue registrando —es parte del historial de entradas—, pero una compra al mismo costo no es una variación y no se lista. La primera sí: es la que establece el costo habitual, con la variación en **N/D** y la insignia «Primer costo», sin porcentajes inventados.
- Se filtra por tipo (todos, costos normales, promociones), por proveedor y por rango de fechas. El selector de proveedor ofrece solo a quien movió el costo de ese producto.
- Una promoción se distingue con su insignia y conserva su costo real: no sustituye el costo habitual.
- Nueva ruta `GET /productos/{id}/costos` con esos filtros, paginada. `desde` y `hasta` son instantes, no fechas, porque la columna es `timestamptz`.
- Un producto sin variaciones lo explica: el costo habitual se establece con la primera compra normal que se confirme.

Sin migración y sin tabla nueva: `historial_costo` ya existía, la confirmación de entradas (issue 06) ya la llenaba y esta issue añade su consulta y su pantalla sobre esos mismos registros.

### Cambiado — Entrada manual y código previsto (2026-12-12)

- El diálogo «Registrar uno nuevo» y la tabla muestran el código interno que se asignará al confirmar. Es una previsión: no se reserva.
- A pedido de la dirección, la entrada manual admite número y fecha de factura, ambos opcionales. Con número se registra la factura (exige proveedor); sin número queda como entrada sin factura, con su motivo.
- Al consultar una entrada manual confirmada ya no salen los importes como «Sin dato»: se ven el motivo y los totales calculados.

### Cambiado — Totales calculados (2026-12-12)

- A pedido de la dirección, subtotal, impuesto y total salen de las líneas incluidas y ya no se escriben (`PATCH /entradas/{id}` los rechaza). Se recalculan al excluir una línea o cambiar cantidad, costo o descuento, que además actualiza el importe de la línea.
- Impuesto del 7 %; sin cambios en la factura se respeta el impreso, y las exentas conservan su proporción.
- «Los totales no cuadran» compara ahora las líneas con lo que imprime el documento; excluir una línea no lo dispara.

### Cambiado — Anotaciones de la lectura (2026-12-12)

- Cada «Anotación de la lectura» se puede quitar con una «x» y no vuelve al recargar. El texto se conserva en el rastro de la extracción; volver a leer trae anotaciones nuevas.

### Cambiado — Tabla de líneas en revisión (2026-12-12)

- Celdas centradas y sin rótulos cortados; nueva columna «Importe».
- Se quitan «Entra» y «Costo neto»: esos valores salen bajo la cantidad o el costo solo cuando difieren. El descuento tiene columna solo si alguna línea lo trae.
- A pedido de la dirección, una línea vendida por unidad tiene factor 1 por omisión.
- El importe de una línea escrita a mano se actualiza al cambiar cantidad, costo o descuento.

### Cambiado — Archivo repetido e historial (2026-12-12)

- Cargar (o sustituir por) un archivo que ya está en otra entrada pregunta antes; si se cancela, no se guarda nada.
- Una factura sin leer ya se puede cancelar, desde su pantalla o desde el listado.
- La pestaña «Todas» pasa a «Historial» y solo muestra las confirmadas. El módulo Facturas oculta las canceladas salvo que se filtre por ese estado. Nada se borra.

### Cambiado — Código interno de producto (2026-12-12)

- El sistema asigna el código interno al crear un producto (`CEM-005`, `GEN-001`); los formularios de alta ya no lo piden.
- El código interno no puede ser el del proveedor. Con aprobación de la dirección se renombraron 9 productos existentes (`LUB-001` a `LUB-005`, `GEN-001` a `GEN-004`) y el catálogo inicial usa los nuevos códigos.

### Cambiado — Líneas leídas de la factura (2026-12-12)

- El código va en una etiqueta bajo el concepto; cantidad e importe se destacan.
- «En el catálogo» no repite el nombre cuando coincide con el de la factura y solo muestra el factor si es distinto de 1.
- La columna «Descuento» aparece solo si alguna línea lo tiene; las líneas excluidas se ven atenuadas y lo dicen.

### Corregido — Confirmación de entradas (2026-12-12)

- Confirmar una entrada con un producto nuevo y factor implícito (factura en la unidad base) daba un error interno: el factor se deducía después de borrar la propuesta. Ahora se calcula antes de crear el producto y queda también en el código del proveedor.

### Cambiado — Revisión de entradas (2026-12-12)

- El PDF incrustado muestra la hoja al ancho y en un recuadro más alto, con la barra de opciones del visor y sin miniaturas.
- El proveedor deja de elegirse en una lista desplegable: es una ficha con botones que abren un diálogo como el de producto. Los proveedores inactivos no se pueden elegir (RN-08).
- «Datos de la factura»: importes en una fila, cotejo en una franja aparte y valores sin la sangría que dejaba el navegador.

### Cambiado — Solo dólares (2026-12-12)

- A pedido de la dirección, se quita la moneda de la aplicación: sin campo «Moneda», sin aviso de factura en otra moneda y sin `moneda` en las respuestas ni en `PATCH /entradas/{id}`.
- Los importes se muestran como `$12.50` en lugar de `12.50 USD`.
- Toda compra normal actualiza el costo habitual; el historial registra siempre `USD`.
- Sin migración: las columnas `moneda` se conservan. El contrato de lectura de la IA (PRD §8.1) no cambia; el dato leído no se usa.
- `PRD_SIRA.md`: RF-21 y RN-20 dicen solo dólares.

### Añadido — Issue 06: Entradas de inventario y gestión de facturas

- **Revisión y corrección (RF-27 a RF-31):**
  - `PATCH /api/v1/entradas/{id}` corrige los datos de la factura y el proveedor de la entrada;
  - `POST`, `PATCH` y `DELETE` sobre `/entradas/{id}/lineas` añaden, corrigen y borran líneas;
  - una línea leída del documento se **excluye** (`incluido: false`), no se borra: sigue estando en la factura;
  - `POST /api/v1/entradas/manual` abre una entrada sin factura, con motivo y sin inventar un documento fiscal (RN-10);
  - productos y proveedores **propuestos** (`producto_nuevo`, `proveedor_nuevo`) que solo se crean al confirmar (RF-29).
- **Previsualización de lo que entrará (RF-32):** cantidad en unidades base, costo neto por unidad base, variación contra el costo habitual y existencias antes → después, calculadas por el mismo servicio que usará la confirmación.
- **Confirmación y cancelación (RF-33, RF-34):**
  - `POST /api/v1/entradas/{id}/confirmar` registra la factura, los movimientos, las existencias y los costos **en una sola transacción**, con bloqueo de fila y auditoría;
  - es **idempotente**: repetirla no vuelve a sumar nada (RN-07);
  - `POST /api/v1/entradas/{id}/cancelar` descarta la entrada sin tocar el inventario y libera el número de factura.
- **Control de costos (RN-11 a RN-19, base de la issue 07):** `services/costos.py`, único servicio que calcula costos; `historial_costo` y `producto.costo_habitual` se escriben al confirmar. Una promoción nunca sustituye al costo habitual (RN-14) y con costo anterior nulo o cero la variación es `N/D` (RN-13).
- **Facturas (RF-36 a RF-39):** `GET /api/v1/facturas`, `GET /api/v1/facturas/{id}` y `GET /api/v1/facturas/{id}/archivo`, con filtros combinables por búsqueda, proveedor, producto, fechas y estado, y el documento original servido solo con sesión.
- **Interfaz:** la pantalla de revisión pasa a ser corregible en el sitio (campos que guardan al salir, fichas de línea con la previsualización, diálogo de producto, panel de requisitos y confirmación) y se añade el módulo de **Facturas** con su listado filtrable y el detalle junto al documento.
- **Base de datos:** migración `5771027b1f60` con `entrada.proveedor_nuevo` y `entrada_detalle.producto_nuevo` (JSONB), sus `CHECK` de exclusión mutua y el índice parcial `uq_factura_proveedor_numero_registrada` que impide registrar dos veces la misma factura del mismo proveedor (RN-06).

**Fuera de alcance:** RF-35 (reversión de una entrada confirmada), complementario en el PRD §4.

### Añadido — Catálogo inicial

- `python -m app.sembrar_catalogo` siembra unidades, categorías, proveedores y productos desde `backend/app/datos/catalogo_inicial.json`, con el código de cada producto en su proveedor para que la lectura con IA lo reconozca (RF-23). Es idempotente y no crea existencias ni costos.

### Cambiado

- **La revisión de entradas pasa de fichas a tabla editable.** Cada línea era una ficha de 265 px: una factura de doce renglones ocupaba casi cinco pantallas. Ahora es un renglón de 51 px —la misma factura cabe de un vistazo— con tres registros visuales (leído, editable y calculado), un filete de estado en el margen izquierdo, contadores de líneas listas, pendientes y excluidas que **filtran** la tabla, cabecera de columnas fija, detalles secundarios desplegables por renglón y un pie que coteja la suma de las líneas con el subtotal de la factura. No cambia ninguna regla de negocio: el estado de cada línea sale de los requisitos que ya calcula el backend. Se retira `LineaRevision`; `CampoRevision` gana una variante compacta para celdas.

- **Elegir el producto de una línea ya no obliga a escribir.** El buscador del diálogo arrancaba con el código de la factura y, si ese código no estaba en el catálogo, la lista salía vacía: al resto del catálogo solo se llegaba escribiendo, que es justo lo que no se sabe cuando la factura nombra el producto de otra manera. Ahora el diálogo trae un selector de categoría, un «Ver todo el catálogo» que quita el filtro de un clic, el recuento de cuántos se ven de cuántos hay y «Ver más productos» para seguir bajando. Se puede elegir sin teclear nada.

### Cambiado — Menos pasos para registrar una entrada (decisión de la dirección, 2026-12-10)

Registrar una factura pedía tres datos por línea antes de dejar confirmar: el producto, el factor de conversión y la clasificación normal/promocional. Dos de los tres no había que decidirlos casi nunca, y la pantalla los presentaba como si fueran dudas. En la factura de Luquisa, de seis líneas, eran **19 requisitos**; ahora son **7**.

- **El factor es 1 cuando la factura ya viene en la unidad base del producto.** RN-05 exige confirmarlo *«si la factura usa otra presentación»*: con la misma unidad no hay presentación que convertir. Caja, paquete o cualquier unidad distinta se siguen preguntando, y una caja nunca se presupone igual a una unidad. La comparación ignora mayúsculas, puntuación y el plural («UND», «und.» y «unds» son la misma unidad).
- **Una línea sin descuento se clasifica como costo normal.** RN-16 dice que la persona confirma la clasificación y que *«un descuento no se considera automáticamente una promoción»*: una línea **con** descuento sigue pidiendo que se elija, porque ahí la diferencia entre rebaja y promoción decide si se mueve el costo habitual (RN-14). El selector abre en «Costo normal (por omisión)» y cambiarlo a promoción sigue mandando sobre todo lo demás.
- **Consecuencia buscada:** con el factor implícito, lo que entra al inventario, el costo neto y **la variación frente al costo registrado** (RF-40, RN-13) se ven en el renglón sin que nadie escriba nada.
- **Menos ruido:** una línea sin producto ya no acumula además el aviso del factor; sin unidad base con la que comparar, el único requisito es el que de verdad desbloquea la línea.
- Las dos reglas viven en un sitio cada una (`costos.clasificacion_efectiva` y `entradas.factor_efectivo`) y las consumen requisitos, previsualización y confirmación (AGENTS §5). Al confirmar, el valor efectivo **se escribe en la línea**: en la factura registrada y en el historial queda el dato, no una regla por volver a aplicar. La API lo expone como `factor_efectivo` y `tipo_costo_efectivo`, separados de lo que la persona eligió.

### Corregido

- **Lectura con IA de facturas de más de ~3 MB:** el transporte HTTP del servidor MCP usaba el tope de cuerpo por omisión del SDK (4 MiB) y respondía `413` antes de llegar a la herramienta; como el archivo viaja en base64 (~4/3 de su tamaño), cualquier factura de más de ~3 MB fallaba con «No se pudo contactar con el servicio de lectura de facturas». Ahora `crear_app()` declara `max_request_body_size` a partir del tope propio del MCP (`CUERPO_MAXIMO_BYTES`), con margen suficiente para los 20 MB que admite el backend.
- **El visor nunca mostraba el PDF de la factura.** `VisorDocumento` lo incrusta en un `<object>` y el visor del navegador lo dibuja en un marco interno, pero las cabeceras de nginx lo bloqueaban dos veces: `object-src 'none'` y, sobre la respuesta del propio documento, `frame-ancestors 'none'` con `X-Frame-Options: DENY`. El texto de respaldo «Abrirlo en otra pestaña» tapaba el fallo. Ahora la CSP del sitio usa `object-src 'self'` y, **solo** en `/api/v1/{entradas|facturas}/{id}/archivo`, el marco del mismo origen (`frame-ancestors 'self'`, `SAMEORIGIN`). El resto del sitio sigue sin poder incrustarse en ninguna parte y el archivo se sigue sirviendo solo con sesión válida.
- **Carga de facturas de más de 1 MB por el frontend servido con nginx:** el proxy usaba su límite por omisión (`client_max_body_size 1m`) y devolvía un `413` crudo, pese a que la aplicación admite hasta `ARCHIVO_MAXIMO_MB` (20 por defecto). Ahora el límite del proxy es de 25 MB y quien decide es el backend, con su mensaje en español.
- **Una factura con descuento se pintaba en rojo en la pantalla, aunque el backend ya no avisara:** la conciliación estaba escrita cuatro veces —una en el backend y tres en el navegador— y las del navegador seguían comparando solo contra el subtotal. Ahora hay un único `lib/conciliacion.ts` que aplica la misma regla que el servicio (AGENTS §5): cuadra con el subtotal o con el subtotal menos el descuento, con la misma tolerancia de cinco centavos.
- **Una entrada confirmada o cancelada ofrecía «Volver a leer con IA» y «Sustituir documento»:** el backend responde `409` a las dos (RN-09), así que la pantalla ofrecía un error. Los dos botones solo aparecen mientras la entrada se puede editar.
- **Elegir el proveedor a mano no volvía a emparejar las líneas:** el emparejamiento de códigos de producto leía `factura.proveedor_id`, que está vacío mientras la entrada es un borrador —el proveedor se asigna a la factura al confirmar—, así que solo contaba el proveedor que sugirió la IA. Cuando la IA leía mal el RUC, corregir el proveedor en la pantalla no tenía ningún efecto y las líneas seguían ambiguas. Ahora manda `entrada.proveedor_id`, que es la decisión de la persona (RF-28). Detectado al leer una factura real de Lanco cuyo RUC salió con un dígito cambiado.
- **Aviso de descuadre falso en facturas con descuento:** el aviso `TOTALES_NO_CUADRAN` comparaba la suma de las líneas solo contra el subtotal leído. En las facturas que presentan el subtotal antes de descontar y ya traen el descuento aplicado en cada línea, la diferencia era exactamente el descuento y la entrada se marcaba como descuadrada sin estarlo. Ahora también se acepta que la suma cuadre con subtotal menos descuento. Detectado al leer una factura real de Lanco del 30/08/2025.
- **Lecturas con IA cortadas por el proxy:** nginx cerraba la conexión a los 60 s (su valor por omisión) mientras el backend admite hasta `MCP_TIMEOUT_SEGUNDOS` (180). Ahora espera 200 s, de modo que una lectura lenta termina o falla con el error explicado del backend (RF-26), no con un `504` del proxy.


### Añadido — Issue 05: Procesamiento inteligente de facturas

- **Carga de facturas (RF-19):**
  - `POST /api/v1/entradas` (multiparte) guarda el documento y abre el borrador, sin llamar a la IA;
  - `POST /api/v1/entradas/{id}/archivo` lo sustituye; `GET /api/v1/entradas/{id}/archivo` lo sirve solo con sesión;
  - validación de tipo declarado, extensión, tamaño (`ARCHIVO_MAXIMO_MB`) y **contenido real** del archivo;
  - se guarda fuera de rutas públicas, con su SHA-256 para advertir cargas repetidas.
- **Lectura con IA (RF-19 a RF-26):**
  - herramienta MCP `procesar_factura`, que llama a OpenAI con un esquema JSON estricto;
  - el modelo lee PDF e imágenes directamente, sin convertir;
  - `POST /api/v1/entradas/{id}/procesar` es la única acción que llama a la IA, y solo a petición de la persona (RNF-13);
  - errores tipificados con su código HTTP (`502`, `503`, `504`, `422`), tiempos de espera y reintentos acotados;
  - el contenido del documento se trata como dato no confiable: nunca como instrucciones.
- **Revisión (RF-20 a RF-25, RF-27):**
  - `GET /api/v1/entradas` y `GET /api/v1/entradas/{id}` con la vista de revisión calculada;
  - identificación de proveedor y productos contra el catálogo (`EXACTA`, `AMBIGUA`, `NUEVO`), recalculada en cada consulta;
  - avisos de duplicado (factura registrada, otro borrador, archivo repetido), datos incompletos, descuadre de totales, moneda y anotaciones de la lectura;
  - `GET /api/v1/entradas/conteos` para el dashboard (issue 08).
- **Interfaz:** pantalla de entradas con bandeja de carga (arrastrar y soltar o elegir archivo) y pantalla de revisión con el documento original junto a los datos leídos, las líneas y lo que el catálogo ya tiene registrado.
- **Base de datos:** migración `719b4362ae1e` con el rastro de la lectura en `entrada` (`extraccion`, `extraccion_modelo`, `extraccion_fecha`, `extraccion_error`, `extraccion_intentos`).
- **Configuración:** `ARCHIVO_MAXIMO_MB`, `MCP_URL`, `MCP_TIMEOUT_SEGUNDOS`, `OPENAI_MODEL`, `OPENAI_BASE_URL`, `OPENAI_TIMEOUT_SEGUNDOS`, `OPENAI_MAXIMO_TOKENS_SALIDA` y `OPENAI_REINTENTOS`.
- **Facturas de prueba** ficticias (PDF, PNG, JPG y un PDF ilegible) en `tests/facturas/`, con el script que las genera.

Nada de esta issue modifica existencias ni costos: la IA solo sugiere (RN-01) y la confirmación de entradas es la issue 06.

### Corregido

- `test_iniciar_sesion_de_nuevo_revoca_la_sesion_anterior` (issue 03) fallaba por cómo reponía la cookie revocada: dejaba dos cookies en el tarro y el servidor atendía la válida. La aplicación era correcta; se corrigió la prueba.
- `formatearTamano` usaba coma decimal; ahora usa el punto decimal de es-PA, como el resto de las cifras.
- Nueva `formatearFechaSola` para las fechas sin hora (la fecha impresa en una factura), que antes podían mostrarse un día antes según la zona horaria.

### Añadido — Issue 04: Gestión de productos y proveedores

- **Productos (RF-09 a RF-16):**
  - `GET/POST /api/v1/productos`, `GET/PATCH /api/v1/productos/{id}`;
  - código interno único, guardado en mayúsculas;
  - categoría, unidad base, punto de reorden y descripción;
  - códigos de proveedor (únicos por proveedor) con factor de conversión opcional;
  - existencias iniciales al crear, como primer movimiento `EXISTENCIAS_INICIALES` del libro mayor;
  - desactivar y reactivar, sin borrar nunca (RN-08);
  - no se puede cambiar la unidad base si el producto ya tiene movimientos.
- **Movimientos (RF-13 a RF-15):**
  - `POST /api/v1/productos/{id}/movimientos` registra salidas manuales y ajustes por conteo físico, siempre con motivo;
  - `GET /api/v1/productos/{id}/movimientos` devuelve el historial paginado con saldo anterior y posterior.
- **Servicio único de inventario** (`services/inventario.py`):
  - bloqueo `SELECT … FOR UPDATE`;
  - rechaza existencias negativas antes del `CHECK` de PostgreSQL;
  - movimiento, existencias y auditoría en la misma transacción.
- **Función única de reorden** (`services/reorden.py`): estados AGOTADO, REABASTECER, DISPONIBLE e INACTIVO, en Python y en SQL, con una prueba que exige que ambos coincidan.
- **Búsqueda y filtros (RF-16):**
  - por nombre, código interno o código de proveedor;
  - por categoría, proveedor, estado del producto y estado de existencias;
  - paginados, con `%` y `_` escapados.
- **Proveedores (RF-17, RF-18):**
  - `GET/POST /api/v1/proveedores`, `GET/PATCH /api/v1/proveedores/{id}`;
  - datos comerciales, de contacto y RUC;
  - búsqueda por nombre o RUC, filtro de estado, desactivar y reactivar.
- **Catálogos:**
  - `GET/POST/PATCH /api/v1/categorias` y `/api/v1/unidades`, con desactivación;
  - migración `4a33f3ae224e`: índices únicos sin distinguir mayúsculas para nombres de categoría y de unidad, y abreviaturas de unidad.
- **Auditoría** (`services/auditoria.py`): creación, modificación, desactivación y reactivación de productos y proveedores; creación y modificación de catálogos (la desactivación se registra como modificación de `activo`); y cada movimiento. Todo en la misma transacción de la operación.
- **Errores:** `409` con mensaje en español para duplicados, también en peticiones simultáneas (`services/integridad.py`). Los `422` rechazan campos desconocidos y `null` en campos obligatorios.
- **Frontend:**
  - módulos Productos (listado, detalle con ficha de kárdex, formulario, salidas, ajustes y catálogos) y Proveedores (listado y formulario), diseñados con la skill `frontend-design`;
  - filtros en la URL;
  - aritmética decimal con `BigInt`;
  - hook `useConsulta` para las consultas, sin biblioteca nueva;
  - `Modal` admite `ancho="amplio"`.
- **Pruebas:**
  - backend: de 108 a 327, contra PostgreSQL `sira_test`. Cubren reorden (Python y SQL), inventario y concurrencia, la API de productos, proveedores y catálogos, y la seguridad de las 16 rutas nuevas;
  - frontend: de 215 a 327. Cubren cantidades, filtros, validaciones, páginas y diálogos;
  - se comprobaron por mutación 10 puntos del backend y 11 del frontend.
- **Correcciones durante la verificación** (navegador y agente de revisión):
  - en un `POST /movimientos`, `Body(...)` perdía el discriminador `tipo` y el `422` de una salida mezclaba errores del ajuste; ahora se usa `Annotated[…, Body()]`, y `errores` nombra el campo sin la etiqueta de la unión;
  - la coma solo se aceptaba como decimal al escribir, pero se muestra como separador de miles; ahora se rechaza con un mensaje, para que "1,250" no se registre como 1.25;
  - reorden y existencias iniciales ya no empiezan con un "0" escrito, que convertía "10" en "100";
  - fechas con el mes en letras, sin el ambiguo "12/08/2026";
  - si fallaban los catálogos, el formulario de producto se quedaba cargando; ahora muestra el error con "Reintentar";
  - la edición de producto bloquea la fila, igual que el inventario, para que un cambio de unidad no se cruce con un movimiento simultáneo;
  - los errores de negocio de un campo (código repetido, unidad no modificable) y los de cada fila de códigos de proveedor se muestran junto a su campo;
  - el listado vacío por defecto ya no dice "Todavía no hay…" cuando existen registros desactivados;
  - una página fuera de rango ofrece volver a la primera;
  - los filtros siguen a la URL al usar Atrás o el menú;
  - los diálogos no se cierran mientras se guarda.

### Cambiado — Issue 04: usabilidad de Productos y Proveedores (quinta pasada con la skill `frontend-design`)

- **Orden en el servidor:**
  - parámetro `orden` en `GET /productos` (`codigo`, `nombre`, `estado`, `existencias`, `punto_reorden`) y `GET /proveedores` (`nombre`, `ruc`), con `-` para descendente;
  - un valor no admitido responde `422`;
  - "estado" ordena por urgencia con `reorden.orden_de_atencion`, construido sobre la misma `condicion` (RN-25);
  - los proveedores sin RUC van al final;
  - desempate por nombre e id para una paginación estable.
- **Listados:**
  - búsqueda automática (300 ms; Intro inmediato; Esc o "Borrar búsqueda" la vacían);
  - categoría y proveedor se aplican al elegirlos; ya no hay botón "Aplicar filtros";
  - pestañas de vista: Activos, Agotados, Por reabastecer, Disponibles, Inactivos y Todos en Productos; Activos, Inactivos y Todos en Proveedores. En Productos sustituyen a los dos selectores de estado y existencias, que admitían combinaciones imposibles; la URL conserva los parámetros `estado` y `existencias`;
  - total de registros, un chip por filtro aplicado (cada uno con su botón para quitarlo) y "Limpiar filtros";
  - columnas ordenables con `aria-sort`;
  - filas inactivas atenuadas;
  - paginación con rango ("21–40 de 45 productos") y "Filas por página" (20, 50, 100);
  - cambiar un filtro, el orden o el tamaño de página vuelve a la página 1;
  - estados vacíos propios de cada vista.
- **Acciones de fila siempre visibles en Productos:** "Registrar salida" y "Ajustar por conteo" abren el diálogo sin salir del listado, y "Abrir ficha" lleva al detalle. En Proveedores: "Productos", editar, y desactivar o reactivar. Los tooltips se abren a la izquierda.
- **Ficha de producto:**
  - "Registrar salida" es la acción principal y "Desactivar" pasa a secundaria (no borra y se revierte);
  - la paginación de movimientos muestra el total;
  - volver al listado conserva búsqueda, filtros, orden y página.
- **Formularios agrupados:**
  - producto: Identificación, Inventario y Códigos de proveedor;
  - proveedor: Identificación y Contacto.
- **Sin desplazamiento horizontal:**
  - las columnas secundarias (punto de reorden, contacto) se ocultan cuando la tabla mide 46 rem o menos (consulta de contenedor, que tiene en cuenta el menú lateral abierto);
  - por debajo de 600 px cada fila es una tarjeta con etiquetas;
  - antes, la tabla de productos se desbordaba en móvil, en tableta y en 1024 px.
- **Componentes nuevos:** `CampoBusqueda`, `PestanasFiltro`, `FiltrosAplicados`, `EnlaceIcono` y `lib/ordenListado.ts`. `Tabla` admite `orden`, `prioridad`, `pestanas`, `barra`, `pie` y `filaAtenuada`. `Paginacion` admite total y tamaño de página. El tooltip admite la posición `izquierda`.
- **Pruebas:**
  - backend: de 327 a 346 (orden de cada columna, combinación con filtros y paginación sin repetir filas, `422` con valores no válidos, y orden de atención en SQL);
  - frontend: de 327 a 375 en 34 archivos.

### Añadido — Issue 03: Autenticación y seguridad

- **Cuenta administrativa única** sembrada al arrancar el contenedor (`python -m app.sembrar_cuenta`) desde `SIRA_ADMIN_IDENTIFICADOR` y `SIRA_ADMIN_CONTRASENA`:
  - la contraseña es obligatoria y tiene al menos 8 caracteres (decisión de la dirección; al principio eran 12);
  - si cambia la contraseña, se actualiza el hash y se revocan las sesiones abiertas.
- **Contraseñas con Argon2id** (`argon2-cffi`, dependencia aprobada por la dirección), con rehash automático si cambian los parámetros.
- **Sesión con estado en el servidor:**
  - `POST`, `GET` y `DELETE /api/v1/sesion`;
  - cookie `sira_sesion` `HttpOnly`, `SameSite=Strict`, `Path=/api` y `Secure` configurable;
  - tabla `sesion` con el hash SHA-256 del token;
  - token CSRF en la cabecera `X-CSRF-Token`;
  - expiración a los 30 minutos de inactividad o a las 8 horas.
- **Límite de intentos:** 5 fallos en 15 minutos por identificador e IP responden `429` con `Retry-After`. Tabla `intento_inicio_sesion` (solo la huella SHA-256 del identificador) y bloqueo consultivo para las peticiones simultáneas.
- **Protección de endpoints:** router privado con `Depends(requerir_sesion)`. Solo son públicos `GET /salud`, `POST /sesion` y la documentación OpenAPI.
- **Errores en español** (`api/errores.py`): `422` con errores por campo, `404`/`405` traducidos y `500` genérico sin trazas.
- **Migración `b1f1d149bb63`:** tablas `sesion` e `intento_inicio_sesion`.
- **Frontend:**
  - pantalla "Iniciar sesión" diseñada con la skill `frontend-design`, con mostrar u ocultar la contraseña y estado de los servicios (rediseñada después como pantalla independiente; ver "Cambiado");
  - `ProveedorSesion` y `RutaProtegida`: todas las rutas privadas y vuelta a la ruta pedida;
  - "Cerrar sesión" y la cuenta en la barra superior;
  - avisos de sesión expirada y de sesión cerrada.
- **Cabeceras de seguridad en nginx:** CSP, `X-Frame-Options: DENY`, `nosniff`, `Referrer-Policy` y sin versión del servidor.
- **Pruebas:**
  - backend: de 58 a 108 (50 nuevas: reglas, API, cuenta administrativa y seguridad);
  - frontend: de 117 a 211, incluidas las de criterios de aceptación y las de seguridad escritas por el agente de QA.

### Cambiado — Issue 03: pantalla de inicio de sesión independiente (segunda pasada con la skill `frontend-design`)

- **Layout de autenticación propio:** nuevo `LayoutAutenticacion`, a ventana completa y sin menú lateral, barra superior, campana ni navegación. El layout principal solo aparece tras iniciar sesión.
- **Diseño "portada institucional"**, elegido por la dirección entre tres propuestas formales:
  - panel de tinta con retícula técnica, el nombre completo del sistema como titular, el estado de los servicios y el año;
  - panel de papel con el formulario y la nota de acceso restringido.
  - Sustituye a la versión que imitaba el menú lateral y a la del albarán con troquel.
- **Campos y botón** de 44 px; campos de solo lectura mientras se envía; aviso de Bloq Mayús en la contraseña.
- **Responsive:** paneles 11 : 9 en escritorio, a partes iguales en tabletas y banda de tinta sobre el formulario en teléfonos.
- **Pruebas:** 4 nuevas (layout independiente, cambio de layout al iniciar sesión, solo lectura y Bloq Mayús) y 3 adaptadas. Frontend: 215 pruebas.

### Cambiado — Issue 03: un solo botón para el menú lateral

- **Un único control en escritorio:** "Contraer menú" / "Expandir menú" en la barra superior, a pedido de la dirección. Alterna entre el menú completo (240 px) y solo iconos (64 px); los iconos siempre quedan visibles.
- **Retirados** el botón de la cabecera del menú y el estado "oculto" (0 px, inerte), con sus estilos.
- **Se mantiene** el modo de solo iconos: tooltips con el nombre del módulo (Esc los oculta), estado de servicios compacto y marca SIRA en la barra cuando el menú está contraído.
- **Preferencia guardada:** ahora es `{ contraido }`. Una preferencia anterior con `oculto` se sigue leyendo; solo se usa `contraido`, así que el menú ya no puede quedar escondido.
- **Móvil:** sin cambios ("Abrir menú" y "Cerrar menú").
- **Pruebas:** frontend con 215 pruebas (control único en la barra, contraer a iconos, preferencia antigua y móvil).

### Corregido — Issue 03: hallazgos de la revisión de seguridad y de QA

- **Argon2id** se calcula sin retener conexión ni bloqueo (inicio de sesión en tres fases) y con un máximo de 4 cálculos simultáneos. Sin turno en 1 s, la API responde `503` y no cuenta el intento, en lugar de bloquear los hilos del servidor.
- **Intentos de inicio de sesión:** guardan la huella SHA-256 del identificador, no el texto.
- **Datos sensibles fuera de los mensajes:** el motor oculta los parámetros SQL en los errores, y el sembrado solo informa del tipo de error.
- **Sesiones:**
  - las respuestas correctas de `/sesion` llevan `Cache-Control: no-store`;
  - iniciar sesión de nuevo revoca la sesión anterior del navegador;
  - un JSON mal formado devuelve `campo: "solicitud"`.
- **Frontend:**
  - una respuesta obsoleta de `GET /sesion` ya no restaura el token CSRF de una sesión cerrada;
  - un `401` de una petición lanzada con una sesión anterior ya no cierra la sesión nueva;
  - la fase de la sesión se sincroniza en la fase de layout, así que un foco inmediato ya no se ignora.

### Cambiado — Issue 03

- `docker-compose.yml` exige `SIRA_ADMIN_CONTRASENA` y añade las variables de sesión e intentos (documentadas en `.env.example` y `README.md`).
- El `Dockerfile` del backend siembra la cuenta entre las migraciones y uvicorn.

### Añadido — Issue 02: Interfaz y navegación

- Diseño "albarán de almacén", elaborado con la skill `frontend-design` y aprobado por la dirección: tokens de color, tipografía Bahnschrift (DIN) sin fuentes descargadas y pestaña activa del menú unida a la hoja de trabajo. Documentado en `specs/interfaz.md`.
- Layout principal con menú lateral, encabezado con campana, enlace "Saltar al contenido" y estado de los servicios (consume `GET /api/v1/salud`). En pantallas de menos de 960 px, el menú pasa a panel lateral con foco gestionado y cierre con Esc.
- Rutas con React Router para los 7 módulos del PRD §11 (`/dashboard`, `/productos`, `/proveedores`, `/entradas`, `/facturas`, `/reportes`, `/auditoria`), con redirección desde `/`, página no encontrada y título de documento por módulo. Mientras un módulo no esté implementado, muestra un estado vacío sin datos de ejemplo.
- Componentes reutilizables en `src/components/ui/`: `Boton`, `EnlaceBoton`, `EncabezadoPagina`, `Tabla`, `Paginacion`, `BarraFiltros`, `Campo` (`EntradaTexto`, `Selector`, `AreaTexto`), `Modal`, `DialogoConfirmacion`, avisos (`ProveedorAvisos` / `useAvisos`), `Alerta`, `EstadoVacio`, `IndicadorCarga`, `Insignia` y `Campana`.
- Campana de alertas preparada para la lista real de la issue 08. Hoy no muestra contador ni alertas inventadas.
- Catálogo de componentes solo para desarrollo en `/desarrollo/componentes`, excluido de la compilación de producción.
- Pruebas del frontend con Vitest + Testing Library + jsdom (`npm test`): 117 pruebas de navegación, menú lateral plegable, menú móvil, campana, modales, avisos, tabla, paginación, filtros, formulario y estado de servicios.
- Accesibilidad: enlace de salto, foco al contenido al navegar, menú móvil modal con foco gestionado, foco visible en Alto contraste de Windows, botones que no pierden el foco al bloquearse y avisos que detienen su plazo con el puntero o el foco encima.
- Dependencias aprobadas por la dirección: `react-router`, `lucide-react`; de desarrollo: `vitest`, `jsdom`, `@testing-library/react`, `@testing-library/user-event` y `@testing-library/jest-dom`.

### Cambiado — Issue 02

- La pantalla temporal "Estado de los servicios" de la issue 01 se reemplaza por el layout. El estado de los servicios pasa al pie del menú lateral.
- `src/index.css` se reemplaza por `src/styles/tokens.css` y `src/styles/base.css`.

### Cambiado — Issue 02: rediseño sobrio y menú lateral plegable (segunda pasada con la skill `frontend-design`)

- Menú lateral plegable en escritorio, con tres estados: expandido (240 px), contraído (64 px, solo iconos con el nombre del módulo como tooltip) y oculto (la hoja de trabajo usa todo el ancho). Controles accesibles: "Contraer menú" / "Expandir menú" en la cabecera del menú y "Ocultar menú" / "Mostrar menú" en la barra superior, con `aria-expanded` y `aria-controls`. El contenido se ajusta con una transición de rejilla de 200 ms, que se anula con `prefers-reduced-motion`.
- La preferencia del menú se conserva al recargar (`localStorage`, clave `sira.preferencias.menu`). En móvil el menú sigue siendo un panel superpuesto y la preferencia de escritorio se mantiene guardada.
- Tooltips accesibles: aparecen al pasar el puntero y al enfocar con el teclado, se pueden recorrer con el puntero y se ocultan con Esc (WCAG 1.4.13).
- Paleta más sobria (mismos materiales del almacén, menos saturados) con contraste AA verificado, escala tipográfica 12–28 px, radios jerarquizados (4 px en controles, 6 px en tarjetas y tablas, 8 px en la hoja) y sombra solo en lo que flota (modal, campana, avisos, tooltips). Se elimina la sombra dura.
- Tablas, botones, campos, filtros, encabezados, alertas, modales, avisos, campana, insignias y paginación rediseñados con controles de 36 px, filas de 44 px, cabeceras de tabla en papel tenue y bordes de 1 px.
- Componentes nuevos: `BotonIcono`, `Tarjeta`, tooltip (`Tooltip.module.css` + `useTooltipDescartable`) y hook `usePreferenciaMenu`. `EstadoServicios` admite el modo `compacto`. Las páginas de módulo y la 404 presentan su estado vacío dentro de una `Tarjeta`.
- Sin cambios de funcionalidad, rutas ni datos: los módulos siguen sin datos simulados.

### Cambiado — Issue 02: paleta "tinta azul calco" (más colorido y premium, a pedido de la dirección)

- Menú lateral en azul tinta `#14234A`; la pestaña activa de papel se une a la hoja con más contraste. Dentro del menú, los tokens neutros se redefinen para que botones y estado de servicios se adapten solos.
- Azul de acción más vivo (`#2952C4`), neutros enfriados hacia el azul, cabeceras de tabla en azul calco tenue y fondo azul tenue en el icono de los estados vacíos.
- Cinta amarilla de señalización en la marca SIRA y anillo de foco amarillo dentro del menú.
- `EncabezadoPagina` admite `icono`: las páginas de módulo muestran el sello del módulo (su icono del menú sobre tinta). El estado vacío de los módulos pendientes usa un icono de obra en curso.
- Todos los pares de texto mantienen contraste AA (tabla en `specs/interfaz.md`). Sin degradados.

### Añadido — Issue 01: Configuración inicial y base de datos

- Docker Compose con los servicios `frontend`, `backend`, `db` y `mcp`, healthchecks, puertos publicados solo en `127.0.0.1` y volúmenes persistentes `pgdata` y `archivos`.
- `.env.example` con las variables necesarias y sin valores reales.
- Backend FastAPI (Python 3.12) con configuración por variables de entorno, SQLAlchemy 2.1, psycopg 3 y Alembic. Las migraciones se aplican al arrancar el contenedor.
- Modelo de datos completo del PRD §9 (13 tablas) en la migración `c22c215cf9d6`, con claves foráneas, unicidades, índices y restricciones `CHECK` en PostgreSQL. Incluye un índice único parcial para facturas registradas y un libro mayor de inventario con saldo y signo verificados por el motor.
- Precisión decimal aprobada por la dirección: cantidades y costos unitarios `NUMERIC(14,4)`, importes `NUMERIC(14,2)` y factores de conversión `NUMERIC(14,6)`.
- Endpoint `GET /api/v1/salud`, que informa el estado de PostgreSQL, la revisión de migración y el volumen de archivos.
- Frontend React + TypeScript (Vite, `strict`) servido por nginx, con proxy `/api`. La pantalla temporal "Estado de los servicios" usa datos reales del endpoint de salud.
- Estructura del servidor MCP (SDK `mcp` 2.3, HTTP streamable, `sira-mcp`) con protección de cabecera `Host`, todavía sin herramientas registradas.
- Redes internas aisladas (`datos`, `ia`, `web`): el MCP y el frontend no alcanzan PostgreSQL.
- Pruebas: 49 del backend contra PostgreSQL real (configuración, migraciones, sincronía modelo-migración, restricciones y salud) y 3 del servidor MCP.
- Documentación: `README.md`, `specs/architecture.md`, `specs/data-model.md`, `specs/api.md`, `specs/acceptance-criteria.md` y `skills/crear-migracion.md`.

### Cambiado — Issue 01: revisión de arquitectura (skill `architecture-patterns`)

- La verificación de salud pasa a `services/salud.py`; el router solo traduce a HTTP y recibe la configuración por `Depends`.
- El motor de base de datos se crea de forma diferida, sin efectos al importar.
- `models/enums.py` queda en Python puro; `columna_enum` pasa a `db/base.py`.
- Nueva prueba `test_arquitectura.py`, que verifica la regla de dependencias entre capas, y pruebas de salud con base de datos caída. En total, 58 pruebas del backend.
