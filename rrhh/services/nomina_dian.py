"""Nómina electrónica: emisión real en Factus o simulación local (cuentas sandbox sin acceso a la API de nómina)."""
import base64
import calendar
import hashlib
import logging
import re
import urllib.parse
from datetime import datetime
from typing import Optional, Tuple
from xml.sax.saxutils import escape as _xml_escape

import httpx

from core.config import settings
from models.empleado import PagoNomina, PerfilEmpleado

logger = logging.getLogger("rrhh.nomina")

PREFIJO_SIMULADO = "SIM-"
TIPOS_DOCUMENTO_DIAN = {"CC": "13", "CE": "22", "PASAPORTE": "41", "TI": "12"}
PERIODO_VALIDO = re.compile(r"\d{4}-(0[1-9]|1[0-2])")

def validar_nomina(pago: PagoNomina, empleado: PerfilEmpleado) -> list:
    """Reglas básicas que Factus/DIAN también exigirían. Devuelve la lista de errores."""
    errores = []
    if not PERIODO_VALIDO.fullmatch(pago.periodo or ""):
        errores.append("El periodo debe tener formato AAAA-MM (ej: 2026-10)")
    if not (empleado.nombres or "").strip():
        errores.append("El empleado no tiene nombres")
    if not (empleado.apellidos or "").strip():
        errores.append("El empleado no tiene apellidos")
    if not (empleado.numero_documento or "").strip():
        errores.append("El empleado no tiene número de documento (obligatorio para la DIAN)")
    if pago.salario_base <= 0:
        errores.append("El salario base debe ser mayor a 0")
    if pago.monto_neto <= 0:
        errores.append("El neto a pagar debe ser mayor a 0")
    return errores

# ----------------------------------------------------------------- simulación
def _simular(pago: PagoNomina, empleado: PerfilEmpleado) -> Tuple[Optional[str], Optional[str], Optional[str]]:
    errores = validar_nomina(pago, empleado)
    if errores:
        return None, None, "; ".join(errores)
    # El CUNE real es un SHA-384 (96 caracteres hex) de los datos del documento
    base = f"{pago.id}|{empleado.numero_documento}|{pago.periodo}|{pago.salario_base:.2f}|{pago.monto_neto:.2f}|{datetime.utcnow().isoformat()}"
    cune = hashlib.sha384(base.encode()).hexdigest()
    numero = f"{PREFIJO_SIMULADO}NOM{pago.id:06d}"
    logger.info("[NÓMINA SIMULADA] Comprobante %s generado localmente (no se envió a la DIAN)", numero)
    return cune, numero, None

def _lineas_comprobante(pago: PagoNomina, empleado: PerfilEmpleado) -> list:
    return [
        "COMPROBANTE DE NOMINA - SIMULADO (SIN VALIDEZ ANTE LA DIAN)",
        f"Numero: {pago.numero_comprobante_dian}",
        f"CUNE: {pago.cune}",
        f"Periodo: {pago.periodo}",
        f"Empleado: {empleado.nombres} {empleado.apellidos}",
        f"Documento: {empleado.tipo_documento} {empleado.numero_documento}",
        f"Cargo: {empleado.cargo}",
        "",
        f"Salario base:        {pago.salario_base:,.2f}",
        f"Auxilio transporte:  {pago.auxilio_transporte:,.2f}",
        f"Aporte salud:       -{pago.aporte_salud:,.2f}",
        f"Aporte pension:     -{pago.aporte_pension:,.2f}",
        f"NETO A PAGAR:        {pago.monto_neto:,.2f}",
    ]

