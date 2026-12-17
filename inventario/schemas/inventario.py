from pydantic import BaseModel, Field, field_validator
from typing import List, Optional
from datetime import datetime

class RecetaItemCreate(BaseModel):
    insumo_id: int
    cantidad_requerida: float = Field(..., gt=0)

class RecetaItemUpdate(BaseModel):
    cantidad_requerida: float = Field(..., gt=0)

class RecetaItemResponse(RecetaItemCreate):
    id: int
    class Config:
        from_attributes = True

TARIFAS_IVA = (0.0, 5.0, 19.0)

def _validar_iva(v):
    if v is not None and float(v) not in TARIFAS_IVA:
        raise ValueError("iva_porcentaje debe ser 0, 5 o 19")
    return v

class PresentacionCreate(BaseModel):
    nombre_presentacion: str = Field(..., min_length=1)
    precio: float = Field(..., gt=0, description="Precio final al público (con IVA incluido si aplica)")
    iva_porcentaje: float = Field(default=0.0, description="0, 5 o 19")
    receta: List[RecetaItemCreate] = []

    @field_validator("iva_porcentaje")
    @classmethod
    def _iva(cls, v):
        return _validar_iva(v)

class PresentacionUpdate(BaseModel):
    nombre_presentacion: Optional[str] = Field(default=None, min_length=1)
    precio: Optional[float] = Field(default=None, gt=0)
    iva_porcentaje: Optional[float] = None
    activo: Optional[bool] = None

    @field_validator("iva_porcentaje")
    @classmethod
    def _iva(cls, v):
        return _validar_iva(v)

class PresentacionResponse(BaseModel):
    id: int
    nombre_presentacion: str
    precio: float
    iva_porcentaje: Optional[float] = 0.0
    activo: Optional[bool] = True
    recetas: List[RecetaItemResponse] = []
    class Config:
        from_attributes = True

class ProductoCreate(BaseModel):
    nombre: str = Field(..., min_length=1)
    descripcion: Optional[str] = None
    categoria: Optional[str] = None
    presentaciones: List[PresentacionCreate] = []

class ProductoUpdate(BaseModel):
    nombre: Optional[str] = Field(default=None, min_length=1)
    descripcion: Optional[str] = None
    categoria: Optional[str] = None
    activo: Optional[bool] = None

class ImagenProductoResponse(BaseModel):
    id: int
    url: str
    class Config:
        from_attributes = True

class ProductoResponse(BaseModel):
    id: int
    nombre: str
    descripcion: Optional[str] = None
    categoria: Optional[str] = None
    activo: Optional[bool] = True
    imagenes: List[ImagenProductoResponse] = []
    presentaciones: List[PresentacionResponse] = []
    class Config:
        from_attributes = True

# --- ESQUEMAS DE INSUMOS Y STOCK ---
class InsumoCreate(BaseModel):
    nombre: str = Field(..., min_length=1)
    unidad_medida: str = Field(..., min_length=1)
    stock_minimo: float = Field(default=0.0, ge=0)

class InsumoUpdate(BaseModel):
    nombre: Optional[str] = Field(default=None, min_length=1)
    unidad_medida: Optional[str] = Field(default=None, min_length=1)
    stock_minimo: Optional[float] = Field(default=None, ge=0)
    activo: Optional[bool] = None

class StockInsumoResponse(BaseModel):
    id: int
    sucursal_id: int
    cantidad: float
    class Config:
        from_attributes = True

class InsumoResponse(BaseModel):
    id: int
    nombre: str
    unidad_medida: str
    stock_minimo: Optional[float] = 0.0
    activo: Optional[bool] = True
    stocks: List[StockInsumoResponse] = [] # Inventario desglosado por sede
    class Config:
        from_attributes = True

class StockFila(BaseModel):
    insumo_id: int
    insumo: str
    unidad_medida: str
    sucursal_id: int
    cantidad: float
    stock_minimo: float
    bajo_minimo: bool

class DisponibilidadResponse(BaseModel):
    """Cuántas unidades alcanzan a preparar los insumos (None = sin control, la presentación no tiene receta)."""
    presentacion_id: int
    producto_id: int
    disponible: bool
    pocas_unidades: bool
    unidades_posibles: Optional[int] = None

class MovimientoResponse(BaseModel):
    id: int
    insumo_id: int
    sucursal_id: int
    tipo: str
    cantidad: float
    saldo_resultante: float
    referencia: Optional[str] = None
    usuario_id: Optional[str] = None
    nota: Optional[str] = None
    fecha: datetime
    class Config:
        from_attributes = True

# --- ESQUEMAS OPERATIVOS ---
class CompraInsumo(BaseModel):
    sucursal_id: int
    cantidad_comprada: float = Field(..., gt=0)
    nota: Optional[str] = None

class AjusteStock(BaseModel):
    """Conteo físico: fija la cantidad real de un insumo en una sucursal."""
    sucursal_id: int
    cantidad_real: float = Field(..., ge=0)
    nota: Optional[str] = None

class ItemDescuentoVenta(BaseModel):
    presentacion_id: int
    cantidad: int = Field(..., gt=0)
    sucursal_id: int # Sucursal de la que se restan los ingredientes
    pedido_id: Optional[int] = None  # Con pedido_id el descuento es idempotente

class DevolucionVenta(BaseModel):
    pedido_id: int

class ItemRequerimiento(BaseModel):
    presentacion_id: int
    cantidad: int = Field(..., gt=0)

class RequerimientosRequest(BaseModel):
    sucursal_id: int
    items: List[ItemRequerimiento] = Field(..., min_length=1)

class RequerimientoInsumo(BaseModel):
    insumo_id: int
    insumo: str
    unidad_medida: str
    requerido: float
    stock_actual: float
    stock_minimo: float
    faltante: float
    bajo_minimo: bool

class RequerimientosResponse(BaseModel):
    insumos: List[RequerimientoInsumo]
    sin_receta: List[int]
    desconocidas: List[int]
