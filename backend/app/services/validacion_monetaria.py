"""Validación decimal de datos transcritos, sin consultar costos del inventario."""
from dataclasses import dataclass
from decimal import Decimal, InvalidOperation, ROUND_HALF_UP

from app.schemas.extraccion import LineaExtraida

CENTAVO = Decimal("0.01")
TOLERANCIA = Decimal("0.02")


def moneda(valor: Decimal) -> Decimal:
    return valor.quantize(CENTAVO, rounding=ROUND_HALF_UP)


@dataclass(frozen=True)
class Evaluacion:
    costo: Decimal | None
    descuento: Decimal | None
    importe: Decimal | None
    referencia: Decimal | None
    problemas: tuple[str, ...]
    descuento_detectado: bool


def evaluar(linea: LineaExtraida) -> Evaluacion:
    problemas: list[str] = []
    m = linea.monetario
    def numero(nombre: str) -> Decimal | None:
        bruto = getattr(m, nombre, None)
        if bruto is None:
            return None
        try:
            if isinstance(bruto, (float, bool)):
                raise ValueError()
            valor = Decimal(bruto)
            if not valor.is_finite() or valor < 0 or valor > Decimal("999999999999"):
                raise ValueError()
            if nombre in {"precio_bruto_unitario", "precio_neto_unitario"}:
                if valor > Decimal("9999999999.9999") or valor != valor.quantize(Decimal("0.0001")):
                    raise ValueError()
            return valor
        except (InvalidOperation, ValueError, TypeError):
            problemas.append(f"Valor monetario inválido: {nombre}.")
            return None
    bruto, neto = numero("precio_bruto_unitario"), numero("precio_neto_unitario")
    porcentaje, unitario = numero("descuento_porcentaje"), numero("descuento_unitario")
    impuesto = numero("impuesto_linea")
    importe_neto, total = numero("importe_neto"), numero("importe_con_impuesto")
    importe_bruto = numero("importe_bruto")
    evidencia = m.evidencia_descuento if m else None
    candidatos: list[Decimal] = []
    q = linea.cantidad
    if bruto is None and m and m.descuento_incluido is False:
        bruto = linea.costo_unitario
    if bruto is None and neto is not None and linea.costo_unitario is not None and evidencia and porcentaje is not None and 0 <= porcentaje <= 100:
        # Resolver la interpretación del precio con las cifras explícitas: el modelo
        # puede marcar "incluido" por ver Pr c/Desc aunque Precio sea todavía bruto.
        neto_esperado = linea.costo_unitario * (1 - porcentaje / 100)
        if abs(neto_esperado - neto) <= Decimal("0.005") + Decimal("0.000001"):
            bruto = linea.costo_unitario
    costo = bruto if bruto is not None else linea.costo_unitario
    descuento = linea.descuento
    tiene_descuento = any(v is not None and v > 0 for v in (descuento, porcentaje, unitario)) or (bruto is not None and neto is not None and bruto > neto)
    if linea.promocion_sugerida is True and not (m and m.texto_original and any(palabra in m.texto_original.lower() for palabra in ("oferta", "promoci", "bonific", "cortesía"))):
        problemas.append("La promoción sugerida no tiene texto explícito de respaldo.")
    if tiene_descuento and not evidencia:
        problemas.append("El descuento no tiene evidencia explícita en la factura; revisa el documento.")
    if porcentaje is not None and porcentaje > 100:
        problemas.append("El porcentaje de descuento supera el 100 %.")
    if descuento is not None:
        candidatos.append(moneda(descuento))
    if q is not None and unitario is not None:
        candidatos.append(moneda(q * unitario))
    if q is not None and bruto is not None and porcentaje is not None and porcentaje <= 100:
        candidatos.append(moneda(q * bruto * porcentaje / 100))
    if q is not None and bruto is not None and neto is not None:
        if neto > bruto:
            problemas.append("El precio neto supera el precio bruto.")
        else:
            por_precios = moneda(q * (bruto - neto))
            # Pr c/Desc está redondeado a centavos por unidad. No se trata su
            # multiplicación como un segundo descuento exacto de toda la línea.
            margen_unitario = q * Decimal("0.005") + CENTAVO
            if candidatos:
                if any(abs(valor - por_precios) > max(TOLERANCIA, margen_unitario) for valor in candidatos):
                    problemas.append("El precio neto no corresponde al descuento indicado.")
            else:
                candidatos.append(por_precios)
    if candidatos and max(candidatos) - min(candidatos) > TOLERANCIA:
        problemas.append("El porcentaje, los precios y el descuento monetario no coinciden entre sí.")
    if bruto is not None:
        descuento = candidatos[0] if candidatos else None
    elif neto is not None or (m and m.descuento_incluido is True):
        costo = neto if neto is not None else costo
        # El descuento ya está en el precio: no se resta otra vez. El dato original sigue intacto.
        descuento = None
    elif tiene_descuento and m and m.descuento_incluido is None:
        problemas.append("No se identifica si el precio es bruto o ya incluye el descuento.")
    if porcentaje is not None and porcentaje > 0 and bruto is None and neto is None and not (m and m.descuento_incluido is True):
        problemas.append("Falta identificar el precio bruto para aplicar el porcentaje.")
    referencia = importe_neto if importe_neto is not None else linea.importe
    if total is not None and impuesto is None and referencia is None:
        problemas.append("No se pudo separar el impuesto del total de la línea.")
    if total is not None and impuesto is not None:
        sin_impuesto = moneda(total - impuesto)
        if sin_impuesto < 0:
            problemas.append("El impuesto supera el total de la línea.")
        elif referencia is None:
            referencia = sin_impuesto
        elif abs(referencia - sin_impuesto) > TOLERANCIA:
            problemas.append("El importe neto más el impuesto no coincide con el total de la línea.")
    importe = None
    if q is not None and costo is not None:
        importe = moneda(q * costo - (descuento or Decimal(0)))
        if importe < 0:
            problemas.append("El descuento supera el importe bruto de la línea.")
            importe = None
        if referencia is not None and importe is not None and abs(importe - referencia) > TOLERANCIA:
            problemas.append(f"El importe calculado ({importe}) no coincide con el impreso ({referencia}).")
        if importe_bruto is not None and bruto is not None and abs(moneda(q * bruto) - importe_bruto) > TOLERANCIA:
            problemas.append("Cantidad por precio bruto no coincide con el importe bruto impreso.")
    if costo is not None and costo > Decimal("9999999999.9999"):
        problemas.append("El precio supera la precisión admitida; requiere corrección manual.")
        costo = None
    if descuento is not None and descuento > Decimal("999999999999.99"):
        problemas.append("El descuento calculado supera el límite admitido.")
        descuento = None
    if importe is not None and importe > Decimal("999999999999.99"):
        problemas.append("El importe calculado supera el límite admitido.")
        importe = None
    return Evaluacion(costo, descuento, importe, referencia, tuple(dict.fromkeys(problemas)), bool(tiene_descuento and evidencia))