def _pdf_minimo(lineas: list) -> bytes:
    """PDF de una página con texto plano, sin dependencias externas."""
    def esc(s: str) -> str:
        return s.replace("\\", "\\\\").replace("(", "\\(").replace(")", "\\)")
    contenido = "BT /F1 11 Tf 50 790 Td 16 TL\n" + "\n".join(f"({esc(l)}) Tj T*" for l in lineas) + "\nET"
    cuerpo = contenido.encode("latin-1", errors="replace")
    objetos = [
        b"<< /Type /Catalog /Pages 2 0 R >>",
        b"<< /Type /Pages /Kids [3 0 R] /Count 1 >>",
        b"<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Contents 4 0 R /Resources << /Font << /F1 5 0 R >> >> >>",
        b"<< /Length " + str(len(cuerpo)).encode() + b" >>\nstream\n" + cuerpo + b"\nendstream",
        b"<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>",
    ]
    salida = b"%PDF-1.4\n"
    posiciones = []
    for i, obj in enumerate(objetos, 1):
        posiciones.append(len(salida))
        salida += f"{i} 0 obj\n".encode() + obj + b"\nendobj\n"
    xref = len(salida)
    salida += f"xref\n0 {len(objetos) + 1}\n0000000000 65535 f \n".encode()
    for pos in posiciones:
        salida += f"{pos:010d} 00000 n \n".encode()
    salida += f"trailer\n<< /Size {len(objetos) + 1} /Root 1 0 R >>\nstartxref\n{xref}\n%%EOF".encode()
    return salida

def _xml_comprobante(pago: PagoNomina, empleado: PerfilEmpleado) -> bytes:
    e = _xml_escape
    xml = (
        '<?xml version="1.0" encoding="UTF-8"?>\n'
        "<!-- DOCUMENTO SIMULADO: no fue enviado ni validado por la DIAN -->\n"
        f'<NominaIndividual numero="{e(str(pago.numero_comprobante_dian))}" cune="{e(str(pago.cune))}">\n'
        f"  <Periodo>{e(pago.periodo)}</Periodo>\n"
        f"  <Trabajador documento=\"{e(str(empleado.numero_documento))}\">{e(empleado.nombres)} {e(empleado.apellidos)}</Trabajador>\n"
        f"  <Cargo>{e(empleado.cargo)}</Cargo>\n"
        f"  <SalarioBase>{pago.salario_base:.2f}</SalarioBase>\n"
        f"  <AuxilioTransporte>{pago.auxilio_transporte:.2f}</AuxilioTransporte>\n"
        f"  <DeduccionSalud>{pago.aporte_salud:.2f}</DeduccionSalud>\n"
        f"  <DeduccionPension>{pago.aporte_pension:.2f}</DeduccionPension>\n"
        f"  <NetoPagar>{pago.monto_neto:.2f}</NetoPagar>\n"
        "</NominaIndividual>\n"
    )
    return xml.encode("utf-8")

def comprobante_simulado(pago: PagoNomina, formato: str) -> dict:
    empleado = pago.empleado
    if formato == "pdf":
        contenido, extension = _pdf_minimo(_lineas_comprobante(pago, empleado)), "pdf"
    else:
        contenido, extension = _xml_comprobante(pago, empleado), "xml"
    return {
        "status": "success", "simulado": True, "formato": formato,
        "archivo_base64": base64.b64encode(contenido).decode(),
        "file_name": f"nomina_{pago.numero_comprobante_dian}.{extension}",
    }

# --------------------------------------------------------------------- Factus
def obtener_token_factus() -> Optional[str]:
    payload = {
        "grant_type": "password",
        "client_id": settings.FACTUS_CLIENT_ID,
        "client_secret": settings.FACTUS_CLIENT_SECRET,
        "username": settings.FACTUS_EMAIL,
        "password": settings.FACTUS_PASSWORD,
    }
    headers = {"Accept": "application/json", "Content-Type": "application/x-www-form-urlencoded"}
    try:
        with httpx.Client() as client:
            res = client.post(f"{settings.FACTUS_API_URL}/oauth/token",
                              content=urllib.parse.urlencode(payload), headers=headers, timeout=10.0)
            res.raise_for_status()
            return res.json().get("access_token")
    except Exception as e:
        logger.error("Error obteniendo token de Factus: %s", e)
        return None

