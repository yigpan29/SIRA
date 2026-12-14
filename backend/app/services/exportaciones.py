"""Cómo se ve un reporte exportado, una sola vez para los tres (RF-48).

Recibe el título, las columnas con su tipo, las filas ya presentadas y los filtros, y
devuelve los bytes del PDF (`reportlab`) o del Excel (`openpyxl`). **No consulta la base de
datos** salvo para traducir un filtro a palabras —el nombre del proveedor detrás de un
`proveedor_id`—, y no decide qué filas entran: eso es del reporte.

Tres cosas no se negocian, por el mismo motivo que en el resto del sistema:

- un valor que el backend no pudo calcular se escribe `N/D`, nunca un cero (RN-13);
- los importes y las cantidades viajan como `Decimal` hasta la celda, y es el formato de la
  columna el que decide los decimales (RN-18);
- el texto que viene del catálogo o de un proveedor se escribe **como texto**, nunca como
  fórmula: un nombre de producto que empiece por `=` es un nombre, no un cálculo.

El documento dice siempre de qué foto salió: fecha y hora de generación con su zona, los
filtros aplicados y cuántos registros lleva. Un reporte sin filas se exporta igual, con sus
encabezados y una frase que lo explica: un archivo vacío no se distingue de uno que falló."""

from collections.abc import Mapping
from dataclasses import dataclass
from datetime import date, datetime, timezone
from decimal import Decimal
from io import BytesIO
from math import ceil
from typing import Literal
from xml.sax.saxutils import escape
from zoneinfo import ZoneInfo

from openpyxl import Workbook
from openpyxl.styles import Alignment, Font, PatternFill
from openpyxl.utils import get_column_letter
from reportlab.lib import colors
from reportlab.lib.enums import TA_LEFT, TA_RIGHT
from reportlab.lib.pagesizes import A3, A4, landscape
from reportlab.lib.styles import ParagraphStyle
from reportlab.lib.units import mm
from reportlab.platypus import LongTable, Paragraph, SimpleDocTemplate, Spacer, TableStyle
from sqlalchemy.orm import Session

from app.repositories import catalogos, productos, proveedores

ValorCelda = str | int | Decimal | date | datetime | None
TipoCelda = Literal["texto", "cantidad", "costo", "importe", "porcentaje", "fecha", "fecha_hora"]
AZUL = "14234A"
ACCION = "2952C4"
GRIS = "F3F5F8"


@dataclass(frozen=True)
class Columna:
    titulo: str
    ancho: int
    tipo: TipoCelda = "texto"


@dataclass(frozen=True)
class Reporte:
    titulo: str
    columnas: tuple[Columna, ...]
    filas: list[tuple[ValorCelda, ...]]
    filtros: str
    zona_horaria: str
    generado_en: datetime


ESTADOS = {"AGOTADO": "Agotado", "REABASTECER": "Por reabastecer", "DISPONIBLE": "Disponible", "INACTIVO": "Inactivo"}


