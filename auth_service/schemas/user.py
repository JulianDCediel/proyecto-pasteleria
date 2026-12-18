from pydantic import BaseModel, EmailStr, Field, field_validator
from uuid import UUID
from models.user import RolEnum
from typing import Optional, Literal

TipoDocumento = Literal["CC", "NIT", "CE", "TI", "PASAPORTE"]

def validar_password(v: str) -> str:
    """Mínimo 8 caracteres, con al menos una letra y un número."""
    if len(v) < 8:
        raise ValueError("La contraseña debe tener al menos 8 caracteres")
    if not any(c.isalpha() for c in v) or not any(c.isdigit() for c in v):
        raise ValueError("La contraseña debe incluir letras y números")
    if len(v.encode("utf-8")) > 72:
        raise ValueError("La contraseña no puede superar 72 bytes")  # límite de bcrypt
    return v

# Registro público (tienda web): siempre crea un CLIENTE, no acepta rol ni sucursal
class RegistroPublico(BaseModel):
    email: EmailStr
    password: str
    telefono: Optional[str] = None
    nombre: Optional[str] = Field(default=None, max_length=120)
    # Opcional: con el documento, las facturas electrónicas salen a nombre del cliente
    tipo_documento: Optional[TipoDocumento] = None
    numero_documento: Optional[str] = Field(default=None, max_length=20)

    @field_validator("password")
    @classmethod
    def _password(cls, v: str) -> str:
        return validar_password(v)

# Alta de personal: solo la usan CEO/GERENTE autenticados
class UserCreate(BaseModel):
    email: EmailStr
    password: str
    telefono: Optional[str] = None
    nombre: Optional[str] = Field(default=None, max_length=120)
    rol: RolEnum = RolEnum.CLIENTE
    id_sucursal: Optional[int] = None
    tipo_documento: Optional[TipoDocumento] = None
    numero_documento: Optional[str] = Field(default=None, max_length=20)

    @field_validator("password")
    @classmethod
    def _password(cls, v: str) -> str:
        return validar_password(v)

class UserUpdate(BaseModel):
    nombre: Optional[str] = Field(default=None, max_length=120)
    telefono: Optional[str] = None
    rol: Optional[RolEnum] = None
    id_sucursal: Optional[int] = None

class ContactoClienteUpdate(BaseModel):
    """Datos de contacto de un cliente que el personal puede corregir desde el panel."""
    nombre: Optional[str] = Field(default=None, max_length=120)
    telefono: Optional[str] = Field(default=None, max_length=20)
    tipo_documento: Optional[TipoDocumento] = None
    numero_documento: Optional[str] = Field(default=None, max_length=20)

class PerfilUpdate(BaseModel):
    """Lo que cada persona puede editar de sí misma."""
    nombre: Optional[str] = Field(default=None, max_length=120)
    telefono: Optional[str] = None
    tipo_documento: Optional[TipoDocumento] = None
    numero_documento: Optional[str] = Field(default=None, max_length=20)

# --- Esquema para que el cajero registre datos rápidos en el POS ---
class ClienteExpressCreate(BaseModel):
    email: EmailStr
    telefono: str
    nombre: str
    # Opcional: con el documento, la factura electrónica sale a nombre del cliente
    tipo_documento: Optional[TipoDocumento] = None
    numero_documento: Optional[str] = Field(default=None, max_length=20)

class UserResponse(BaseModel):
    id: UUID
    email: EmailStr
    rol: RolEnum
    is_active: bool
    id_sucursal: Optional[int]
    
    nombre: Optional[str] = None
    telefono: Optional[str] = None
    tipo_documento: Optional[str] = None
    numero_documento: Optional[str] = None
    es_fantasma: Optional[bool] = False

    class Config:
        from_attributes = True

class ClienteBusqueda(BaseModel):
    """Lo mínimo que necesita el POS para identificar a un cliente."""
    id: UUID
    nombre: Optional[str] = None
    email: EmailStr
    telefono: Optional[str] = None
    tipo_documento: Optional[str] = None
    numero_documento: Optional[str] = None
    es_fantasma: Optional[bool] = False

    class Config:
        from_attributes = True

class Token(BaseModel):
    access_token: str
    token_type: str = "bearer"
    refresh_token: Optional[str] = None
    expires_in: Optional[int] = None  # Segundos de vida del access token

class RefreshRequest(BaseModel):
    refresh_token: str

# Para cuando el usuario está logueado y quiere cambiar su clave
class CambiarPassword(BaseModel):
    password_actual: str
    password_nueva: str

    @field_validator("password_nueva")
    @classmethod
    def _password(cls, v: str) -> str:
        return validar_password(v)

# Para cuando el usuario olvidó su clave e ingresa su correo
class RecuperarPassword(BaseModel):
    email: EmailStr

# Para cuando el usuario hace clic en el enlace del correo e ingresa la nueva clave
class ResetearPassword(BaseModel):
    token: str
    password_nueva: str

    @field_validator("password_nueva")
    @classmethod
    def _password(cls, v: str) -> str:
        return validar_password(v)


# Correo saliente solicitado por otro servicio (ruta interna). Permite adjuntar un archivo en base64.
class CorreoInterno(BaseModel):
    destino: EmailStr
    asunto: str = Field(..., min_length=1)
    cuerpo: str = Field(..., min_length=1)
    cuerpo_html: Optional[str] = None
    adjunto_base64: Optional[str] = None
    adjunto_nombre: Optional[str] = "adjunto.pdf"
    adjunto_tipo: Optional[str] = "application/pdf"
