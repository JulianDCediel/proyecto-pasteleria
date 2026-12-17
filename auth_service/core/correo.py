import base64
import json
import logging
import smtplib
import urllib.request
from email.message import EmailMessage
from email.utils import formataddr, parseaddr
from typing import Optional
from core.config import settings

logger = logging.getLogger("auth.email")


def nombre_tienda() -> str:
    """Nombre de la pastelería configurado en el panel (Personalizar tienda). Si no responde, uno genérico."""
    try:
        with urllib.request.urlopen(f"{settings.CATALOGO_SERVICE_URL}/catalogo/configuracion", timeout=5) as r:
            return json.loads(r.read()).get("nombre") or "Nuestra pastelería"
    except Exception as e:
        logger.warning("No se pudo leer el nombre de la tienda: %s", e)
        return "Nuestra pastelería"


def _remitente() -> str:
    """'Nombre de la tienda <correo>' con el correo de SMTP_FROM (o SMTP_USER)."""
    direccion = parseaddr(settings.SMTP_FROM)[1] or settings.SMTP_USER
    return formataddr((nombre_tienda(), direccion))

def enviar_correo(
    destino: str,
    asunto: str,
    cuerpo: str,
    *,
    cuerpo_html: Optional[str] = None,
    adjunto_base64: Optional[str] = None,
    adjunto_nombre: str = "adjunto.pdf",
    adjunto_tipo: str = "application/pdf",
) -> bool:
    """Envía un correo por SMTP. Sin SMTP_HOST configurado, lo deja en el log (desarrollo).

    Opcionalmente adjunta un archivo (en base64) y/o un cuerpo HTML alternativo.
    """
    if not settings.SMTP_HOST:
        extra = " [con adjunto]" if adjunto_base64 else ""
        logger.info("\n=== CORREO SIMULADO (SMTP no configurado) ===\nPara: %s\nAsunto: %s%s\n%s\n=============================================", destino, asunto, extra, cuerpo)
        return True
    mensaje = EmailMessage()
    mensaje["From"] = _remitente()
    mensaje["To"] = destino
    mensaje["Subject"] = asunto
    mensaje.set_content(cuerpo)
    if cuerpo_html:
        mensaje.add_alternative(cuerpo_html, subtype="html")
    if adjunto_base64:
        try:
            datos = base64.b64decode(adjunto_base64)
            maintype, _, subtype = adjunto_tipo.partition("/")
            mensaje.add_attachment(datos, maintype=maintype or "application", subtype=subtype or "octet-stream", filename=adjunto_nombre)
        except Exception as e:
            logger.error("No se pudo adjuntar el archivo al correo para %s: %s", destino, e)
    try:
        with smtplib.SMTP(settings.SMTP_HOST, settings.SMTP_PORT, timeout=20) as servidor:
            if settings.SMTP_STARTTLS:
                servidor.starttls()
            if settings.SMTP_USER:
                servidor.login(settings.SMTP_USER, settings.SMTP_PASSWORD)
            servidor.send_message(mensaje)
        return True
    except Exception as e:
        logger.error("No se pudo enviar el correo a %s: %s", destino, e)
        return False
