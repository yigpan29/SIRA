"""Entradas de inventario (RF-19 a RF-34). Solo traduce HTTP ↔ servicio.

Todas las rutas exigen sesión válida (RF-02): se incluyen en el router privado. El
documento original se sirve desde aquí, nunca desde una ruta pública (RNF-04, CP-18).

Qué modifica cada ruta:

- cargar, leer y corregir (`POST`, `PATCH`, líneas) dejan una **propuesta**: no tocan
  existencias ni costos, por mucho que se corrija (PRD §7.4);
- `POST /{id}/confirmar` es la única que registra mercancía, y lo hace en una sola
  transacción (RF-33, RN-07);
- `POST /{id}/cancelar` descarta el borrador sin tocar nada (RF-34)."""

from pathlib import Path
from typing import Annotated, Any

from fastapi import APIRouter, Depends, File, HTTPException, Query, Request, UploadFile, status
from fastapi.responses import FileResponse
from sqlalchemy.orm import Session

from app.api.dependencias import requerir_sesion
from app.api.documentos import directorio_archivos, respuesta_de_documento
from app.api.errores import error_en_campo
from app.core.config import Configuracion, obtener_configuracion
from app.db.session import obtener_sesion
from app.models.entrada import Entrada
from app.models.enums import EstadoEntrada, OrigenEntrada
from app.schemas.comunes import Pagina
from app.schemas.entradas import (
    ArchivoSalida,
    AvisoSalida,
    CancelarEntrada,
    CodigoPrevistoSalida,
    CoincidenciaProductoSalida,
    CoincidenciaProveedorSalida,
    ConfirmacionSalida,
    ConteoEstados,
    DescartarAnotacion,
    EntradaCorregir,
    EntradaDetalleSalida,
    EntradaManualEntrada,
    EntradaResumen,
    FacturaExtraidaSalida,
    LineaAplicadaSalida,
    LineaCorregir,
    LineaNueva,
    LineaSalida,
    ProductoCandidato,
    ProductoNuevoEntrada,
    ProductoPropuestoSalida,
    ProveedorNuevoEntrada,
    ProveedorPropuestoSalida,
    RequisitoSalida,
    VariacionSalida,
)
from app.schemas.errores import ErrorRespuesta
from app.schemas.proveedores import ProveedorBreve
from app.services import borradores, confirmacion, costos, entradas, inventario, productos
from app.services.archivos import ArchivoNoValido
from app.services.autenticacion import SesionActiva
from app.services.entradas import LineaRevisada, Revision
from app.services.extraccion import FalloExtraccion
from app.services.extractor_mcp import ExtractorMCP

router = APIRouter(prefix="/entradas", tags=["entradas"])

MENSAJE_NO_EXISTE = "La entrada no existe."
DESCRIPCION_REPETIDO = "Carga el archivo aunque el mismo contenido ya esté en otra entrada."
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


def _variacion(variacion: costos.Variacion | None) -> VariacionSalida | None:
    if variacion is None:
        return None
    return VariacionSalida(
        costo_anterior=variacion.costo_anterior,
        costo_nuevo=variacion.costo_nuevo,
        diferencia=variacion.diferencia,
        porcentaje=variacion.porcentaje,
        sentido=variacion.sentido,
    )


def _producto_propuesto(detalle: Any) -> ProductoPropuestoSalida | None:
    datos = detalle.producto_nuevo
    return ProductoPropuestoSalida.model_validate(datos) if datos else None


def _proveedor_propuesto(entrada: Entrada) -> ProveedorPropuestoSalida | None:
    datos = entrada.proveedor_nuevo
    return ProveedorPropuestoSalida.model_validate(datos) if datos else None


