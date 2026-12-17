from sqlalchemy import Column, String, Integer, Float, DateTime, Boolean
from datetime import datetime
from db.session import Base

class TransaccionFinanciera(Base):
    __tablename__ = "transacciones_financieras"

    id = Column(Integer, primary_key=True, index=True)
    
    tipo = Column(String, index=True, nullable=False) # "INGRESO" o "EGRESO"
    categoria = Column(String, index=True, nullable=False) # Ejemplo: "VENTA_ECOMMERCE", "COMPRA_INSUMO"
    
    monto = Column(Float, nullable=False)
    fecha = Column(DateTime, default=datetime.utcnow, index=True)
    
    descripcion = Column(String, nullable=True)
    referencia_id = Column(String, index=True, nullable=True)

    sucursal_id = Column(Integer, index=True, nullable=True)
    metodo_pago = Column(String, nullable=True)
    usuario_id = Column(String, nullable=True)  # Quién lo registró a mano (si no vino de otro servicio)

    # Un mismo identificador no se registra dos veces (permite reintentar sin duplicar)
    clave_idempotencia = Column(String, unique=True, index=True, nullable=True)

    # Reversos: el movimiento original y su contra-asiento quedan anulados y no suman en los reportes
    anulada = Column(Boolean, default=False, index=True)
    reversa_de = Column(Integer, nullable=True)
    motivo_anulacion = Column(String, nullable=True)