def filtros_aplicados(bd: Session, tipo: str, parametros: Mapping[str, str], zona: str) -> str:
    permitidos = {
        "entradas": ("proveedor_id", "producto_id", "desde", "hasta", "estado", "origen", "orden"),
        "inventario": ("categoria_id", "proveedor_id", "estado_existencias", "activo", "busqueda", "orden"),
        "facturas": ("proveedor_id", "producto_id", "desde", "hasta", "estado", "busqueda", "orden"),
        "variaciones-costo": ("producto_id", "proveedor_id", "tipo", "desde", "hasta"),
    }
    etiquetas = {"origen": "Origen", "categoria_id": "Categoría", "proveedor_id": "Proveedor", "producto_id": "Producto", "estado_existencias": "Estado", "activo": "Activo", "busqueda": "Búsqueda", "orden": "Orden", "desde": "Desde", "hasta": "Hasta", "estado": "Estado", "tipo": "Tipo de costo"}
    partes: list[str] = []
    for clave in permitidos[tipo]:
        valor = parametros.get(clave)
        if not valor:
            continue
        if clave in ("categoria_id", "producto_id", "proveedor_id"):
            if clave == "categoria_id":
                entidad = catalogos.categoria_por_id(bd, int(valor))
                nombre = entidad.nombre if entidad else None
            elif clave == "producto_id":
                entidad = productos.por_id(bd, int(valor))
                nombre = entidad.nombre if entidad else None
            else:
                entidad = proveedores.por_id(bd, int(valor))
                nombre = entidad.nombre_comercial if entidad else None
            valor = f"{nombre or 'Sin coincidencia'} (n.º {valor})"
        elif clave == "estado_existencias":
            valor = ESTADOS.get(valor, valor)
        elif clave == "activo":
            valor = "Sí" if valor.lower() in ("true", "1", "yes", "on") else "No"
        elif clave in ("desde", "hasta"):
            if tipo in ("variaciones-costo", "entradas"):
                valor = datetime.fromisoformat(valor.replace("Z", "+00:00")).astimezone(ZoneInfo(zona)).strftime("%d/%m/%Y %H:%M") + (" (exclusivo)" if clave == "hasta" else " (incluido)")
            else:
                valor = date.fromisoformat(valor).strftime("%d/%m/%Y") + " (incluido)"
        elif clave == "tipo":
            valor = "Promocional" if valor == "PROMOCIONAL" else "Normal"
        elif clave == "orden":
            campos = {"codigo": "código", "nombre": "nombre", "estado": "estado", "existencias": "existencias", "punto_reorden": "punto de reorden", "fecha": "fecha", "numero": "número", "total": "total"}
            valor = campos.get(valor.lstrip("-"), valor) + (" descendente" if valor.startswith("-") else " ascendente")
        elif clave == "origen":
            valor = "Manual" if valor == "MANUAL" else "Por factura (IA)"
        elif clave == "estado":
            valor = valor.capitalize()
        partes.append(f"{etiquetas[clave]}: {valor}")
    if tipo == "facturas" and not parametros.get("estado"):
        partes.append("Estado: confirmadas y revertidas")
    return " | ".join(partes) if partes else "Sin filtros; todos los registros del reporte"


def crear_reporte(titulo: str, columnas: tuple[Columna, ...], filas: list[tuple[ValorCelda, ...]], filtros: str, zona: str) -> Reporte:
    return Reporte(titulo, columnas, filas, filtros, zona, datetime.now(timezone.utc).astimezone(ZoneInfo(zona)))


def _texto(valor: ValorCelda, tipo: TipoCelda, zona: str) -> str:
    if valor is None:
        return "N/D"
    if isinstance(valor, datetime):
        return valor.astimezone(ZoneInfo(zona)).strftime("%d/%m/%Y %H:%M")
    if isinstance(valor, date):
        return valor.strftime("%d/%m/%Y")
    if isinstance(valor, Decimal):
        if tipo == "porcentaje":
            return f"{valor * Decimal(100):+,.2f} %"
        if tipo in ("costo", "importe"):
            return f"{valor:,.{4 if tipo == 'costo' else 2}f}"
        return f"{valor:,.4f}".rstrip("0").rstrip(".")
    return str(valor)


