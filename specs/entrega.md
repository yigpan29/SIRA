# Entrega académica — Issue 10

Corte: 13 de diciembre de 2026 (America/Panama). Fuentes: PRD §§13–16,
[Issue #10](https://github.com/yigpan29/SIRA/issues/10), Git/GitHub y ejecución local.
Código revisado: `9c95e8a`; su árbol coincide con `origin/main` (`dcac873`).
Rama documental: `issue-10-documentacion-entregables`, creada desde ese código.

Actualización local: la documentación inicial ya consta en el commit humano
`c8676ed`. Los ajustes posteriores siguen sin commit. La consulta GitHub conservada
abajo es evidencia del corte original y no una nueva consulta del estado remoto.

## Inventario de entregables

| Entregable | Ubicación |
|---|---|
| Instalación, configuración, operación y recuperación | [README](../README.md) y [.env.example](../.env.example) |
| Resultado y alcance | [outcome](outcome.md) |
| Arquitectura y diagrama final Mermaid | [architecture](architecture.md) |
| Modelo de datos y diagrama de relaciones | [data-model](data-model.md) |
| Reglas y sus puntos de implementación | [business-rules](business-rules.md) |
| Contratos HTTP e inventario real de rutas | [api](api.md) y [rutas](evidencias/issue-10/rutas.txt) |
| Matriz CP-01–24, RF/RNF y resultados | [acceptance-criteria](acceptance-criteria.md) |
| Cambios y contribuciones declaradas | [CHANGELOG](../CHANGELOG.md) y [AI_DEVELOPMENT_LOG](../AI_DEVELOPMENT_LOG.md) |
| Interacciones, decisiones y resultados históricos de IA | [ai-log](../ai-log.md) |
| Preparación de demostración | Sección siguiente; datos y facturas ya versionados |
| Evidencia nueva sin documentos privados | [evidencias/issue-10](evidencias/issue-10/) |

## Trazabilidad Git y GitHub

Consulta conservada en [trazabilidad.json](evidencias/issue-10/trazabilidad.json).
Las issues 01–09 están CLOSED; la #10 está OPEN. Las ramas 01–09 existen localmente
y como referencias remotas. No se modificó su estado desde esta tarea.

| Issue | Rama | Commit identificable | PR observado |
|---|---|---|---|
| [01](https://github.com/yigpan29/SIRA/issues/1) | issue-01-configuracion-inicial | `3d8e983` | [#11, integrado](https://github.com/yigpan29/SIRA/pull/11) |
| [02](https://github.com/yigpan29/SIRA/issues/2) | issue-02-interfaz-navegacion | `7117e73` | [#12, integrado](https://github.com/yigpan29/SIRA/pull/12) |
| [03](https://github.com/yigpan29/SIRA/issues/3) | issue-03-autenticacion-seguridad | `d6e8335` | [#13, integrado](https://github.com/yigpan29/SIRA/pull/13) |
| [04](https://github.com/yigpan29/SIRA/issues/4) | issue-04-productos-proveedores | `3a68ad9` | No se encontró un PR propio en la consulta de todos los PR |
| [05](https://github.com/yigpan29/SIRA/issues/5) | issue-05-procesamiento-facturas | `ddbaaa2` | [#14, integrado](https://github.com/yigpan29/SIRA/pull/14) |
| [06](https://github.com/yigpan29/SIRA/issues/6) | issue-06-entradas-facturas | `af0e6c2` | [#15, integrado](https://github.com/yigpan29/SIRA/pull/15) |
| [07](https://github.com/yigpan29/SIRA/issues/7) | issue-07-costos | `1b5f6c6` | [#16, integrado](https://github.com/yigpan29/SIRA/pull/16) |
| [08](https://github.com/yigpan29/SIRA/issues/8) | issue-08-dashboard-alertas-reportes | `1cb7d0f`, `6abc206` | [#17, integrado](https://github.com/yigpan29/SIRA/pull/17) |
| [09](https://github.com/yigpan29/SIRA/issues/9) | issue-09-auditoria-calidad | `9dad383`, `9c95e8a` | [#18, integrado](https://github.com/yigpan29/SIRA/pull/18) |
| [10](https://github.com/yigpan29/SIRA/issues/10) | issue-10-documentacion-entregables | `c8676ed` (documentación inicial); ajustes posteriores sin commit | Sin PR en la consulta conservada; estado remoto posterior no verificado |

Los autores Git observados son Yini Pan / Yipan29; los PR pertenecen a `yigpan29`.
No se encontraron trailers de coautoría de agentes. Por tanto, Git identifica a la
responsable humana de los commits, pero no separa por sí solo la autoría manual y
asistida. El historial de contribuciones de Claude se conserva en el registro de
desarrollo como declaración de las sesiones previas, sin inventar una correspondencia
línea por línea ni validación independiente de sus modelos declarados.

Los ocho PR consultados no tienen revisiones formales publicadas en GitHub. Su estado
MERGED prueba integración, pero no acredita por sí solo una revisión humana según
PRD §16. La responsable debe confirmar o aportar esa evidencia. La issue 04 tiene
código en el árbol final, pero queda pendiente acreditar su PR o explicar cómo se integró.

## Skills y decisiones

| Skill / procedimiento | Uso verificable |
|---|---|
| `architecture-patterns` | Revisión actual de capas, dependencia ORM, puerto de extracción, fronteras transaccionales y límites. Uso previo declarado en arquitectura/autenticación/productos |
| `frontend-design` | Uso histórico declarado en AI_DEVELOPMENT_LOG y commit `7117e73`; interfaz documentada en [interfaz](interfaz.md). No se rediseña en issue 10 |
| [crear-migracion](../skills/crear-migracion.md) | Procedimiento propio versionado para Alembic |

Las skills de terceros están instaladas en `.agents/skills/`, excluido de Git. Este
repositorio conserva la identificación y aplicación, no una copia del paquete externo.
Las decisiones de transporte MCP, sesión y precisión provienen de la dirección según
el registro previo; las decisiones finales y alternativas descartadas están resumidas
en [arquitectura](architecture.md). No se incorporan nuevas dependencias.

## Demostración local

Estado real del corte: [inspeccion-local.json](evidencias/issue-10/inspeccion-local.json).
Hay 46 productos (45 activos), seis proveedores, 20 facturas, 24 entradas, 233
movimientos y 164 registros de costo. Las entradas están repartidas en 19 confirmadas,
dos canceladas y tres pendientes de revisión. Los 45 productos activos tienen
descripción, categoría y costo habitual. Hay una ficha incompleta fuera de ese conjunto.
La conciliación de los 46 saldos contra la suma de movimientos da **0 discrepancias**.

Datos disponibles: `backend/app/datos/catalogo_inicial.json`,
`backend/app/datos/demostracion.json` (46 fichas, 12 compras ficticias) y
`tests/facturas/factura-ficticia.{pdf,png,jpg}` / `factura-ilegible.pdf`.
El catálogo inicial se declara derivado de documentos de proveedores; no se presenta
como anónimo por defecto. Usar las facturas ficticias versionadas para una presentación
sin documentos privados. No subir ni publicar el volumen actual ni el respaldo.

En una instalación nueva de demostración, ejecutar los dos sembradores en el orden
del README. En esta revisión no se volvieron a sembrar compras en la base existente.

Guion propuesto, con acciones que escriben reservadas para la demostración:

1. Iniciar sesión y mostrar dashboard, estados, campana y reportes ya poblados.
2. Abrir un producto: movimientos, umbral y variaciones normales/promocionales.
3. Cargar una factura ficticia. Si se hará lectura real, comprobar previamente clave,
   modelo y presupuesto; explicar el envío del documento a OpenAI. La nueva llamada
   real no se ejecutó en esta issue.
4. Revisar asociaciones, factor de conversión y clasificación de costo; excluir una
   línea. Confirmar y comprobar cantidades/costos. Usar un número de factura no
   registrado para evitar que la demostración se detenga por duplicado.
5. Mostrar documento, reporte filtrado y descarga PDF/Excel; consultar su auditoría.
6. Mostrar una salida o ajuste y el cambio de alerta. Como alternativa sin internet,
   realizar el mismo flujo mediante entrada manual.

## Respaldo y recuperación comprobados

Se detuvieron frontend/backend durante el corte, se creó un dump custom de PostgreSQL
y un tar del volumen de documentos, y se reiniciaron ambos servicios. El dump se
restauró en `sira_restauracion_issue10_test`, una base nueva del mismo PostgreSQL;
los archivos, en el volumen independiente `sira_issue10_restauracion_archivos`.
No se sobrescribieron la base ni el volumen originales.

Resultado: 46 productos, 20 facturas, ocho referencias de archivos y 594 eventos;
revisión Alembic `3e0d7a16c4b2`; cero saldos sin conciliar. Los ocho archivos originales
coinciden con sus hashes almacenados y con los restaurados. Los destinos aislados
quedan disponibles para revisión. El respaldo está fuera de Git en
`%TEMP%/sira-issue10-respaldo/` y requiere conservación privada antes de limpiar temporales.

Esta prueba valida SQL y documentos del mismo corte. No prueba el arranque de toda
una segunda instalación ni una recuperación desde cero en otro equipo. El README
documenta ese procedimiento; queda su ensayo completo pendiente si se exige como entrega.

## Pendientes para aprobar y entregar

- Revisión humana y commit manual de los ajustes posteriores a `c8676ed`; sin nuevas operaciones de publicación en esta revisión.
- Resolver la segunda lectura selectiva frente a RNF-13 y la propuesta promocional por descuento frente a RN-16, descritas en [business-rules](business-rules.md).
- Acreditar PR de issue 04 y revisiones humanas de los PR anteriores.
- Revisión visual autenticada final y ensayo completo del guion con la persona que presenta.
- Prueba real controlada de OpenAI para la presentación, sujeta a presupuesto/configuración.
- No hay suite E2E automatizada de navegador; hay integración API, componentes y evidencia
  manual histórica. Medición de tiempo manual/asistido y objetivo RNF-08 pendientes.
- RF-35 permanece complementario no implementado. RF-44 y RF-48 están implementados
  en los términos de [outcome](outcome.md).
- Confirmar el listado final del profesor: el repositorio aporta PRD e Issue #10 como
  referencia, sin una rúbrica académica adicional verificada.

Estos pendientes impiden declarar la Definition of Done académica completamente cerrada.
La issue #10 estaba abierta en la consulta conservada; su estado posterior no se ha vuelto a verificar.


## Ajuste posterior — 2026-12-14

Reportes presenta cuatro pestañas independientes: Inventario, Entradas de inventario, Facturas y Variaciones de costos. Entradas incluye las manuales sin factura y los documentos en revisión o cancelados; Facturas incluye documentos registrados. Las capturas manuales con número siguen en Facturas aunque no tengan adjunto. Ambas exportaciones, PDF y Excel, respetan los filtros y omiten la paginación. La evidencia actual está en [criterios de aceptación](acceptance-criteria.md#actualización--reportes-independientes-issues-06-y-08-2026-12-14); las cifras de cortes anteriores de este documento son históricas. Cambios locales pendientes de revisión, sin commits ni push.
