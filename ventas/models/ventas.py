from sqlalchemy import Column, String, Integer, Float, ForeignKey, DateTime, Boolean, Text
from sqlalchemy.orm import relationship
from datetime import datetime
from db.session import Base

class Pedido(Base):
    __tablename__ = "pedidos"

    id = Column(Integer, primary_key=True, index=True)
    cliente_id = Column(String, index=True, nullable=True) 
    vendedor_id = Column(String, index=True, nullable=True) 
    origen = Column(String, nullable=False)
    id_sucursal = Column(Integer, nullable=True, index=True) 
    
    total_a_pagar = Column(Float, nullable=False)
    total_abonado = Column(Float, default=0.0)
    saldo_pendiente = Column(Float, nullable=False)
    
    estado_pago = Column(String, default="PENDIENTE", index=True)  # PENDIENTE | PENDIENTE_PAGO_QR | ABONADO | PAGADO_TOTAL | ANULADO
    estado_preparacion = Column(String, default="EN_ESPERA", index=True)  # EN_ESPERA | EN_PREPARACION | LISTO
    estado_logistico = Column(String, default="PENDIENTE_RECOGIDA", index=True)  # PENDIENTE_RECOGIDA | ENTREGADO
    inventario_descontado = Column(Boolean, default=False)
    # Venta inmediata de mostrador con productos ya hechos (vitrina): no pasa por cocina y sale entregada.
    venta_vitrina = Column(Boolean, default=False)

    # Entrega programada (pasteles por encargo)
    tipo_entrega = Column(String, default="RECOGER")  # RECOGER | DOMICILIO
    direccion_entrega = Column(String, nullable=True)
    fecha_entrega_programada = Column(DateTime, nullable=True, index=True)
    notas = Column(Text, nullable=True)
    
    # --- Facturación electrónica DIAN (Factus) ---
    cufe = Column(String, nullable=True)
    numero_factura_dian = Column(String, nullable=True)
    qr_factus = Column(String, nullable=True)
    qr_pago_url = Column(String, nullable=True)
    # Cobro en línea (Factus Pay) solicitado y todavía no confirmado: el pago inicial, un abono o el saldo
    pago_pendiente_monto = Column(Float, nullable=True)
    pasarela_referencia = Column(String, nullable=True)  # Recaudo de Factus Pay del cobro pendiente
    factura_url = Column(String, nullable=True)
    factura_estado = Column(String, default="SIN_FACTURA", index=True)  # SIN_FACTURA | EMITIDA | ERROR | NO_SOLICITADA
    requiere_factura = Column(Boolean, default=True)  # El cliente pidió factura electrónica
    factura_error = Column(Text, nullable=True)
    factura_respuesta = Column(Text, nullable=True)  # JSON crudo devuelto por Factus
    factura_intentos = Column(Integer, default=0)
    facturar_a = Column(Text, nullable=True)  # JSON con los datos del adquiriente (si no es consumidor final)
    factura_correo_enviado = Column(Boolean, default=False)  # Ya se envió la factura al correo del cliente

    # --- Anulación ---
    anulado = Column(Boolean, default=False, index=True)
    motivo_anulacion = Column(String, nullable=True)
    fecha_anulacion = Column(DateTime, nullable=True)
    anulado_por = Column(String, nullable=True)
    nota_credito_numero = Column(String, nullable=True)
    nota_credito_cufe = Column(String, nullable=True)
    nota_credito_respuesta = Column(Text, nullable=True)

    recordatorio_enviado = Column(Boolean, default=False)  # Aviso de WhatsApp el día antes de la entrega

    # --- Sincronización con otros servicios ---
    puntos_acreditados = Column(Integer, default=0)  # Puntos de fidelización otorgados por este pedido
    puntos_procesados = Column(Boolean, default=False)  # false = pendiente de acreditar puntos (se reintenta solo)
    
    fecha_creacion = Column(DateTime, default=datetime.utcnow, index=True)

    detalles = relationship("DetallePedido", back_populates="pedido")
    pagos = relationship("HistorialPago", back_populates="pedido")
    historial_estados = relationship("HistorialEstado", back_populates="pedido")


