from pydantic import BaseModel, Field, field_validator
from typing import Optional, List
from datetime import datetime

def _validar_tipo(v: str) -> str:
    v = v.upper()
    if v not in ("INGRESO", "EGRESO"):
        raise ValueError("tipo debe ser INGRESO o EGRESO")
    return v

class TransaccionCreate(BaseModel):
    """Registro desde otros servicios (ventas, rrhh)."""
    tipo: str
    categoria: str = Field(..., min_length=1)
    monto: float = Field(..., gt=0)
    descripcion: Optional[str] = None
    referencia_id: Optional[str] = None
    sucursal_id: Optional[int] = None
    metodo_pago: Optional[str] = None
    clave_idempotencia: Optional[str] = None

    @field_validator("tipo")
    @classmethod
    def validar_tipo(cls, v: str) -> str:
        return _validar_tipo(v)

class MovimientoManual(BaseModel):
    """Gastos o ingresos registrados por una persona (arriendo, servicios, aportes...)."""
    tipo: str
    categoria: str = Field(..., min_length=1)
    monto: float = Field(..., gt=0)
    descripcion: Optional[str] = None
    referencia_id: Optional[str] = None
    sucursal_id: Optional[int] = None
    metodo_pago: Optional[str] = None
    fecha: Optional[datetime] = None  # Si se omite, se usa el momento actual

    @field_validator("tipo")
    @classmethod
    def validar_tipo(cls, v: str) -> str:
        return _validar_tipo(v)

class ReversoCreate(BaseModel):
    motivo: str = Field(..., min_length=3)

class ReversoPorClave(BaseModel):
    clave_idempotencia: str = Field(..., min_length=1)
    motivo: str = Field(..., min_length=3)

class TransaccionResponse(BaseModel):
    id: int
    tipo: str
    categoria: str
    monto: float
    fecha: datetime
    descripcion: Optional[str] = None
    referencia_id: Optional[str] = None
    sucursal_id: Optional[int] = None
    metodo_pago: Optional[str] = None
    usuario_id: Optional[str] = None
    anulada: Optional[bool] = False
    reversa_de: Optional[int] = None
    motivo_anulacion: Optional[str] = None
    class Config:
        from_attributes = True

class ResumenFinanciero(BaseModel):
    total_ingresos: float
    total_egresos: float
    balance_neto: float

class FilaCategoria(BaseModel):
    tipo: str
    categoria: str
    total: float
    movimientos: int

class FilaPeriodo(BaseModel):
    periodo: str
    ingresos: float
    egresos: float
    balance: float

class FilaSucursal(BaseModel):
    sucursal_id: Optional[int]
    ingresos: float
    egresos: float
    balance: float