def _linea(linea: LineaRevisada) -> LineaSalida:
    detalle = linea.detalle
    return LineaSalida(
        id=detalle.id,
        orden=detalle.orden,
        codigo=detalle.codigo,
        descripcion=detalle.descripcion,
        cantidad=detalle.cantidad,
        unidad=detalle.unidad,
        factor_conversion=detalle.factor_conversion,
        costo_unitario=detalle.costo_unitario,
        descuento=detalle.descuento,
        importe=detalle.importe,
        promocion_sugerida=_promocion_sugerida(detalle),
        tipo_costo=detalle.tipo_costo.value if detalle.tipo_costo is not None else None,
        factor_efectivo=linea.factor_efectivo,
        tipo_costo_efectivo=(
            linea.tipo_costo_efectivo.value if linea.tipo_costo_efectivo is not None else None
        ),
        observaciones=_observaciones(detalle),
        incluido=detalle.incluido,
        leida=detalle.datos_originales is not None,
        producto_id=detalle.producto_id,
        producto=(
            ProductoCandidato.model_validate(linea.producto) if linea.producto is not None else None
        ),
        producto_nuevo=_producto_propuesto(detalle),
        codigo_previsto=linea.codigo_previsto,
        coincidencia=_coincidencia_producto(linea),
        cantidad_base=linea.cantidad_base,
        costo_neto=linea.costo_neto,
        variacion=_variacion(linea.variacion),
        existencias_anterior=linea.existencias_anterior,
        existencias_resultantes=linea.existencias_resultantes,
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
        subtotal=factura.subtotal,
        descuento=factura.descuento,
        impuesto=factura.impuesto,
        total=factura.total,
        estado=factura.estado.value,
        proveedor=_proveedor_breve(factura.proveedor),
    )


def _detalle(bd: Session, revision: Revision) -> EntradaDetalleSalida:
    entrada = revision.entrada
    pendientes = confirmacion.requisitos(bd, entrada)
    return EntradaDetalleSalida(
        id=entrada.id,
        origen=entrada.origen.value,
        estado=entrada.estado.value,
        fecha=entrada.fecha,
        fecha_confirmacion=entrada.fecha_confirmacion,
        motivo=entrada.motivo,
        totales_manual=entradas.totales_manual(entrada),
        proveedor=_proveedor_breve(entrada.proveedor),
        proveedor_nuevo=_proveedor_propuesto(entrada),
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
        requisitos=[
            RequisitoSalida(mensaje=r.mensaje, linea_id=r.linea_id) for r in pendientes
        ],
        puede_confirmarse=not pendientes,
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
        total=factura.total if factura is not None else (
            totales.total if (totales := entradas.totales_manual(entrada)) is not None else None
        ),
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
    permitir_repetido: bool = Query(False, description=DESCRIPCION_REPETIDO),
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
            permitir_repetido=permitir_repetido,
        )
    except entradas.ArchivoRepetido as error:
        raise error_en_campo(status.HTTP_409_CONFLICT, "archivo", error.mensaje) from None
    except ArchivoNoValido as error:
        raise HTTPException(status.HTTP_422_UNPROCESSABLE_CONTENT, error.mensaje) from None
    return _detalle(bd, entradas.revisar(bd, entrada))


@router.get("/{entrada_id}", response_model=EntradaDetalleSalida, responses=ERRORES)
def consultar(entrada_id: int, bd: Session = Depends(obtener_sesion)) -> EntradaDetalleSalida:
    """Borrador con sus líneas, las coincidencias del catálogo y los avisos.

    Las coincidencias se recalculan en cada consulta: si acabas de registrar el producto
    que faltaba, aparece aquí sin volver a procesar la factura (RNF-13)."""
    return _detalle(bd, _revisar(bd, entrada_id))


@router.get(
    "/{entrada_id}/lineas/{linea_id}/codigo-previsto",
    response_model=CodigoPrevistoSalida,
    responses=ERRORES,
)
def codigo_previsto(
    entrada_id: int,
    linea_id: int,
    categoria_id: int | None = Query(None, ge=1),
    codigo_proveedor: str | None = Query(None, max_length=100),
    bd: Session = Depends(obtener_sesion),
) -> CodigoPrevistoSalida:
    """Qué código interno recibiría el producto que se está proponiendo para la línea.

    Solo consulta: el código se asigna al confirmar (RF-29)."""
    try:
        entrada = entradas.obtener(bd, entrada_id)
    except entradas.NoEncontrada:
        raise HTTPException(status.HTTP_404_NOT_FOUND, MENSAJE_NO_EXISTE) from None
    propuesta = {"categoria_id": categoria_id, "codigo_proveedor": codigo_proveedor}
    previstos = entradas.codigos_previstos(bd, entrada, {linea_id: propuesta})
    if linea_id not in previstos:
        raise HTTPException(status.HTTP_404_NOT_FOUND, borradores.MENSAJE_LINEA_NO_EXISTE)
    return CodigoPrevistoSalida(codigo=previstos[linea_id])