class DetallePedido(Base):
    __tablename__ = "detalle_pedidos"

    id = Column(Integer, primary_key=True, index=True)
    pedido_id = Column(Integer, ForeignKey("pedidos.id"), nullable=False, index=True)
    presentacion_id = Column(Integer, nullable=False, index=True) 
    nombre_producto = Column(String, nullable=True)
    
    cantidad = Column(Integer, nullable=False)
    precio_unitario = Column(Float, nullable=False)  # Precio final al público
    subtotal = Column(Float, nullable=False)
    iva_porcentaje = Column(Float, default=0.0)  # Tarifa vigente cuando se hizo el pedido (el precio ya la incluye)

    pedido = relationship("Pedido", back_populates="detalles")

class HistorialPago(Base):
    __tablename__ = "historial_pagos"

    id = Column(Integer, primary_key=True, index=True)
    pedido_id = Column(Integer, ForeignKey("pedidos.id"), nullable=False, index=True)
    
    monto = Column(Float, nullable=False)
    metodo_pago = Column(String, nullable=False) 
    estado = Column(String, default="PENDIENTE") 
    
    url_comprobante = Column(String, nullable=True) 
    referencia_externa = Column(String, unique=True, index=True, nullable=True)  # ID de la pasarela: evita registrar dos veces el mismo pago
    finanzas_registrado = Column(Boolean, default=False)  # false = pendiente de enviar a finanzas (se reintenta solo)
    finanzas_reversado = Column(Boolean, default=False)  # true = el ingreso ya se anuló en finanzas (pedido anulado)
    usuario_id = Column(String, nullable=True)  # Quién registró el pago
    turno_id = Column(Integer, nullable=True, index=True)  # Turno de caja del cajero (solo ventas de mostrador)
    fecha_pago = Column(DateTime, default=datetime.utcnow)

    pedido = relationship("Pedido", back_populates="pagos")

class HistorialEstado(Base):
    """Auditoría de cambios de estado: quién cambió qué y cuándo."""
    __tablename__ = "historial_estados"

    id = Column(Integer, primary_key=True, index=True)
    pedido_id = Column(Integer, ForeignKey("pedidos.id"), nullable=False, index=True)
    campo = Column(String, nullable=False)  # estado_preparacion | estado_logistico | estado_pago
    valor_anterior = Column(String, nullable=True)
    valor_nuevo = Column(String, nullable=False)
    usuario_id = Column(String, nullable=True)
    fecha = Column(DateTime, default=datetime.utcnow)

    pedido = relationship("Pedido", back_populates="historial_estados")

class TurnoCaja(Base):
    """Turno de un cajero: apertura con base, ventas del turno y cierre con arqueo del efectivo."""
    __tablename__ = "turnos_caja"

    id = Column(Integer, primary_key=True, index=True)
    sucursal_id = Column(Integer, nullable=False, index=True)
    usuario_id = Column(String, nullable=False, index=True)
    estado = Column(String, default="ABIERTO", index=True)  # ABIERTO | CERRADO

    abierto_en = Column(DateTime, default=datetime.utcnow, index=True)
    base_inicial = Column(Float, nullable=False, default=0.0)  # Efectivo con el que arranca la caja
    notas_apertura = Column(String, nullable=True)

    cerrado_en = Column(DateTime, nullable=True)
    efectivo_esperado = Column(Float, nullable=True)  # base + pagos en efectivo del turno
    efectivo_contado = Column(Float, nullable=True)   # Lo que el cajero contó al cerrar
    diferencia = Column(Float, nullable=True)         # contado - esperado (negativo = faltante)
    notas_cierre = Column(String, nullable=True)