def _emitir_real(pago: PagoNomina, empleado: PerfilEmpleado) -> Tuple[Optional[str], Optional[str], Optional[str]]:
    errores = validar_nomina(pago, empleado)
    if errores:
        return None, None, "; ".join(errores)
    token = obtener_token_factus()
    if not token:
        return None, None, "No se pudo autenticar con Factus (revisa credenciales/URL)"

    anio, mes = int(pago.periodo[:4]), int(pago.periodo[5:7])
    payload = {
        "reference_code": f"NOM-PASTELERIA-{pago.id}",
        "period": {
            "issue_date": datetime.utcnow().strftime("%Y-%m-%d"),
            "date_start": f"{pago.periodo}-01",
            "date_end": f"{pago.periodo}-{calendar.monthrange(anio, mes)[1]:02d}",
        },
        "worker": {
            "type_worker_id": empleado.tipo_trabajador,
            "sub_type_worker_id": empleado.subtipo_trabajador,
            "municipality_id": empleado.municipio,
            "high_risk_pension": False,
            "identification_document_code": TIPOS_DOCUMENTO_DIAN.get(empleado.tipo_documento or "CC", "13"),
            "identification": empleado.numero_documento,
            "first_name": empleado.nombres.split()[0],
            "surname": empleado.apellidos.split()[0],
            "email": empleado.email or "no-informado@example.com",
        },
        "payment": {"payment_method_id": "10"},  # 10 = Efectivo
        "accrued": {"salary_accrued": {"salary": f"{pago.salario_base:.2f}"}},
        "deductions": {
            "eps_type": {"percentage": f"{settings.PORCENTAJE_SALUD_EMPLEADO:.2f}", "deduction": f"{pago.aporte_salud:.2f}"},
            "pension_type": {"percentage": f"{settings.PORCENTAJE_PENSION_EMPLEADO:.2f}", "deduction": f"{pago.aporte_pension:.2f}"},
        },
    }
    rango = (settings.FACTUS_NOMINA_RANGE_ID or "").strip()
    if rango:
        payload["numbering_range_id"] = int(rango)
    if pago.auxilio_transporte > 0:
        payload["accrued"]["transportation_allowance"] = {"transportation_allowance": f"{pago.auxilio_transporte:.2f}"}

    try:
        with httpx.Client() as client:
            res = client.post(f"{settings.FACTUS_API_URL}/v2/payroll/validate", json=payload, timeout=30.0,
                              headers={"Authorization": f"Bearer {token}", "Accept": "application/json"})
        if res.status_code >= 400:
            logger.error("Factus rechazó la nómina %s (%s): %s", pago.id, res.status_code, res.text)
            return None, None, f"HTTP {res.status_code}: {res.text}"
        data = res.json().get("data", {})
        doc = data.get("bill") or data.get("payroll") or data
        if not doc.get("cune") and not doc.get("number"):
            return None, None, f"Respuesta inesperada de Factus: {res.text}"
        return doc.get("cune"), doc.get("number"), None
    except Exception as e:
        logger.error("Error emitiendo nómina en Factus: %s", e)
        return None, None, str(e)

def emitir_nomina(pago: PagoNomina, empleado: PerfilEmpleado) -> Tuple[Optional[str], Optional[str], Optional[str]]:
    """Devuelve (cune, número, error). Mientras FACTUS_NOMINA_ACTIVA esté apagada no se llama a Factus."""
    if not settings.FACTUS_NOMINA_ACTIVA:
        return _simular(pago, empleado)
    return _emitir_real(pago, empleado)

def descargar_comprobante_real(numero: str, formato: str) -> dict:
    token = obtener_token_factus()
    if not token:
        raise RuntimeError("Error de autenticación con Factus")
    endpoint = "download-pdf" if formato == "pdf" else "download-xml"
    with httpx.Client() as client:
        res = client.get(f"{settings.FACTUS_API_URL}/v2/payrolls/{numero}/{endpoint}", timeout=20.0,
                         headers={"Authorization": f"Bearer {token}", "Accept": "application/json"})
        res.raise_for_status()
        datos = res.json().get("data", {})
    return {
        "status": "success", "formato": formato,
        "archivo_base64": datos.get("pdf_base_64_encoded" if formato == "pdf" else "xml_base_64_encoded"),
        "file_name": datos.get("file_name", f"nomina_{numero}"),
    }