@router.post("/{entrada_id}/archivo", response_model=EntradaDetalleSalida, responses=ERRORES)
def sustituir_archivo(
    entrada_id: int,
    archivo: Annotated[UploadFile, File(description="Factura en PDF, JPEG o PNG")],
    activa: SesionActiva = Depends(requerir_sesion),
    bd: Session = Depends(obtener_sesion),
    configuracion: Configuracion = Depends(obtener_configuracion),
    directorio: Path = Depends(directorio_archivos),
    permitir_repetido: bool = Query(False, description=DESCRIPCION_REPETIDO),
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
            permitir_repetido=permitir_repetido,
        )
    except entradas.ArchivoRepetido as error:
        raise error_en_campo(status.HTTP_409_CONFLICT, "archivo", error.mensaje) from None
    except entradas.NoEncontrada:
        raise HTTPException(status.HTTP_404_NOT_FOUND, MENSAJE_NO_EXISTE) from None
    except entradas.EstadoNoPermitido as error:
        raise HTTPException(status.HTTP_409_CONFLICT, error.mensaje) from None
    except ArchivoNoValido as error:
        raise HTTPException(status.HTTP_422_UNPROCESSABLE_CONTENT, error.mensaje) from None
    return _detalle(bd, entradas.revisar(bd, entrada))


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
    return respuesta_de_documento(archivo, ruta, request=request)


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
    return _detalle(bd, entradas.revisar(bd, entrada))


# --- Corrección del borrador (RF-28 a RF-31) -----------------------------------------


def _propuesta_proveedor(datos: ProveedorNuevoEntrada | None) -> borradores.ProveedorPropuesto | None:
    if datos is None:
        return None
    return borradores.ProveedorPropuesto(**datos.model_dump())


def _propuesta_producto(datos: ProductoNuevoEntrada | None) -> borradores.ProductoPropuesto | None:
    if datos is None:
        return None
    return borradores.ProductoPropuesto(**datos.model_dump())


def _cambios_generales(cuerpo: EntradaCorregir) -> dict[str, Any]:
    """Solo los campos que vinieron en la petición, con las propuestas ya convertidas.

    `exclude_unset` es lo que distingue «no lo envío» de «ponlo en nulo»: sin eso, un
    PATCH de un solo campo borraría todo lo demás."""
    cambios = cuerpo.model_dump(exclude_unset=True)
    if "proveedor_nuevo" in cambios:
        cambios["proveedor_nuevo"] = _propuesta_proveedor(cuerpo.proveedor_nuevo)
    return cambios


def _cambios_linea(cuerpo: LineaCorregir) -> dict[str, Any]:
    cambios = cuerpo.model_dump(exclude_unset=True)
    if "producto_nuevo" in cambios:
        cambios["producto_nuevo"] = _propuesta_producto(cuerpo.producto_nuevo)
    if "tipo_costo" in cambios:
        cambios["tipo_costo"] = cuerpo.tipo_costo
    return cambios


def _traducir_correccion(error: Exception) -> HTTPException:
    """Errores de la corrección de un borrador, a su código HTTP (PRD §10)."""
    if isinstance(error, entradas.NoEncontrada):
        return HTTPException(status.HTTP_404_NOT_FOUND, MENSAJE_NO_EXISTE)
    if isinstance(error, borradores.LineaNoEncontrada):
        return HTTPException(status.HTTP_404_NOT_FOUND, borradores.MENSAJE_LINEA_NO_EXISTE)
    if isinstance(error, borradores.LineaNoBorrable):
        return HTTPException(status.HTTP_409_CONFLICT, borradores.MENSAJE_LINEA_LEIDA)
    if isinstance(error, entradas.EstadoNoPermitido):
        return HTTPException(status.HTTP_409_CONFLICT, error.mensaje)
    if isinstance(error, borradores.DatoNoValido):
        return HTTPException(status.HTTP_422_UNPROCESSABLE_CONTENT, error.mensaje)
    raise error  # pragma: no cover - ERRORES_BORRADOR es exhaustiva


# Lo que puede fallar al corregir un borrador; cualquier otra cosa es un error real y
# sube como 500, sin quedar enmascarada aquí.
ERRORES_BORRADOR = (
    entradas.NoEncontrada,
    entradas.EstadoNoPermitido,
    borradores.DatoNoValido,
    borradores.LineaNoEncontrada,
    borradores.LineaNoBorrable,
)

ERRORES_CORRECCION = {
    404: {"model": ErrorRespuesta},
    409: {"model": ErrorRespuesta},
    422: {"model": ErrorRespuesta},
}


