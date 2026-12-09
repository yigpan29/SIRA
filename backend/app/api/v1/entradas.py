"""Entradas de inventario leídas con IA (RF-19 a RF-26). Solo traduce HTTP ↔ servicio.

Todas las rutas exigen sesión válida (RF-02): se incluyen en el router privado. El
documento original se sirve desde aquí, nunca desde una ruta pública (RNF-04, CP-18).

La confirmación, la cancelación y la corrección de un borrador son de la issue 06; aquí
no existen, y ninguna de estas rutas modifica existencias ni costos."""

from pathlib import Path
from typing import Annotated, Any

from fastapi import APIRouter, Depends, File, HTTPException, Query, Request, UploadFile, status
from fastapi.responses import FileResponse
from sqlalchemy.orm import Session

from app.api.dependencias import requerir_sesion
from app.core.config import Configuracion, obtener_configuracion
from app.db.session import obtener_sesion
from app.models.entrada import Entrada
from app.models.enums import EstadoEntrada, OrigenEntrada
from app.schemas.comunes import Pagina
from app.schemas.entradas import (
    ArchivoSalida,
    AvisoSalida,
    CoincidenciaProductoSalida,
    CoincidenciaProveedorSalida,
    ConteoEstados,
    EntradaDetalleSalida,
    EntradaResumen,
    FacturaExtraidaSalida,
    LineaSalida,
    ProductoCandidato,
)
from app.schemas.errores import ErrorRespuesta
from app.schemas.proveedores import ProveedorBreve
from app.services import entradas
from app.services.archivos import ArchivoNoValido
from app.services.autenticacion import SesionActiva
from app.services.entradas import LineaRevisada, Revision
from app.services.extraccion import FalloExtraccion
from app.services.extractor_mcp import ExtractorMCP

router = APIRouter(prefix="/entradas", tags=["entradas"])

MENSAJE_NO_EXISTE = "La entrada no existe."
ERRORES = {
    404: {"model": ErrorRespuesta},
    409: {"model": ErrorRespuesta},
    422: {"model": ErrorRespuesta},
}
ERRORES_PROCESO = {**ERRORES, 502: {"model": ErrorRespuesta}, 503: {"model": ErrorRespuesta}}

# Un fallo del servicio de IA no es culpa de la petición: se distingue el servicio que
# no está disponible (503) del que respondió algo inservible (502) (PRD §10, RF-26).
ESTADOS_DE_FALLO: dict[FalloExtraccion, int] = {
    FalloExtraccion.SIN_CONFIGURACION: status.HTTP_503_SERVICE_UNAVAILABLE,
    FalloExtraccion.NO_DISPONIBLE: status.HTTP_503_SERVICE_UNAVAILABLE,
    FalloExtraccion.TIEMPO_AGOTADO: status.HTTP_504_GATEWAY_TIMEOUT,
    FalloExtraccion.RESPUESTA_NO_VALIDA: status.HTTP_502_BAD_GATEWAY,
    FalloExtraccion.DOCUMENTO_NO_ADMITIDO: status.HTTP_422_UNPROCESSABLE_CONTENT,
}


def directorio_archivos(
    configuracion: Configuracion = Depends(obtener_configuracion),
) -> Path:
    return configuracion.archivos_dir


def obtener_extractor(
    configuracion: Configuracion = Depends(obtener_configuracion),
) -> ExtractorMCP:
    """Adaptador del puerto de extracción. Es una dependencia para que las pruebas
    puedan sustituirlo por un doble y la suite no llame a OpenAI (AGENTS §10)."""
    return ExtractorMCP(configuracion)


# --- Traducción de los modelos a los contratos ---------------------------------------


def _proveedor_breve(proveedor: Any) -> ProveedorBreve | None:
    return ProveedorBreve.model_validate(proveedor) if proveedor is not None else None


def _coincidencia_proveedor(revision: Revision) -> CoincidenciaProveedorSalida:
    coincidencia = revision.proveedor
    return CoincidenciaProveedorSalida(
        tipo=coincidencia.tipo.value,
        motivo=coincidencia.motivo,
        proveedor=_proveedor_breve(coincidencia.proveedor),
        candidatos=[ProveedorBreve.model_validate(p) for p in coincidencia.candidatos],
        nombre_leido=revision.proveedor_leido,
        ruc_leido=revision.ruc_leido,
    )


