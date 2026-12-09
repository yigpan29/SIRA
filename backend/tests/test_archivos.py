"""Validación y custodia de los documentos originales (RF-19, RNF-04, RNF-11).

Pruebas unitarias sobre un directorio temporal: no hace falta base de datos."""

import io
from pathlib import Path

import pytest

from app.services import archivos
from app.services.archivos import ArchivoNoValido

FACTURAS = Path(__file__).resolve().parents[2] / "tests" / "facturas"
PDF = b"%PDF-1.4\n% documento de prueba\n"
PNG = b"\x89PNG\r\n\x1a\n" + b"\x00" * 64
JPEG = b"\xff\xd8\xff\xe0" + b"\x00" * 64
LIMITE = 1024 * 1024


def guardar(contenido: bytes, nombre: str, tipo: str | None, destino: Path, limite: int = LIMITE):
    return archivos.guardar(
        io.BytesIO(contenido), nombre, tipo, directorio=destino, maximo_bytes=limite
    )


# --- Formatos admitidos --------------------------------------------------------------


@pytest.mark.parametrize(
    ("contenido", "nombre", "tipo", "esperado"),
    [
        (PDF, "factura.pdf", "application/pdf", "application/pdf"),
        (PNG, "factura.png", "image/png", "image/png"),
        (JPEG, "factura.jpg", "image/jpeg", "image/jpeg"),
        (JPEG, "FACTURA.JPEG", "image/jpeg", "image/jpeg"),
    ],
)
def test_se_admiten_pdf_jpeg_y_png(
    contenido: bytes, nombre: str, tipo: str, esperado: str, tmp_path: Path
) -> None:
    guardado = guardar(contenido, nombre, tipo, tmp_path)

    assert guardado.tipo_mime == esperado
    assert (tmp_path / guardado.ruta_interna).is_file()
    assert guardado.tamano_bytes == len(contenido)


def test_las_facturas_ficticias_del_repositorio_se_admiten(tmp_path: Path) -> None:
    for nombre, tipo in (
        ("factura-ficticia.pdf", "application/pdf"),
        ("factura-ficticia.png", "image/png"),
        ("factura-ficticia.jpg", "image/jpeg"),
    ):
        guardado = guardar((FACTURAS / nombre).read_bytes(), nombre, tipo, tmp_path)
        assert guardado.tipo_mime == tipo


# --- Rechazos (RF-19: un archivo inválido no se procesa) -----------------------------


@pytest.mark.parametrize("nombre", ["factura.xlsx", "factura.docx", "factura", "factura.exe"])
def test_una_extension_no_admitida_se_rechaza_antes_de_leer(nombre: str, tmp_path: Path) -> None:
    with pytest.raises(ArchivoNoValido, match="formato admitido"):
        guardar(PDF, nombre, None, tmp_path)
    assert not list(tmp_path.rglob("*"))


def test_un_tipo_declarado_no_admitido_se_rechaza(tmp_path: Path) -> None:
    with pytest.raises(ArchivoNoValido, match="no es admitido"):
        guardar(PDF, "factura.pdf", "application/zip", tmp_path)


def test_el_contenido_manda_sobre_el_nombre(tmp_path: Path) -> None:
    """Un ejecutable renombrado a .pdf no entra, aunque el navegador declare PDF."""
    with pytest.raises(ArchivoNoValido, match="no es PDF, JPEG o PNG"):
        guardar(b"MZ\x90\x00 ejecutable", "factura.pdf", "application/pdf", tmp_path)
    assert not list(tmp_path.rglob("*.pdf"))


def test_un_png_con_extension_pdf_se_rechaza(tmp_path: Path) -> None:
    with pytest.raises(ArchivoNoValido, match="no coincide con su extensión"):
        guardar(PNG, "factura.pdf", "application/pdf", tmp_path)


