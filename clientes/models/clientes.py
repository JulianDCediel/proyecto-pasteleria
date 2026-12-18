from sqlalchemy import Column, String, Integer, Boolean, DateTime, Float, ForeignKey, Text
from datetime import datetime
from db.session import Base

class PerfilCliente(Base):
    __tablename__ = "perfiles_clientes"

    # El ID del perfil será el mismo UUID que genera auth_service al registrarse
    id = Column(String, primary_key=True, index=True)
    
    nombre = Column(String, nullable=True)  # Nombre del cliente (se hereda de la cuenta)
    telefono = Column(String, unique=True, index=True, nullable=True) # Clave para el Bot
    # Documento para la factura electrónica (también vive en la cuenta del cliente en auth)
    tipo_documento = Column(String, nullable=True)
    numero_documento = Column(String, nullable=True)
    direccion_envio_principal = Column(String, nullable=True)
    ciudad = Column(String, default="Bogotá")
    
    # Fidelización
    puntos_acumulados = Column(Integer, default=0)   # Saldo actual canjeable
    puntos_historicos = Column(Integer, default=0)   # Total ganado en la vida del cliente (define el nivel)
    fecha_nacimiento = Column(String, nullable=True) # Para promos de cumpleaños
    
    # Preferencias de Notificación
    recibir_promociones_whatsapp = Column(Boolean, default=True)
    
    fecha_registro = Column(DateTime, default=datetime.utcnow)

    # Cliente eliminado desde el panel: sus datos personales se borran, pero la fila se conserva
    # porque los pedidos y el historial de puntos apuntan a ella.
    eliminado = Column(Boolean, default=False, nullable=False)
    fecha_eliminacion = Column(DateTime, nullable=True)

class MovimientoPuntos(Base):
    """Libro de puntos: cada cambio de saldo queda registrado con su saldo resultante."""
    __tablename__ = "movimientos_puntos"

    id = Column(Integer, primary_key=True, index=True)
    cliente_id = Column(String, ForeignKey("perfiles_clientes.id"), nullable=False, index=True)
    tipo = Column(String, nullable=False, index=True)  # ACUMULACION | REVERSO | CANJE | AJUSTE
    puntos = Column(Integer, nullable=False)  # Con signo
    saldo_resultante = Column(Integer, nullable=False)
    pedido_id = Column(Integer, nullable=True, index=True)
    nota = Column(Text, nullable=True)
    usuario_id = Column(String, nullable=True)
    fecha = Column(DateTime, default=datetime.utcnow, index=True)

class DireccionCliente(Base):
    __tablename__ = "direcciones_clientes"

    id = Column(Integer, primary_key=True, index=True)
    cliente_id = Column(String, ForeignKey("perfiles_clientes.id"), nullable=False, index=True)
    alias = Column(String, nullable=False)  # Casa, Oficina...
    direccion = Column(String, nullable=False)
    ciudad = Column(String, nullable=True)
    referencia = Column(String, nullable=True)  # Indicaciones para el domiciliario
    principal = Column(Boolean, default=False)
