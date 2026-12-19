import hashlib
import hmac
from datetime import datetime, timedelta
from typing import Any, Union
from jose import jwt, JWTError
from passlib.context import CryptContext
from fastapi import Depends, Header, HTTPException, status
from fastapi.security import OAuth2PasswordBearer
from core.config import settings

pwd_context = CryptContext(schemes=["bcrypt"], deprecated="auto")
oauth2_scheme = OAuth2PasswordBearer(tokenUrl="/auth/login")

def get_password_hash(password: str) -> str:
    return pwd_context.hash(password)

def verify_password(plain_password: str, hashed_password: str) -> bool:
    return pwd_context.verify(plain_password, hashed_password)

def create_access_token(subject: Union[str, Any], extra_data: dict = None) -> str:
    expire = datetime.utcnow() + timedelta(minutes=settings.ACCESS_TOKEN_EXPIRE_MINUTES)
    to_encode = {"exp": expire, "sub": str(subject)}
    
    if extra_data:
        to_encode.update(extra_data)
        
    return jwt.encode(to_encode, settings.SECRET_KEY, algorithm=settings.ALGORITHM)

def create_refresh_token(subject: Union[str, Any], jti: str) -> tuple:
    """Token de larga duración de UN SOLO USO que solo sirve en /auth/refresh. Devuelve (token, vencimiento)."""
    expire = datetime.utcnow() + timedelta(days=settings.REFRESH_TOKEN_EXPIRE_DAYS)
    token = jwt.encode({"exp": expire, "sub": str(subject), "tipo": "refresh", "jti": jti}, settings.SECRET_KEY, algorithm=settings.ALGORITHM)
    return token, expire

def decodificar_refresh_token(token: str) -> tuple:
    """Devuelve (id de usuario, jti) del refresh token, o lanza 401."""
    try:
        payload = jwt.decode(token, settings.SECRET_KEY, algorithms=[settings.ALGORITHM])
    except JWTError:
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Refresh token inválido o expirado")
    if payload.get("tipo") != "refresh" or not payload.get("sub") or not payload.get("jti"):
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Refresh token inválido")
    return str(payload["sub"]), str(payload["jti"])

# --- GUARDIÁN DE IDENTIDAD ---
def obtener_usuario_actual(token: str = Depends(oauth2_scheme)):
    try:
        payload = jwt.decode(token, settings.SECRET_KEY, algorithms=[settings.ALGORITHM])
        # Los tokens de recuperación y de refresh no sirven como sesión
        if payload.get("tipo") or payload.get("sub") is None:
            raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Token inválido")

        return {"id": str(payload["sub"]), "rol": payload.get("rol"), "id_sucursal": payload.get("id_sucursal")}
    except JWTError:
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Token inválido o expirado")

def requerir_rol(roles_permitidos: list[str]):
    """Bloquea con 403 si el usuario autenticado no tiene uno de los roles permitidos."""
    def verificador_de_rol(usuario_actual: dict = Depends(obtener_usuario_actual)):
        if usuario_actual.get("rol") not in roles_permitidos:
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail=f"Acceso denegado. Se requiere uno de estos roles: {roles_permitidos}"
            )
        return usuario_actual
    return verificador_de_rol

# --- TOKEN DE RECUPERACIÓN (válido por 15 min) ---
def huella_password(hashed_password) -> str:
    """Resumen corto de la contraseña actual. Al cambiarla, los enlaces de recuperación anteriores dejan de servir."""
    return hashlib.sha256((hashed_password or "").encode()).hexdigest()[:16]

def crear_token_recuperacion(email: str, hashed_password=None) -> str:
    expire = datetime.utcnow() + timedelta(minutes=15)
    # "h" ata el enlace a la contraseña de ese momento: se puede usar una sola vez
    to_encode = {"sub": email, "exp": expire, "tipo": "recuperacion", "h": huella_password(hashed_password)}
    return jwt.encode(to_encode, settings.SECRET_KEY, algorithm=settings.ALGORITHM)

# --- LLAMADAS ENTRE MICROSERVICIOS ---
def requerir_clave_interna(x_internal_key: str | None = Header(default=None)):
    """Exige el header X-Internal-Key. Si INTERNAL_API_KEY no está configurada, rechaza todo."""
    esperada = settings.INTERNAL_API_KEY
    if not esperada or not x_internal_key or not hmac.compare_digest(x_internal_key, esperada):
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Clave interna inválida")
