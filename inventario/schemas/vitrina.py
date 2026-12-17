from datetime import datetime
from typing import List, Optional
from pydantic import BaseModel, Field


class MovimientoVitrinaCreate(BaseModel):
    presentacion_id: int
    sucursal_id: Optional[int] = None  # Vendedor/pastelera: se toma la de su usuario
    cantidad: int = Field(..., gt=0, le=1000)
    nota: Optional[str] = Field(None, max_length=300)


class ItemVentaVitrina(BaseModel):
    presentacion_id: int
    cantidad: int = Field(..., gt=0)


class VentaVitrina(BaseModel):
    pedido_id: int
    sucursal_id: int
    items: List[ItemVentaVitrina] = Field(..., min_length=1)


class DevolucionVitrina(BaseModel):
    pedido_id: int


class FilaVitrina(BaseModel):
    presentacion_id: int
    producto_id: int
    producto: str
    presentacion: str
    precio: float
    sucursal_id: int
    cantidad: int


class MovimientoVitrinaResponse(BaseModel):
    id: int
    presentacion_id: int
    nombre: str
    sucursal_id: int
    tipo: str
    cantidad: int
    saldo_resultante: int
    referencia: Optional[str]
    usuario_id: Optional[str]
    nota: Optional[str]
    fecha: datetime