def generar_excel(reporte: Reporte) -> bytes:
    libro = Workbook()
    libro.properties.creator = "SIRA"
    libro.properties.title = reporte.titulo
    hoja = libro.active
    hoja.title = "Reporte"
    cantidad = len(reporte.columnas)
    metadatos = ["SIRA · Sistema de Inventario y Registro Automatizado", reporte.titulo,
                 f"Generado: {reporte.generado_en:%d/%m/%Y %H:%M:%S} ({reporte.zona_horaria})",
                 f"Filtros aplicados: {reporte.filtros}", f"Registros exportados: {len(reporte.filas)}"]
    for numero, texto in enumerate(metadatos, 1):
        hoja.merge_cells(start_row=numero, start_column=1, end_row=numero, end_column=cantidad)
        celda = hoja.cell(numero, 1, texto)
        celda.data_type = "s"
        celda.font = Font(name="Calibri", size=18 if numero == 1 else 12 if numero == 2 else 10, bold=numero <= 2, color=AZUL)
        celda.alignment = Alignment(vertical="center", wrap_text=True)
        hoja.row_dimensions[numero].height = 30 if numero == 1 else max(22, 15 * ceil(len(texto) / 130))
    formatos = {"cantidad": '#,##0.0000', "costo": '#,##0.0000', "importe": '#,##0.00',
                "porcentaje": '+0.00%;-0.00%;0.00%', "fecha": 'dd/mm/yyyy', "fecha_hora": 'dd/mm/yyyy hh:mm'}
    for indice, columna in enumerate(reporte.columnas, 1):
        celda = hoja.cell(7, indice, columna.titulo)
        celda.font = Font(name="Calibri", bold=True, color="FFFFFF", size=10)
        celda.fill = PatternFill("solid", fgColor=AZUL)
        celda.alignment = Alignment(wrap_text=True, vertical="center")
        hoja.column_dimensions[get_column_letter(indice)].width = columna.ancho
    hoja.row_dimensions[7].height = 32
    for numero, fila in enumerate(reporte.filas, 8):
        altura = 1
        for indice, (valor, columna) in enumerate(zip(fila, reporte.columnas, strict=True), 1):
            if isinstance(valor, datetime):
                valor = valor.astimezone(ZoneInfo(reporte.zona_horaria)).replace(tzinfo=None)
            celda = hoja.cell(numero, indice, "N/D" if valor is None else valor)
            if isinstance(valor, str) or valor is None:
                # Datos de proveedores/productos nunca se convierten en fórmulas.
                celda.data_type = "s"
            celda.font = Font(name="Calibri", size=10, color=AZUL)
            celda.fill = PatternFill("solid", fgColor=GRIS if numero % 2 == 0 else "FFFFFF")
            celda.alignment = Alignment(vertical="top", wrap_text=True, horizontal="right" if columna.tipo in ("cantidad", "costo", "importe", "porcentaje") else "left")
            celda.number_format = formatos.get(columna.tipo, "General")
            altura = max(altura, ceil(len(str(valor or "")) / max(columna.ancho - 2, 1)))
        hoja.row_dimensions[numero].height = max(23, 15 * altura)
    if not reporte.filas:
        hoja.cell(8, 1, "No se encontraron registros con los filtros aplicados.")
    hoja.freeze_panes = "A8"
    hoja.auto_filter.ref = f"A7:{get_column_letter(cantidad)}{max(7, 7 + len(reporte.filas))}"
    hoja.print_title_rows = "1:7"
    hoja.sheet_view.showGridLines = False
    hoja.sheet_properties.pageSetUpPr.fitToPage = True
    hoja.page_setup.orientation = "landscape"
    hoja.page_setup.paperSize = hoja.PAPERSIZE_A3 if cantidad > 10 else hoja.PAPERSIZE_A4
    hoja.page_setup.fitToWidth = 1
    hoja.page_setup.fitToHeight = 0
    hoja.oddFooter.center.text = "SIRA | Página &P de &N"
    hoja.print_options.horizontalCentered = True
    memoria = BytesIO()
    libro.save(memoria)
    return memoria.getvalue()