def _coincidencia_producto(linea: LineaRevisada) -> CoincidenciaProductoSalida:
    coincidencia = linea.coincidencia
    return CoincidenciaProductoSalida(
        tipo=coincidencia.tipo.value,
        motivo=coincidencia.motivo,
        producto=(
            ProductoCandidato.model_validate(coincidencia.producto)
            if coincidencia.producto is not None
            else None
        ),
        candidatos=[ProductoCandidato.model_validate(p) for p in coincidencia.candidatos],
        factor_conversion_conocido=coincidencia.factor_conversion_conocido,
    )


def _observaciones(detalle: Any) -> list[str]:
    originales = detalle.datos_originales or {}
    valores = originales.get("observaciones") if isinstance(originales, dict) else None
    return [v for v in valores if isinstance(v, str)] if isinstance(valores, list) else []


def _promocion_sugerida(detalle: Any) -> bool | None:
    originales = detalle.datos_originales or {}
    valor = originales.get("promocion_sugerida") if isinstance(originales, dict) else None
    return valor if isinstance(valor, bool) else None


def _linea(linea: LineaRevisada) -> LineaSalida:
    detalle = linea.detalle
    return LineaSalida(
        id=detalle.id,
        orden=detalle.orden,
        codigo=detalle.codigo,
        descripcion=detalle.descripcion,
        cantidad=detalle.cantidad,
        unidad=detalle.unidad,
        costo_unitario=detalle.costo_unitario,
        descuento=detalle.descuento,
        importe=detalle.importe,
        promocion_sugerida=_promocion_sugerida(detalle),
        observaciones=_observaciones(detalle),
        incluido=detalle.incluido,
        producto_id=detalle.producto_id,
        coincidencia=_coincidencia_producto(linea),
    )


def _factura(revision: Revision) -> FacturaExtraidaSalida | None:
    factura = revision.factura
    if factura is None:
        return None
    return FacturaExtraidaSalida(
        id=factura.id,
        numero_original=factura.numero_original,
        numero_normalizado=factura.numero_normalizado,
        fecha=factura.fecha,
        moneda=factura.moneda,
        subtotal=factura.subtotal,
        descuento=factura.descuento,
        impuesto=factura.impuesto,
        total=factura.total,
        estado=factura.estado.value,
        proveedor=_proveedor_breve(factura.proveedor),
    )


def _detalle(revision: Revision) -> EntradaDetalleSalida:
    entrada = revision.entrada
    return EntradaDetalleSalida(
        id=entrada.id,
        origen=entrada.origen.value,
        estado=entrada.estado.value,
        fecha=entrada.fecha,
        motivo=entrada.motivo,
        factura=_factura(revision),
        archivo=(
            ArchivoSalida.model_validate(revision.archivo) if revision.archivo is not None else None
        ),
        proveedor_sugerido=_coincidencia_proveedor(revision),
        lineas=[_linea(linea) for linea in revision.lineas],
        avisos=[
            AvisoSalida(
                tipo=aviso.tipo.value,
                mensaje=aviso.mensaje,
                entrada_id=aviso.entrada_id,
                factura_id=aviso.factura_id,
            )
            for aviso in revision.avisos
        ],
        suma_lineas=revision.suma_lineas,
        extraccion_modelo=entrada.extraccion_modelo,
        extraccion_fecha=entrada.extraccion_fecha,
        extraccion_error=entrada.extraccion_error,
        extraccion_intentos=entrada.extraccion_intentos,
    )


def _resumen(bd: Session, entrada: Entrada) -> EntradaResumen:
    from app.repositories import entradas as repositorio

    factura = entrada.factura
    archivo = repositorio.archivo_de_entrada(bd, entrada.id)
    proveedor = entrada.proveedor or (factura.proveedor if factura is not None else None)
    return EntradaResumen(
        id=entrada.id,
        origen=entrada.origen.value,
        estado=entrada.estado.value,
        fecha=entrada.fecha,
        proveedor=_proveedor_breve(proveedor),
        numero_factura=factura.numero_original if factura is not None else None,
        fecha_factura=factura.fecha if factura is not None else None,
        total=factura.total if factura is not None else None,
        nombre_archivo=archivo.nombre_original if archivo is not None else None,
        total_lineas=len(entrada.detalles),
        extraccion_error=entrada.extraccion_error,
    )


