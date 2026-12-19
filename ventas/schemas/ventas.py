from pydantic import BaseModel, Field, field_validator
from typing import List, Optional, Literal
from datetime import datetime

# Solo dos medios: efectivo en caja y transferencia (QR de Factus Pay por Bre-B: Nequi, Daviplata o cualquier banco)
METODOS_PAGO = {"EFECTIVO", "TRANSFERENCIA"}

def _normalizar_metodo(v: str) -> str:
    v = v.upper().strip()
    if v not in METODOS_PAGO:
        raise ValueError(f"metodo_pago debe ser uno de: {', '.join(sorted(METODOS_PAGO))}")
    return v

class DetallePedidoCreate(BaseModel):
    presentacion_id: int
    nombre_producto: Optional[str] = None  # Se ignora: el nombre sale del catálogo
    cantidad: int = Field(..., gt=0)
    precio_unitario: Optional[float] = None  # Se ignora: el precio sale del catálogo

class PagoCreate(BaseModel):
    monto: float = Field(..., gt=0)
    metodo_pago: str

    @field_validator("metodo_pago")
    @classmethod
    def validar_metodo(cls, v: str) -> str:
        return _normalizar_metodo(v)

class FacturarA(BaseModel):
    """Datos del adquiriente cuando la factura NO es para consumidor final."""
    tipo_documento: Literal["CC", "NIT", "CE", "TI", "PASAPORTE"]
    numero_documento: str = Field(..., min_length=3, max_length=20)
    nombre: str = Field(..., min_length=2, description="Nombre de la persona o razón social si es NIT")
    email: Optional[str] = None
    telefono: Optional[str] = None
    direccion: Optional[str] = None

class PedidoCreate(BaseModel):
    origen: Literal["POS", "ECOMMERCE"]
    id_sucursal: Optional[int] = None
    cliente_id: Optional[str] = None
    detalles: List[DetallePedidoCreate] = Field(..., min_length=1)
    pago_inicial: Optional[PagoCreate] = None
    tipo_entrega: Literal["RECOGER", "DOMICILIO"] = "RECOGER"
    direccion_entrega: Optional[str] = None
    fecha_entrega_programada: Optional[datetime] = None
    notas: Optional[str] = Field(default=None, max_length=1000)
    facturar_a: Optional[FacturarA] = None
    # Si el cliente no pide factura electrónica, el pedido no se envía a Factus (se puede emitir después)
    requiere_factura: bool = True
    # POS "para hoy": se vende de lo que hay en vitrina (sin cocina, entregado al instante, pago completo)
    venta_vitrina: bool = False

class ConfirmacionPago(BaseModel):
    pago_id: Optional[str] = None  # ID de transacción de la pasarela: con él, reenviar la confirmación no duplica el pago
    monto: float = Field(..., gt=0)
    metodo_pago: str
    url_comprobante: Optional[str] = None

    @field_validator("metodo_pago")
    @classmethod
    def validar_metodo(cls, v: str) -> str:
        return _normalizar_metodo(v)

class EntregaUpdate(BaseModel):
    """Cambios a la entrega de un pedido que todavía no se ha entregado. Solo se envía lo que cambia."""
    fecha_entrega_programada: Optional[datetime] = None
    tipo_entrega: Optional[Literal["RECOGER", "DOMICILIO"]] = None
    direccion_entrega: Optional[str] = None
    notas: Optional[str] = Field(default=None, max_length=1000)

class AbrirCaja(BaseModel):
    base_inicial: float = Field(..., ge=0, description="Efectivo con el que arranca la caja")
    id_sucursal: Optional[int] = Field(default=None, description="Solo para CEO/GERENTE; un VENDEDOR usa la suya")
    notas: Optional[str] = Field(default=None, max_length=300)

class CerrarCaja(BaseModel):
    efectivo_contado: float = Field(..., ge=0, description="Efectivo que hay realmente en la caja al cerrar")
    notas: Optional[str] = Field(default=None, max_length=300)

class TurnoCajaResponse(BaseModel):
    id: int
    sucursal_id: int
    usuario_id: str
    estado: str
    abierto_en: datetime
    base_inicial: float
    notas_apertura: Optional[str] = None
    cerrado_en: Optional[datetime] = None
    efectivo_esperado: Optional[float] = None
    efectivo_contado: Optional[float] = None
    diferencia: Optional[float] = None
    notas_cierre: Optional[str] = None
    class Config:
        from_attributes = True

class CambioEstado(BaseModel):
    estado: Literal["EN_ESPERA", "EN_PREPARACION", "LISTO"]

class AnulacionPedido(BaseModel):
    motivo: str = Field(..., min_length=3, max_length=300)

class PagoResponse(BaseModel):
    id: int
    monto: float
    metodo_pago: str
    estado: str
    url_comprobante: Optional[str]
    fecha_pago: datetime
    class Config:
        from_attributes = True

class DetalleResponse(BaseModel):
    id: int
    presentacion_id: int
    nombre_producto: Optional[str] = None
    cantidad: int
    precio_unitario: float
    subtotal: float
    iva_porcentaje: Optional[float] = 0.0
    class Config:
        from_attributes = True

class HistorialEstadoResponse(BaseModel):
    campo: str
    valor_anterior: Optional[str] = None
    valor_nuevo: str
    usuario_id: Optional[str] = None
    fecha: datetime
    class Config:
        from_attributes = True

class PedidoResponse(BaseModel):
    id: int
    cliente_id: Optional[str]
    vendedor_id: Optional[str]
    origen: str
    id_sucursal: Optional[int]
    total_a_pagar: float
    total_abonado: float
    saldo_pendiente: float
    estado_pago: str
    estado_preparacion: str
    estado_logistico: str
    inventario_descontado: bool
    venta_vitrina: Optional[bool] = False

    tipo_entrega: Optional[str] = None
    direccion_entrega: Optional[str] = None
    fecha_entrega_programada: Optional[datetime] = None
    notas: Optional[str] = None
    
    # Campos de Facturación Electrónica DIAN
    cufe: Optional[str] = None
    numero_factura_dian: Optional[str] = None
    factura_correo_enviado: Optional[bool] = None
    qr_factus: Optional[str] = None
    qr_pago_url: Optional[str] = None
    pago_pendiente_monto: Optional[float] = None
    pasarela_referencia: Optional[str] = None
    factura_url: Optional[str] = None
    factura_estado: Optional[str] = None
    factura_error: Optional[str] = None
    requiere_factura: Optional[bool] = True


    anulado: Optional[bool] = False
    motivo_anulacion: Optional[str] = None
    fecha_anulacion: Optional[datetime] = None
    nota_credito_numero: Optional[str] = None
    puntos_acreditados: Optional[int] = 0
    
    fecha_creacion: datetime
    detalles: List[DetalleResponse] = []
    pagos: List[PagoResponse] = []
    class Config:
        from_attributes = True

class PedidoDetalleCompleto(PedidoResponse):
    historial_estados: List[HistorialEstadoResponse] = []

class PedidoListado(BaseModel):
    total: int
    skip: int
    limit: int
    items: List[PedidoResponse]

class TableroCocina(BaseModel):
    atrasados: List[PedidoResponse] = []
    hoy: List[PedidoResponse] = []
    manana: List[PedidoResponse] = []
    proximos: List[PedidoResponse] = []
    sin_fecha: List[PedidoResponse] = []
