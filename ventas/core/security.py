import hmac
from fastapi import Depends, Header, HTTPException, status
from fastapi.security import OAuth2PasswordBearer
from jose import jwt, JWTError
from core.config import settings

oauth2_scheme = OAuth2PasswordBearer(tokenUrl="http://localhost:8000/auth/login")

def obtener_usuario_actual(token: str = Depends(oauth2_scheme)):
    credentials_exception = HTTPException(
        status_code=status.HTTP_401_UNAUTHORIZED,
        detail="No se pudieron validar las credenciales. Token inválido.",
        headers={"WWW-Authenticate": "Bearer"},
    )
    try:
        payload = jwt.decode(token, settings.SECRET_KEY, algorithms=[settings.ALGORITHM])
        user_id: str = payload.get("sub")
        rol: str = payload.get("rol")
        if user_id is None:
            raise credentials_exception
        return {"id": user_id, "rol": rol, "id_sucursal": payload.get("id_sucursal")}
    except JWTError:
        raise credentials_exception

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

def requerir_clave_interna(x_internal_key: str | None = Header(default=None)):
    """Solo para llamadas entre servicios (header X-Internal-Key). Sin INTERNAL_API_KEY configurada, rechaza todo."""
    esperada = settings.INTERNAL_API_KEY
    if not esperada or not x_internal_key or not hmac.compare_digest(x_internal_key, esperada):
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Clave interna inválida")