def _revisar(bd: Session, entrada_id: int) -> Revision:
    try:
        entrada = entradas.obtener(bd, entrada_id)
    except entradas.NoEncontrada:
        raise HTTPException(status.HTTP_404_NOT_FOUND, MENSAJE_NO_EXISTE) from None
    return entradas.revisar(bd, entrada)


# --- Rutas ---------------------------------------------------------------------------


@router.get("", response_model=Pagina[EntradaResumen])
def listar(
    estado: EstadoEntrada | None = Query(None, description="Sin valor: todos los estados"),
    origen: OrigenEntrada | None = Query(None),
    proveedor_id: int | None = Query(None, ge=1),
    busqueda: str | None = Query(None, max_length=200, description="Número o nombre del archivo"),
    orden: entradas.OrdenEntradas | None = Query(
        None, description="`fecha` o `-fecha`. Sin valor: la más reciente primero."
    ),
    pagina: int = Query(1, ge=1),
    por_pagina: int = Query(20, ge=1, le=100),
    bd: Session = Depends(obtener_sesion),
) -> Pagina[EntradaResumen]:
    elementos, total = entradas.listar(
        bd,
        estado=estado,
        origen=origen,
        proveedor_id=proveedor_id,
        busqueda=busqueda,
        orden=orden,
        pagina=pagina,
        por_pagina=por_pagina,
    )
    return Pagina.de([_resumen(bd, e) for e in elementos], total, pagina, por_pagina)


@router.get("/conteos", response_model=list[ConteoEstados])
def conteos(bd: Session = Depends(obtener_sesion)) -> list[ConteoEstados]:
    """Entradas por estado, para las pestañas del listado."""
    totales = entradas.contar_por_estado(bd)
    return [
        ConteoEstados(estado=estado.value, total=totales.get(estado, 0))
        for estado in EstadoEntrada
    ]


@router.post(
    "",
    response_model=EntradaDetalleSalida,
    status_code=status.HTTP_201_CREATED,
    responses=ERRORES,
)
def crear(
    archivo: Annotated[UploadFile, File(description="Factura en PDF, JPEG o PNG")],
    activa: SesionActiva = Depends(requerir_sesion),
    bd: Session = Depends(obtener_sesion),
    configuracion: Configuracion = Depends(obtener_configuracion),
    directorio: Path = Depends(directorio_archivos),
) -> EntradaDetalleSalida:
    """Carga una factura y abre el borrador (RF-19).

    El archivo se valida por su contenido real, no por su nombre. La lectura con IA no
    se dispara aquí: ocurre solo cuando la persona la pide (RNF-13)."""
    try:
        entrada = entradas.crear_con_documento(
            bd,
            activa.cuenta_id,
            flujo=archivo.file,
            nombre=archivo.filename,
            tipo_declarado=archivo.content_type,
            directorio=directorio,
            maximo_bytes=configuracion.archivo_maximo_bytes,
        )
    except ArchivoNoValido as error:
        raise HTTPException(status.HTTP_422_UNPROCESSABLE_CONTENT, error.mensaje) from None
    return _detalle(entradas.revisar(bd, entrada))


@router.get("/{entrada_id}", response_model=EntradaDetalleSalida, responses=ERRORES)
def consultar(entrada_id: int, bd: Session = Depends(obtener_sesion)) -> EntradaDetalleSalida:
    """Borrador con sus líneas, las coincidencias del catálogo y los avisos.

    Las coincidencias se recalculan en cada consulta: si acabas de registrar el producto
    que faltaba, aparece aquí sin volver a procesar la factura (RNF-13)."""
    return _detalle(_revisar(bd, entrada_id))


