from pydantic import BaseModel, Field
from typing import Optional, List
from datetime import datetime

class ResenaCreate(BaseModel):
    cliente_id: str
    nombre_cliente: str
    # Validamos que la calificación siempre sea entre 1 y 5
    calificacion: int = Field(..., ge=1, le=5)
    comentario: Optional[str] = None

class ResenaResponse(BaseModel):
    id: str
    producto_id: int
    cliente_id: str
    nombre_cliente: str
    calificacion: int
    comentario: Optional[str]
    fecha: datetime

class ProductoCatalogoResponse(BaseModel):
    id: int
    nombre: str
    descripcion: Optional[str]
    imagenes: List[str] = []
    promedio_calificacion: float = 0.0
    total_resenas: int = 0