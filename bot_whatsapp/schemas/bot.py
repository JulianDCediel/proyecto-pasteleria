from pydantic import BaseModel
from typing import Literal, Optional

class NotificacionEntrega(BaseModel):
    pedido_id: int
    producto_id_principal: int # El producto principal a calificar
    cliente_id: str
    nombre_cliente: str
    telefono: str

class NotificacionEstado(BaseModel):
    pedido_id: int
    telefono: str
    nombre_cliente: str
    estado: Literal["LISTO", "PAGO_CONFIRMADO", "RECORDATORIO"]
    saldo_pendiente: Optional[float] = 0.0
    tipo_entrega: Optional[Literal["RECOGER", "DOMICILIO"]] = "RECOGER"
    sucursal_nombre: Optional[str] = None
    sucursal_direccion: Optional[str] = None
    fecha_entrega: Optional[str] = None  # Ya formateada en hora de Colombia
    monto_pagado: Optional[float] = None  # Solo en PAGO_CONFIRMADO: lo que se acaba de pagar
    entregado: Optional[bool] = False     # El cliente ya se llevó el pedido (venta de vitrina)

# Esquema simple para simular lo que responde el cliente en WhatsApp
class WebhookMensaje(BaseModel):
    telefono: str
    mensaje: str