@router.post("/{entrada_id}/archivo", response_model=EntradaDetalleSalida, responses=ERRORES)
def sustituir_archivo(
    entrada_id: int,
    archivo: Annotated[UploadFile, File(description="Factura en PDF, JPEG o PNG")],
    activa: SesionActiva = Depends(requerir_sesion),
    bd: Session = Depends(obtener_sesion),
    configuracion: Configuracion = Depends(obtener_configuracion),
    directorio: Path = Depends(directorio_archivos),
) -> EntradaDetalleSalida:
    """Sustituye el documento del borrador, por ejemplo tras cargar el archivo equivocado."""
    try:
        entrada = entradas.reemplazar_documento(
            bd,
            entrada_id,
            activa.cuenta_id,
            flujo=archivo.file,
            nombre=archivo.filename,
            tipo_declarado=archivo.content_type,
            directorio=directorio,
            maximo_bytes=configuracion.archivo_maximo_bytes,
        )
    except entradas.NoEncontrada:
        raise HTTPException(status.HTTP_404_NOT_FOUND, MENSAJE_NO_EXISTE) from None
    except entradas.EstadoNoPermitido as error:
        raise HTTPException(status.HTTP_409_CONFLICT, error.mensaje) from None
    except ArchivoNoValido as error:
        raise HTTPException(status.HTTP_422_UNPROCESSABLE_CONTENT, error.mensaje) from None
    return _detalle(entradas.revisar(bd, entrada))


@router.get("/{entrada_id}/archivo", responses=ERRORES)
def descargar_archivo(
    entrada_id: int,
    request: Request,
    bd: Session = Depends(obtener_sesion),
    directorio: Path = Depends(directorio_archivos),
) -> FileResponse:
    """Devuelve el documento original para verlo o descargarlo (RF-27, CP-18).

    El archivo vive fuera de toda ruta pública: llega solo por aquí, con sesión válida y
    con su nombre original, no con el nombre interno."""
    try:
        archivo, ruta = entradas.documento(bd, entrada_id, directorio=directorio)
    except entradas.NoEncontrada:
        raise HTTPException(status.HTTP_404_NOT_FOUND, MENSAJE_NO_EXISTE) from None
    except entradas.SinArchivo:
        raise HTTPException(
            status.HTTP_404_NOT_FOUND, "Esta entrada no tiene ningún documento cargado."
        ) from None
    # `descargar=1` fuerza la descarga; sin él, el navegador lo muestra incrustado.
    disposicion = "attachment" if request.query_params.get("descargar") else "inline"
    return FileResponse(
        ruta,
        media_type=archivo.tipo_mime,
        filename=archivo.nombre_original,
        content_disposition_type=disposicion,
        headers={
            # El documento es privado: ni el navegador ni un intermediario lo almacenan.
            "Cache-Control": "private, no-store",
            # El navegador no adivina el tipo: lo trata como lo declara el servidor.
            "X-Content-Type-Options": "nosniff",
        },
    )


@router.post(
    "/{entrada_id}/procesar", response_model=EntradaDetalleSalida, responses=ERRORES_PROCESO
)
def procesar(
    entrada_id: int,
    forzar: bool = Query(
        False,
        description="Vuelve a leer una factura ya procesada. Sin esto, no se repite la "
        "llamada al servicio de IA (RNF-13).",
    ),
    activa: SesionActiva = Depends(requerir_sesion),
    bd: Session = Depends(obtener_sesion),
    directorio: Path = Depends(directorio_archivos),
    extractor: ExtractorMCP = Depends(obtener_extractor),
) -> EntradaDetalleSalida:
    """Lee la factura con IA y deja el resultado pendiente de revisión (RF-20 a RF-24).

    Nunca modifica existencias ni costos, y un fallo deja el borrador intacto para
    reintentar o capturar la factura a mano (RF-26)."""
    try:
        entrada = entradas.procesar(
            bd, entrada_id, activa.cuenta_id, extractor, directorio=directorio, forzar=forzar
        )
    except entradas.NoEncontrada:
        raise HTTPException(status.HTTP_404_NOT_FOUND, MENSAJE_NO_EXISTE) from None
    except entradas.SinArchivo:
        raise HTTPException(
            status.HTTP_409_CONFLICT, "Carga el documento de la factura antes de procesarla."
        ) from None
    except entradas.EstadoNoPermitido as error:
        raise HTTPException(status.HTTP_409_CONFLICT, error.mensaje) from None
    except entradas.LecturaFallida as error:
        raise HTTPException(
            ESTADOS_DE_FALLO.get(error.fallo, status.HTTP_502_BAD_GATEWAY), error.mensaje
        ) from None
    return _detalle(entradas.revisar(bd, entrada))