@router.post(
    "/manual",
    response_model=EntradaDetalleSalida,
    status_code=status.HTTP_201_CREATED,
    responses=ERRORES_CORRECCION,
)
def crear_manual(
    cuerpo: EntradaManualEntrada,
    activa: SesionActiva = Depends(requerir_sesion),
    bd: Session = Depends(obtener_sesion),
) -> EntradaDetalleSalida:
    """Abre una entrada escrita a mano, sin IA y sin documento (RF-31).

    Queda lista para escribirle las líneas. Sin factura no se crea ningún documento
    fiscal: el motivo es lo que identifica el origen de la mercancía (RN-10)."""
    try:
        entrada = borradores.crear_manual(
            bd,
            activa.cuenta_id,
            motivo=cuerpo.motivo,
            proveedor_id=cuerpo.proveedor_id,
            proveedor_nuevo=_propuesta_proveedor(cuerpo.proveedor_nuevo),
            lineas=[_cambios_linea(linea) for linea in cuerpo.lineas],
            numero=cuerpo.numero,
            fecha=cuerpo.fecha,
        )
    except ERRORES_BORRADOR as error:
        raise _traducir_correccion(error) from None
    return _detalle(bd, entradas.revisar(bd, entrada))


@router.patch("/{entrada_id}", response_model=EntradaDetalleSalida, responses=ERRORES_CORRECCION)
def corregir(
    entrada_id: int,
    cuerpo: EntradaCorregir,
    activa: SesionActiva = Depends(requerir_sesion),
    bd: Session = Depends(obtener_sesion),
) -> EntradaDetalleSalida:
    """Corrige los datos generales y asocia el proveedor (RF-28, RF-29).

    Nada de esto registra mercancía: el borrador sigue siendo una propuesta hasta que se
    confirma (PRD §7.4)."""
    try:
        entrada = borradores.corregir(bd, entrada_id, _cambios_generales(cuerpo), activa.cuenta_id)
    except ERRORES_BORRADOR as error:
        raise _traducir_correccion(error) from None
    return _detalle(bd, entradas.revisar(bd, entrada))


@router.post(
    "/{entrada_id}/lineas",
    response_model=EntradaDetalleSalida,
    status_code=status.HTTP_201_CREATED,
    responses=ERRORES_CORRECCION,
)
def agregar_linea(
    entrada_id: int,
    cuerpo: LineaNueva,
    activa: SesionActiva = Depends(requerir_sesion),
    bd: Session = Depends(obtener_sesion),
) -> EntradaDetalleSalida:
    """Añade una línea escrita a mano (RF-31)."""
    try:
        entrada = borradores.agregar_linea(
            bd, entrada_id, _cambios_linea(cuerpo), activa.cuenta_id
        )
    except ERRORES_BORRADOR as error:
        raise _traducir_correccion(error) from None
    return _detalle(bd, entradas.revisar(bd, entrada))


@router.patch(
    "/{entrada_id}/lineas/{linea_id}",
    response_model=EntradaDetalleSalida,
    responses=ERRORES_CORRECCION,
)
def corregir_linea(
    entrada_id: int,
    linea_id: int,
    cuerpo: LineaCorregir,
    activa: SesionActiva = Depends(requerir_sesion),
    bd: Session = Depends(obtener_sesion),
) -> EntradaDetalleSalida:
    """Corrige una línea: producto, cantidad, factor, costo, clasificación o exclusión
    (RF-28, RF-30, RN-05, RN-16).

    Excluir una línea (`incluido: false`) la deja visible en la factura y fuera del
    inventario (RF-30)."""
    try:
        entrada = borradores.corregir_linea(
            bd, entrada_id, linea_id, _cambios_linea(cuerpo), activa.cuenta_id
        )
    except ERRORES_BORRADOR as error:
        raise _traducir_correccion(error) from None
    return _detalle(bd, entradas.revisar(bd, entrada))


@router.delete(
    "/{entrada_id}/lineas/{linea_id}",
    response_model=EntradaDetalleSalida,
    responses=ERRORES_CORRECCION,
)
def borrar_linea(
    entrada_id: int,
    linea_id: int,
    activa: SesionActiva = Depends(requerir_sesion),
    bd: Session = Depends(obtener_sesion),
) -> EntradaDetalleSalida:
    """Borra una línea escrita a mano. Una línea leída de la factura no se borra: se
    excluye, y así sigue visible en el documento (RF-30)."""
    try:
        entrada = borradores.borrar_linea(bd, entrada_id, linea_id, activa.cuenta_id)
    except ERRORES_BORRADOR as error:
        raise _traducir_correccion(error) from None
    return _detalle(bd, entradas.revisar(bd, entrada))