def generar_pdf(reporte: Reporte) -> bytes:
    memoria = BytesIO()
    ancho, alto = landscape(A3 if len(reporte.columnas) > 10 else A4)
    margen = 16 * mm
    documento = SimpleDocTemplate(memoria, pagesize=(ancho, alto), leftMargin=margen,
        rightMargin=margen, topMargin=38 * mm, bottomMargin=19 * mm,
        title=f"SIRA - {reporte.titulo}", author="SIRA")
    texto = ParagraphStyle("SiraTexto", fontName="Helvetica", fontSize=8.5, leading=11, textColor=colors.HexColor("#" + AZUL), splitLongWords=True)
    encabezado = ParagraphStyle("SiraCabecera", parent=texto, fontName="Helvetica-Bold", textColor=colors.white)
    titulo = ParagraphStyle("SiraTitulo", parent=texto, fontSize=19, leading=24, fontName="Helvetica-Bold", spaceAfter=10)
    contenido = [Paragraph(escape(reporte.titulo), titulo),
        Paragraph(f"<b>Filtros aplicados:</b> {escape(reporte.filtros)}", texto),
        Spacer(1, 5 * mm), Paragraph(f"<b>{len(reporte.filas)}</b> registros exportados", texto), Spacer(1, 4 * mm)]
    filas = [[Paragraph(escape(c.titulo), encabezado) for c in reporte.columnas]]
    for fila in reporte.filas:
        celdas = []
        for valor, columna in zip(fila, reporte.columnas, strict=True):
            estilo = ParagraphStyle("Celda", parent=texto, alignment=TA_RIGHT if columna.tipo in ("cantidad", "costo", "importe", "porcentaje") else TA_LEFT)
            celdas.append(Paragraph(escape(_texto(valor, columna.tipo, reporte.zona_horaria)), estilo))
        filas.append(celdas)
    suma = sum(c.ancho for c in reporte.columnas)
    tabla = LongTable(filas, colWidths=[(ancho - 2 * margen) * c.ancho / suma for c in reporte.columnas], repeatRows=1, hAlign="LEFT")
    tabla.setStyle(TableStyle([
        ("BACKGROUND", (0, 0), (-1, 0), colors.HexColor("#" + AZUL)),
        ("ROWBACKGROUNDS", (0, 1), (-1, -1), [colors.HexColor("#" + GRIS), colors.white]),
        ("VALIGN", (0, 0), (-1, -1), "TOP"), ("LEFTPADDING", (0, 0), (-1, -1), 7),
        ("RIGHTPADDING", (0, 0), (-1, -1), 7), ("TOPPADDING", (0, 0), (-1, -1), 7),
        ("BOTTOMPADDING", (0, 0), (-1, -1), 7),
        ("LINEBELOW", (0, 0), (-1, 0), 1.5, colors.HexColor("#" + ACCION)),
        ("LINEBELOW", (0, -1), (-1, -1), .5, colors.HexColor("#D5DAE3")),
    ]))
    contenido.append(tabla)
    if not reporte.filas:
        contenido.extend([Spacer(1, 6 * mm), Paragraph("No se encontraron registros con los filtros aplicados.", texto)])

    def marco(lienzo, doc):
        lienzo.saveState()
        lienzo.setFillColor(colors.HexColor("#" + AZUL))
        lienzo.roundRect(margen, alto - 27 * mm, 27 * mm, 13 * mm, 3, fill=1, stroke=0)
        lienzo.setFillColor(colors.white)
        lienzo.setFont("Helvetica-Bold", 20)
        lienzo.drawString(margen + 4 * mm, alto - 23 * mm, "SIRA")
        lienzo.setFillColor(colors.HexColor("#" + AZUL))
        lienzo.setFont("Helvetica", 9)
        lienzo.drawString(margen + 32 * mm, alto - 19 * mm, "Sistema de Inventario y Registro Automatizado")
        lienzo.setFont("Helvetica", 8)
        lienzo.drawRightString(ancho - margen, alto - 24 * mm,
            f"Generado: {reporte.generado_en:%d/%m/%Y %H:%M:%S} ({reporte.zona_horaria})")
        lienzo.setStrokeColor(colors.HexColor("#" + ACCION))
        lienzo.line(margen, alto - 31 * mm, ancho - margen, alto - 31 * mm)
        lienzo.setFillColor(colors.HexColor("#525C6F"))
        lienzo.setFont("Helvetica", 8)
        lienzo.drawString(margen, 10 * mm, f"SIRA | {reporte.titulo} | {len(reporte.filas)} registros")
        lienzo.drawRightString(ancho - margen, 10 * mm, f"Página {doc.page}")
        lienzo.restoreState()

    documento.build(contenido, onFirstPage=marco, onLaterPages=marco)
    return memoria.getvalue()