def huella(detalle) -> list[str | None]:
    return [format(getattr(detalle, campo).normalize(), "f") if getattr(detalle, campo) is not None else None
            for campo in ("cantidad", "costo_unitario", "descuento", "importe")]


def problemas_linea(detalle) -> list[str]:
    if not detalle.datos_originales:
        return []
    leida = LineaExtraida.model_validate(detalle.datos_originales)
    evaluada = evaluar(leida)
    problemas = list(evaluada.problemas)
    if detalle.cantidad is not None and detalle.costo_unitario is not None:
        calculado = moneda(detalle.cantidad * detalle.costo_unitario - (detalle.descuento or Decimal(0)))
        referencia = evaluada.referencia
        if referencia is not None and abs(calculado - referencia) > TOLERANCIA:
            problemas.append(f"Las cifras actuales dan {calculado}; el documento indica {referencia}.")
    if detalle.importe is not None and detalle.cantidad is not None and detalle.costo_unitario is not None:
        calculado = moneda(detalle.cantidad * detalle.costo_unitario - (detalle.descuento or Decimal(0)))
        if calculado < 0 or abs(calculado - detalle.importe) > TOLERANCIA:
            return list(dict.fromkeys([*problemas, "El importe actual no coincide con cantidad por costo menos descuento; corrige las cifras."]))
    revision = (detalle.entrada.extraccion or {}).get("revisiones_monetarias", {}).get(str(detalle.id))
    if revision and revision.get("huella") == huella(detalle):
        return []
    return list(dict.fromkeys(problemas))


def huella_factura(entrada) -> list:
    factura = entrada.factura
    return [[detalle.id, *huella(detalle), detalle.incluido] for detalle in entrada.detalles] + [
        [format(getattr(factura, campo).normalize(), "f") if factura and getattr(factura, campo) is not None else None
         for campo in ("subtotal", "descuento", "impuesto", "total")]]


def problemas_factura(entrada) -> list[str]:
    rastro = entrada.extraccion or {}
    datos = rastro.get("datos") or {}
    if not datos or not entrada.detalles:
        return []
    from app.schemas.extraccion import ExtraccionFactura
    factura = ExtraccionFactura.model_validate(datos).factura
    problemas = []
    if factura.impuesto is None or factura.total is None:
        problemas.append("No se identificaron todos los impuestos o el total; revisa manualmente los importes desconocidos.")
    if factura.descuento_porcentaje is not None and factura.descuento_porcentaje > 100:
        problemas.append("El porcentaje de descuento general supera el 100 %.")
    if (factura.descuento or factura.descuento_porcentaje) and (not factura.naturaleza_descuento or not factura.evidencia_descuento):
        problemas.append("El descuento de cabecera no tiene evidencia o no distingue descuento general de resumen de líneas.")
    importes = [detalle.importe for detalle in entrada.detalles]
    if all(importe is not None for importe in importes):
        suma = sum(importes, Decimal(0))
        general = entrada.factura.descuento if entrada.factura and factura.naturaleza_descuento == "GENERAL_ADICIONAL" else Decimal(0)
        neto = suma - (general or Decimal(0))
        if factura.subtotal is not None:
            referencias = [factura.subtotal]
            if factura.naturaleza_descuento == "RESUMEN_LINEAS" and factura.descuento is not None:
                referencias.append(factura.subtotal - factura.descuento)
            if all(abs(suma - valor) > TOLERANCIA for valor in referencias):
                problemas.append(f"La suma de líneas ({suma}) no concilia con el subtotal impreso ({factura.subtotal}).")
        if factura.total is not None and factura.impuesto is not None:
            total = moneda(neto + factura.impuesto)
            if abs(total - factura.total) > TOLERANCIA:
                problemas.append(f"Líneas, descuento general e impuesto suman {total}; el total impreso es {factura.total}.")
        if general:
            problemas.append("El descuento general requiere revisar los costos netos por producto; no se distribuye automáticamente.")
    if entrada.factura and all(d.incluido for d in entrada.detalles) and factura.impuesto is not None and entrada.factura.impuesto is not None:
        if abs(entrada.factura.impuesto - factura.impuesto) > TOLERANCIA:
            problemas.append("El impuesto calculado no coincide con el impuesto impreso.")
    revision = rastro.get("revision_monetaria_factura")
    if revision and revision.get("huella") == huella_factura(entrada):
        return []
    return problemas