@router.post(
    "/{entrada_id}/anotaciones/descartar",
    response_model=EntradaDetalleSalida,
    responses=ERRORES_CORRECCION,
)
def descartar_anotacion(
    entrada_id: int,
    cuerpo: DescartarAnotacion,
    bd: Session = Depends(obtener_sesion),
) -> EntradaDetalleSalida:
    """Deja de mostrar una anotación de la lectura. No cambia datos ni inventario."""
    try:
        entrada = entradas.descartar_anotacion(bd, entrada_id, cuerpo.mensaje)
    except entradas.NoEncontrada:
        raise HTTPException(status.HTTP_404_NOT_FOUND, MENSAJE_NO_EXISTE) from None
    return _detalle(bd, entradas.revisar(bd, entrada))


# --- Confirmación y cancelación (RF-33, RF-34) ---------------------------------------


@router.post(
    "/{entrada_id}/confirmar",
    response_model=ConfirmacionSalida,
    responses=ERRORES_CORRECCION,
)
def confirmar(
    entrada_id: int,
    activa: SesionActiva = Depends(requerir_sesion),
    bd: Session = Depends(obtener_sesion),
) -> ConfirmacionSalida:
    """Registra la entrada: factura, movimientos, costos y existencias (RF-33).

    Es la única ruta que modifica inventario, y lo hace en una sola transacción. Es
    idempotente: repetir la petición no vuelve a sumar existencias (RN-07, CP-06)."""
    try:
        resultado = confirmacion.confirmar(bd, entrada_id, activa.cuenta_id)
    except entradas.NoEncontrada:
        raise HTTPException(status.HTTP_404_NOT_FOUND, MENSAJE_NO_EXISTE) from None
    except confirmacion.RequisitosPendientes as error:
        raise HTTPException(status.HTTP_422_UNPROCESSABLE_CONTENT, error.mensaje) from None
    except confirmacion.FacturaDuplicada as error:
        raise HTTPException(status.HTTP_409_CONFLICT, error.mensaje) from None
    except entradas.EstadoNoPermitido as error:
        raise HTTPException(status.HTTP_409_CONFLICT, error.mensaje) from None
    except inventario.ProductoInactivo:
        raise HTTPException(
            status.HTTP_409_CONFLICT,
            "Uno de los productos está desactivado. Reactívalo antes de confirmar.",
        ) from None
    except productos.CodigoInternoDuplicado as error:
        raise HTTPException(
            status.HTTP_409_CONFLICT,
            f"El código interno {error.codigo} ya está en uso. Cámbialo antes de confirmar.",
        ) from None
    except productos.CodigoProveedorEnUso:
        raise HTTPException(
            status.HTTP_409_CONFLICT,
            "Ese código de proveedor ya identifica a otro producto. Revísalo antes de confirmar.",
        ) from None
    return ConfirmacionSalida(
        entrada=_detalle(bd, entradas.revisar(bd, resultado.entrada)),
        lineas=[
            LineaAplicadaSalida(
                linea_id=linea.linea_id,
                producto_id=linea.producto_id,
                producto_creado=linea.producto_creado,
                cantidad_base=linea.cantidad_base,
                existencias_anterior=linea.existencias_anterior,
                existencias_posterior=linea.existencias_posterior,
                costo_neto=linea.costo_neto,
                tipo_costo=linea.tipo_costo.value,
                variacion=_variacion(linea.variacion),
            )
            for linea in resultado.lineas
        ],
        proveedor_creado_id=resultado.proveedor_creado_id,
        productos_creados=resultado.productos_creados,
        ya_estaba_confirmada=resultado.ya_estaba_confirmada,
    )


@router.post(
    "/{entrada_id}/cancelar", response_model=EntradaDetalleSalida, responses=ERRORES_CORRECCION
)
def cancelar(
    entrada_id: int,
    cuerpo: CancelarEntrada | None = None,
    activa: SesionActiva = Depends(requerir_sesion),
    bd: Session = Depends(obtener_sesion),
) -> EntradaDetalleSalida:
    """Descarta un borrador sin tocar inventario ni costos (RF-34, CP-21).

    El documento se conserva y su número vuelve a quedar libre (RN-06). Una entrada ya
    confirmada no se cancela: habría que revertirla (RF-35)."""
    try:
        entrada = confirmacion.cancelar(
            bd, entrada_id, activa.cuenta_id, motivo=cuerpo.motivo if cuerpo else None
        )
    except entradas.NoEncontrada:
        raise HTTPException(status.HTTP_404_NOT_FOUND, MENSAJE_NO_EXISTE) from None
    except entradas.EstadoNoPermitido as error:
        raise HTTPException(status.HTTP_409_CONFLICT, error.mensaje) from None
    return _detalle(bd, entradas.revisar(bd, entrada))