def test_un_archivo_vacio_se_rechaza(tmp_path: Path) -> None:
    with pytest.raises(ArchivoNoValido, match="vacío"):
        guardar(b"", "factura.pdf", "application/pdf", tmp_path)


def test_un_archivo_que_supera_el_limite_se_corta(tmp_path: Path) -> None:
    with pytest.raises(ArchivoNoValido, match="límite de 1 MB"):
        guardar(PDF + b"x" * (2 * 1024 * 1024), "factura.pdf", "application/pdf", tmp_path, LIMITE)


def test_un_rechazo_no_deja_archivos_a_medias(tmp_path: Path) -> None:
    """RNF-11: ni documentos huérfanos ni restos de una carga fallida."""
    for contenido, nombre in ((b"MZ", "factura.pdf"), (b"", "factura.png")):
        with pytest.raises(ArchivoNoValido):
            guardar(contenido, nombre, None, tmp_path)

    assert [p for p in tmp_path.rglob("*") if p.is_file()] == []


# --- Nombre interno y nombre original ------------------------------------------------


def test_el_nombre_original_no_forma_parte_de_la_ruta(tmp_path: Path) -> None:
    guardado = guardar(PDF, "../../../etc/factura.pdf", "application/pdf", tmp_path)

    assert guardado.nombre_original == "factura.pdf"
    assert ".." not in guardado.ruta_interna
    assert (tmp_path / guardado.ruta_interna).resolve().is_relative_to(tmp_path.resolve())


def test_dos_archivos_con_el_mismo_nombre_no_se_pisan(tmp_path: Path) -> None:
    primero = guardar(PDF, "factura.pdf", "application/pdf", tmp_path)
    segundo = guardar(PDF + b"otro", "factura.pdf", "application/pdf", tmp_path)

    assert primero.ruta_interna != segundo.ruta_interna
    assert (tmp_path / primero.ruta_interna).read_bytes() == PDF


@pytest.mark.parametrize(
    ("entrada", "esperado"),
    [
        (None, "documento"),
        ("", "documento"),
        ("C:\\Users\\yo\\Factura 1.pdf", "Factura 1.pdf"),
        ("/home/yo/factura.pdf", "factura.pdf"),
        ("x" * 400 + ".pdf", "x" * 255),
    ],
)
def test_nombre_presentable(entrada: str | None, esperado: str) -> None:
    assert archivos.nombre_presentable(entrada) == esperado


# --- Hash (RF-25) --------------------------------------------------------------------


def test_el_mismo_contenido_produce_el_mismo_hash_aunque_cambie_el_nombre(
    tmp_path: Path,
) -> None:
    uno = guardar(PDF, "factura.pdf", "application/pdf", tmp_path)
    otro = guardar(PDF, "copia-de-la-factura.pdf", "application/pdf", tmp_path)

    assert uno.hash_sha256 == otro.hash_sha256
    assert len(uno.hash_sha256) == 64


def test_un_contenido_distinto_produce_otro_hash(tmp_path: Path) -> None:
    uno = guardar(PDF, "a.pdf", "application/pdf", tmp_path)
    otro = guardar(PDF + b"distinto", "b.pdf", "application/pdf", tmp_path)

    assert uno.hash_sha256 != otro.hash_sha256


# --- Acceso al contenido -------------------------------------------------------------


def test_una_ruta_manipulada_no_abre_otro_archivo(tmp_path: Path) -> None:
    (tmp_path.parent / "secreto.txt").write_text("x", encoding="utf-8")

    with pytest.raises(FileNotFoundError):
        archivos.ruta_absoluta("../secreto.txt", directorio=tmp_path)


def test_eliminar_borra_el_documento(tmp_path: Path) -> None:
    guardado = guardar(PDF, "factura.pdf", "application/pdf", tmp_path)

    archivos.eliminar(guardado.ruta_interna, directorio=tmp_path)

    assert not (tmp_path / guardado.ruta_interna).exists()
