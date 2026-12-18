from datetime import datetime
from sqlalchemy import Column, String, Integer, Boolean, Enum, DateTime
from sqlalchemy.dialects.postgresql import UUID
import uuid
import enum
from db.session import Base

class RolEnum(str, enum.Enum):
    CLIENTE = "CLIENTE"
    CEO = "CEO"
    GERENTE = "GERENTE"
    CONTADOR = "CONTADOR"
    PASTELERA = "PASTELERA"
    VENDEDOR = "VENDEDOR"

class Usuario(Base):
    __tablename__ = "usuarios"

    id = Column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4, index=True)
    nombre = Column(String, nullable=True) # NUEVO: Para uso en tienda física
    email = Column(String, unique=True, index=True, nullable=False)
    
    # MODIFICADO: Permite nulo para que el cajero pueda crearlo sin clave
    hashed_password = Column(String, nullable=True) 
    
    telefono = Column(String, nullable=True)
    # Documento del cliente para la factura electrónica (CC, NIT, CE, TI, PASAPORTE)
    tipo_documento = Column(String, nullable=True)
    numero_documento = Column(String, nullable=True, index=True)
    rol = Column(Enum(RolEnum), default=RolEnum.CLIENTE, nullable=False)
    is_active = Column(Boolean, default=True)
    id_sucursal = Column(Integer, nullable=True)
    
    # NUEVO: Bandera de reclamación de cuenta
    es_fantasma = Column(Boolean, default=False)

class RefreshToken(Base):
    """Refresh tokens emitidos. Cada uno se usa una sola vez; guardarlos permite cerrar sesión de verdad."""
    __tablename__ = "refresh_tokens"

    jti = Column(String, primary_key=True)
    usuario_id = Column(UUID(as_uuid=True), index=True, nullable=False)
    expira = Column(DateTime, nullable=False, index=True)
    revocado = Column(Boolean, default=False)
    creado = Column(DateTime, default=datetime.utcnow)
