from pydantic import BaseModel, Field
from typing import Optional, List, Literal
from datetime import datetime

class PerfilClienteUpdate(BaseModel):
    nombre: Optional[str] = None
    telefono: Optional[str] = None
    tipo_documento: Optional[Literal["CC", "NIT", "CE", "TI", "PASAPORTE"]] = None
    numero_documento: Optional[str] = Field(default=None, max_length=20)
    direccion_envio_principal: Optional[str] = None
    ciudad: Optional[str] = None
    fecha_nacimiento: Optional[str] = None
    recibir_promociones_whatsapp: Optional[bool] = None

class PerfilClienteResponse(BaseModel):
    id: str
    nombre: Optional[str] = None
    telefono: Optional[str]
    tipo_documento: Optional[str] = None
    numero_documento: Optional[str] = None
    direccion_envio_principal: Optional[str]
    ciudad: Optional[str]
    puntos_acumulados: int
    puntos_historicos: Optional[int] = 0
    nivel: Optional[str] = None
    puntos_para_siguiente_nivel: Optional[int] = None
    fecha_nacimiento: Optional[str]
    recibir_promociones_whatsapp: bool
    fecha_registro: datetime
    class Config:
        from_attributes = True

class MovimientoPuntosResponse(BaseModel):
    id: int
    tipo: str
    puntos: int
    saldo_resultante: int
    pedido_id: Optional[int] = None
    nota: Optional[str] = None
    fecha: datetime
    class Config:
        from_attributes = True

class CanjePuntos(BaseModel):
    puntos: int = Field(..., gt=0)
    nota: str = Field(..., min_length=3, description="Qué premio se entrega a cambio")

class AjustePuntos(BaseModel):
    puntos: int = Field(..., description="Positivo suma, negativo resta")
    nota: str = Field(..., min_length=3)

class DireccionCreate(BaseModel):
    alias: str = Field(..., min_length=1)
    direccion: str = Field(..., min_length=5)
    ciudad: Optional[str] = None
    referencia: Optional[str] = None
    principal: bool = False

class DireccionUpdate(BaseModel):
    alias: Optional[str] = Field(default=None, min_length=1)
    direccion: Optional[str] = Field(default=None, min_length=5)
    ciudad: Optional[str] = None
    referencia: Optional[str] = None
    principal: Optional[bool] = None

class DireccionResponse(DireccionCreate):
    id: int
    class Config:
        from_attributes = True

# --- Rutas internas (ventas -> clientes) ---
class AcumularPuntos(BaseModel):
    cliente_id: str
    pedido_id: int
    monto: float = Field(..., ge=0)

class RevertirPuntos(BaseModel):
    pedido_id: int

class DestinatarioPromocion(BaseModel):
    cliente_id: str
    telefono: str
    ciudad: Optional[str] = None
    nivel: str
