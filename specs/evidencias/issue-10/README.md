# Evidencias de la Issue 10

Fecha de corte: 2026-12-13 (America/Panama). Código: `9c95e8a`.
No se modificó código funcional durante estas comprobaciones.

| Archivo | Procedencia |
|---|---|
| backend.txt | `backend/.venv/Scripts/python -m pytest -q`, desde backend, contra `sira_entrega_test` |
| frontend.txt | `npm test -- --maxWorkers=1`, desde frontend |
| frontend-estatico.txt | `npm run typecheck`, `npm run lint`, `npm run build` |
| mcp.txt | `.venv/Scripts/python -m pytest -q`, desde mcp-server |
| rutas.txt | Métodos/rutas de `http://127.0.0.1:8000/api/openapi.json` |
| trazabilidad.json | GitHub CLI: issues/PR de todos los estados, revisiones publicadas y commit remoto de main |
| inspeccion-local.json | Consultas SQL de conteos/conciliación y comparación SHA-256 de archivos originales/restaurados |

Los cuatro TXT de pruebas conservan salida de comandos mediante `Tee-Object`.
No incluyen variables de conexión, contraseñas, documentos ni archivos de respaldo.
Los JSON son resúmenes de consultas ejecutadas, sin contenido de facturas ni rutas
individuales del volumen privado. No constituyen una aprobación humana.

La base restaurada `sira_restauracion_issue10_test` y el volumen aislado
`sira_issue10_restauracion_archivos` se conservaron para revisión local. No se arrancó
una segunda aplicación usando esos destinos. Los respaldos permanecen fuera de Git;
su ubicación y el alcance de la verificación se describen en [entrega](../../entrega.md).
