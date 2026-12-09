"""Genera las facturas ficticias que usan las pruebas (AGENTS §10).

Los archivos resultantes están versionados en este directorio; este script solo hace
falta para regenerarlos. **No es una dependencia del proyecto**: se ejecuta a mano con
un Python que tenga Pillow instalado, fuera de los entornos de `backend/` y `mcp-server/`.

    python tests/facturas/generar.py

Los documentos son inventados: ni el proveedor, ni el RUC, ni los importes corresponden
a ninguna empresa real, y los PDF llevan escrito que no tienen valor fiscal.
"""

import struct
import zlib
from pathlib import Path

DESTINO = Path(__file__).parent

# --------------------------------------------------------------------------------- PDF
# Se construye a mano (PDF 1.4, fuentes estándar) para no necesitar ninguna biblioteca.

FACTURA_LEGIBLE = [
    (18, "MATERIALES DEL ISTMO, S.A."),
    (10, "RUC 8-NT-2-2024    Via Transistmica, Panama    Tel. 300-1122"),
    (14, ""),
    (14, "FACTURA  No. A-00123"),
    (10, "Fecha: 28/11/2026          Moneda: USD"),
    (10, "Cliente: Ferreteria La Cuesta"),
    (14, ""),
    (11, "CODIGO     DESCRIPCION                     CANT UNIDAD  C.UNIT     TOTAL"),
    (11, "------------------------------------------------------------------------"),
    (11, "CEM-42     Cemento gris 42.5 kg              40 saco      9.00    360.00"),
    (11, "ARE-M3     Arena de rio                       4 m3       30.00    120.00"),
    (11, "BLQ-15     Bloque de concreto 15 cm         200 unidad    0.85    170.00"),
    (11, "VAR-38     Varilla 3/8 x 30 ft               25 unidad    7.40    185.00"),
    (11, "ALA-20     Alambre de amarre (PROMOCION)      2 rollo     0.00      0.00"),
    (11, "------------------------------------------------------------------------"),
    (11, "                                            Subtotal           835.00"),
    (11, "                                            ITBMS 7%            58.45"),
    (11, "                                            TOTAL              893.45"),
    (14, ""),
    (10, "Documento ficticio para pruebas de SIRA. No tiene valor fiscal."),
]

FACTURA_ILEGIBLE = [
    (18, "FACTURA"),
    (14, ""),
    (11, "Documento ficticio, deliberadamente incompleto, para probar la"),
    (11, "deteccion de datos ilegibles o faltantes (RF-24, CP-03)."),
    (14, ""),
    (11, "Proveedor: ..........   No.: ..........   Fecha: .........."),
    (11, "Lineas: no se distinguen."),
    (14, ""),
    (10, "Documento ficticio para pruebas de SIRA. No tiene valor fiscal."),
]


def _flujo_texto(renglones: list[tuple[int, str]], y_inicial: int = 750) -> bytes:
    partes = ["BT"]
    y = y_inicial
    for alto, texto in renglones:
        tamano = 15 if alto >= 18 else (11 if alto >= 14 else 9)
        fuente = "/F2" if alto >= 14 else "/F1"
        escapado = texto.replace("\\", r"\\").replace("(", r"\(").replace(")", r"\)")
        partes.append(f"{fuente} {tamano} Tf 1 0 0 1 48 {y} Tm ({escapado}) Tj")
        y -= alto + 4
    partes.append("ET")
    return "\n".join(partes).encode("latin-1")


