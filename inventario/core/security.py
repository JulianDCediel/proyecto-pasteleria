import hmac
from fastapi import Depends, Header, HTTPException, status
from fastapi.security import OAuth2PasswordBearer
from jose import jwt, JWTError
from core.config import settings

oauth2_scheme = OAuth2PasswordBearer(tokenUrl="http://localhost:8000/auth/login")

def obtener_usuario_actual(token: str = Depends(oauth2_scheme)):
    try:
        payload = jwt.decode(token, settings.SECRET_KEY, algorithms=[settings.ALGORITHM])
        usuario_id = payload.get("sub")
        rol: str = payload.get("rol") # Extraemos el rol que guardamos al hacer login
        
        if usuario_id is None:
            raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Token inválido")
            
        return {"id": str(usuario_id), "rol": rol, "id_sucursal": payload.get("id_sucursal")}
    except JWTError:
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Token inválido o expirado")

# --- NUEVO: EL GUARDIÁN DE ROLES ---
def requerir_rol(roles_permitidos: list[str]):
    """
    Verifica que el usuario actual tenga uno de los roles permitidos en la lista.
    Si no lo tiene, bloquea la petición con un error 403 Forbidden.
    """
    def verificador_de_rol(usuario_actual: dict = Depends(obtener_usuario_actual)):
        if usuario_actual.get("rol") not in roles_permitidos:
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN, 
                detail=f"Acceso denegado. Se requiere uno de estos roles: {roles_permitidos}"
            )
        return usuario_actual
    return verificador_de_rol

# --- LLAMADAS ENTRE MICROSERVICIOS ---
def requerir_clave_interna(x_internal_key: str | None = Header(default=None)):
    """Exige el header X-Internal-Key. Si INTERNAL_API_KEY no está configurada, rechaza todo."""
    esperada = settings.INTERNAL_API_KEY
    if not esperada or not x_internal_key or not hmac.compare_digest(x_internal_key, esperada):
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Clave interna inválida")
