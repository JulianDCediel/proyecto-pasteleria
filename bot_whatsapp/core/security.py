import hashlib
import hmac
from fastapi import Header, HTTPException, status
from core.config import settings

def requerir_clave_interna(x_internal_key: str | None = Header(default=None)):
    """Exige el header X-Internal-Key. Si INTERNAL_API_KEY no está configurada, rechaza todo."""
    esperada = settings.INTERNAL_API_KEY
    if not esperada or not x_internal_key or not hmac.compare_digest(x_internal_key, esperada):
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Clave interna inválida")

# --- WEBHOOK DE META ---
def verificar_firma_meta(cuerpo: bytes, firma_header: str | None):
    """Valida X-Hub-Signature-256 = 'sha256=' + HMAC-SHA256(app_secret, cuerpo crudo)."""
    if not settings.VERIFICAR_FIRMA_WEBHOOK:
        return
    if not settings.WHATSAPP_APP_SECRET:
        raise HTTPException(status_code=status.HTTP_503_SERVICE_UNAVAILABLE, detail="Webhook sin WHATSAPP_APP_SECRET configurado")
    if not firma_header or not firma_header.startswith("sha256="):
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Falta la firma del webhook")
    esperada = hmac.new(settings.WHATSAPP_APP_SECRET.encode(), cuerpo, hashlib.sha256).hexdigest()
    if not hmac.compare_digest(firma_header.removeprefix("sha256="), esperada):
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Firma del webhook inválida")