def _pdf(contenido: bytes) -> bytes:
    objetos = [
        b"<< /Type /Catalog /Pages 2 0 R >>",
        b"<< /Type /Pages /Kids [3 0 R] /Count 1 >>",
        b"<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] "
        b"/Resources << /Font << /F1 5 0 R /F2 6 0 R >> >> /Contents 4 0 R >>",
        b"<< /Length "
        + str(len(contenido)).encode()
        + b" >>\nstream\n"
        + contenido
        + b"\nendstream",
        b"<< /Type /Font /Subtype /Type1 /BaseFont /Courier >>",
        b"<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold >>",
    ]
    salida = bytearray(b"%PDF-1.4\n%\xe2\xe3\xcf\xd3\n")
    posiciones: list[int] = []
    for numero, cuerpo in enumerate(objetos, start=1):
        posiciones.append(len(salida))
        salida += f"{numero} 0 obj\n".encode() + cuerpo + b"\nendobj\n"
    inicio_xref = len(salida)
    salida += f"xref\n0 {len(objetos) + 1}\n".encode() + b"0000000000 65535 f \n"
    for posicion in posiciones:
        salida += f"{posicion:010d} 00000 n \n".encode()
    salida += (
        f"trailer\n<< /Size {len(objetos) + 1} /Root 1 0 R >>\n"
        f"startxref\n{inicio_xref}\n%%EOF\n"
    ).encode()
    return bytes(salida)


def _png_plano(ancho: int, alto: int, color: tuple[int, int, int]) -> bytes:
    """PNG válido de un solo color, sin dependencias: para las pruebas de formato."""

    def trozo(tipo: bytes, datos: bytes) -> bytes:
        return (
            struct.pack(">I", len(datos))
            + tipo
            + datos
            + struct.pack(">I", zlib.crc32(tipo + datos) & 0xFFFFFFFF)
        )

    filas = b"".join(b"\x00" + bytes(color) * ancho for _ in range(alto))
    return (
        b"\x89PNG\r\n\x1a\n"
        + trozo(b"IHDR", struct.pack(">IIBBBBB", ancho, alto, 8, 2, 0, 0, 0))
        + trozo(b"IDAT", zlib.compress(filas, 9))
        + trozo(b"IEND", b"")
    )


def _imagenes_con_pillow() -> None:
    """Factura en imagen (PNG y JPEG) con el texto dibujado, para la revisión manual en
    el navegador. Requiere Pillow; sin él solo se generan los PDF y un PNG plano."""
    from PIL import Image, ImageDraw, ImageFont

    ancho, alto = 900, 760
    lienzo = Image.new("RGB", (ancho, alto), (252, 252, 251))
    dibujo = ImageDraw.Draw(lienzo)
    try:
        titulo = ImageFont.truetype("arialbd.ttf", 26)
        normal = ImageFont.truetype("cour.ttf", 16)
        pequeno = ImageFont.truetype("arial.ttf", 14)
    except OSError:  # pragma: no cover - depende de las fuentes del sistema
        titulo = normal = pequeno = ImageFont.load_default()

    dibujo.rectangle([0, 0, ancho, 6], fill=(20, 35, 74))
    y = 40
    for alto_renglon, texto in FACTURA_LEGIBLE:
        fuente = titulo if alto_renglon >= 18 else (pequeno if alto_renglon == 10 else normal)
        dibujo.text((48, y), texto, fill=(27, 34, 48), font=fuente)
        y += alto_renglon * 2 + 6
    lienzo.save(DESTINO / "factura-ficticia.png", "PNG")
    lienzo.save(DESTINO / "factura-ficticia.jpg", "JPEG", quality=85)


if __name__ == "__main__":
    (DESTINO / "factura-ficticia.pdf").write_bytes(_pdf(_flujo_texto(FACTURA_LEGIBLE)))
    (DESTINO / "factura-ilegible.pdf").write_bytes(_pdf(_flujo_texto(FACTURA_ILEGIBLE)))
    (DESTINO / "imagen-minima.png").write_bytes(_png_plano(64, 48, (236, 238, 242)))
    try:
        _imagenes_con_pillow()
    except ImportError:
        print("Pillow no está instalado: se generaron los PDF y imagen-minima.png.")
    print(f"Facturas de prueba en {DESTINO}")
