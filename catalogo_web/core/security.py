import hmac
from fastapi import Depends, Header, HTTPException, status
from fastapi.security import OAuth2PasswordBearer
from jose import jwt, JWTError
from core.config import settings

# auto_error=False: la reseña puede venir de un cliente (JWT) o del bot (clave interna)
oauth2_opcional = OAuth2PasswordBearer(tokenUrl="http://localhost:8000/auth/login", auto_error=False)

def autorizar_resena(
    token: str | None = Depends(oauth2_opcional),
    x_internal_key: str | None = Header(default=None),
) -> dict:
    """
    - Bot de WhatsApp: X-Internal-Key válida -> {"origen": "interno"}
    - Cliente de la tienda: JWT válido con rol CLIENTE -> {"origen": "cliente", "id": ...}
    """
    esperada = settings.INTERNAL_API_KEY
    if esperada and x_internal_key and hmac.compare_digest(x_internal_key, esperada):
        return {"origen": "interno"}

    if token is None:
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Debes iniciar sesión para dejar una reseña")
    try:
        payload = jwt.decode(token, settings.SECRET_KEY, algorithms=[settings.ALGORITHM])
    except JWTError:
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Token inválido o expirado")

    if payload.get("tipo") or payload.get("sub") is None:
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Token inválido")
    if payload.get("rol") != "CLIENTE":
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Solo los clientes pueden dejar reseñas")
    return {"origen": "cliente", "id": str(payload["sub"])}

def cliente_actual(token: str | None = Depends(oauth2_opcional)) -> dict:
    """Cliente de la tienda autenticado (JWT con rol CLIENTE)."""
    if token is None:
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Debes iniciar sesión")
    try:
        payload = jwt.decode(token, settings.SECRET_KEY, algorithms=[settings.ALGORITHM])
    except JWTError:
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Token inválido o expirado")
    if payload.get("tipo") or payload.get("sub") is None:
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Token inválido")
    if payload.get("rol") != "CLIENTE":
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Solo los clientes pueden dejar reseñas")
    return {"id": str(payload["sub"])}

def requerir_clave_interna(x_internal_key: str | None = Header(default=None)):
    """Solo otros servicios (con X-Internal-Key) pueden llamar las rutas internas."""
    esperada = settings.INTERNAL_API_KEY
    if not esperada or not x_internal_key or not hmac.compare_digest(x_internal_key, esperada):
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Clave interna inválida")

# ------------------------------------------------------- CONFIGURACIÓN DE LA TIENDA
ROLES_ADMIN_TIENDA = ("CEO", "GERENTE")

def requerir_admin_tienda(token: str | None = Depends(oauth2_opcional)) -> dict:
    """Solo CEO o GERENTE pueden cambiar la apariencia de la tienda web."""
    if token is None:
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Debes iniciar sesión")
    try:
        payload = jwt.decode(token, settings.SECRET_KEY, algorithms=[settings.ALGORITHM])
    except JWTError:
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Token inválido o expirado")
    if payload.get("tipo") or payload.get("sub") is None:
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Token inválido")
    if payload.get("rol") not in ROLES_ADMIN_TIENDA:
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Solo el CEO o un gerente pueden personalizar la tienda")
    return {"id": str(payload["sub"]), "rol": payload.get("rol")}
