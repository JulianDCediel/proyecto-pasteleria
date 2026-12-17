from datetime import datetime
from sqlalchemy import Column, String, Integer, Float, Boolean, ForeignKey, DateTime, Date, Text
from sqlalchemy.orm import relationship
from db.session import Base

class Sucursal(Base):
    __tablename__ = "sucursales"

    id = Column(Integer, primary_key=True, index=True)
    nombre = Column(String, nullable=False)
    direccion = Column(String, nullable=True)
    ciudad = Column(String, nullable=True)
    telefono = Column(String, nullable=True)
    activa = Column(Boolean, default=True)
    # Atención al público (se usa para validar la fecha y hora de entrega de los pedidos web)
    dias_atencion = Column(String, default="0,1,2,3,4,5,6")  # Días de la semana abiertos: 0=lunes ... 6=domingo
    hora_apertura = Column(String, default="08:00")
    hora_cierre = Column(String, default="20:00")
    
    empleados = relationship("PerfilEmpleado", back_populates="sucursal")

class DiaNoLaborable(Base):
    """Festivos y cierres especiales. Con sucursal_id vacío aplica a todas las sucursales."""
    __tablename__ = "dias_no_laborables"

    id = Column(Integer, primary_key=True, index=True)
    sucursal_id = Column(Integer, ForeignKey("sucursales.id"), nullable=True, index=True)
    fecha = Column(Date, nullable=False, index=True)
    motivo = Column(String, nullable=False)

class PerfilEmpleado(Base):
    __tablename__ = "perfiles_empleados"

    id = Column(Integer, primary_key=True, index=True)
    user_id = Column(String, unique=True, index=True, nullable=False)  # UUID del usuario en auth_service
    
    nombres = Column(String, nullable=False)
    apellidos = Column(String, nullable=False)
    tipo_documento = Column(String, default="CC")  # CC | CE | PASAPORTE | TI
    numero_documento = Column(String, index=True, nullable=True)  # Obligatorio para la nómina electrónica
    email = Column(String, nullable=True)
    telefono = Column(String, nullable=True)
    cargo = Column(String, nullable=False)
    salario = Column(Float, nullable=False)
    tipo_contrato = Column(String, nullable=False) 
    eps = Column(String, nullable=True)
    arl = Column(String, nullable=True)
    fecha_ingreso = Column(Date, nullable=True)
    fecha_retiro = Column(Date, nullable=True)
    motivo_retiro = Column(String, nullable=True)
    
    tipo_trabajador = Column(String, default="01") # 01 = Dependiente
    subtipo_trabajador = Column(String, default="00") # 00 = No aplica
    municipio = Column(String, default="11001") # Código DANE
    
    id_sucursal = Column(Integer, ForeignKey("sucursales.id"), nullable=True)
    is_active = Column(Boolean, default=True)

    sucursal = relationship("Sucursal", back_populates="empleados")
    pagos = relationship("PagoNomina", back_populates="empleado")

class PagoNomina(Base):
    __tablename__ = "pagos_nomina"

    id = Column(Integer, primary_key=True, index=True)
    empleado_id = Column(Integer, ForeignKey("perfiles_empleados.id"), nullable=False, index=True)
    
    periodo = Column(String, nullable=False, index=True)  # AAAA-MM
    
    salario_base = Column(Float, nullable=False)
    auxilio_transporte = Column(Float, default=0.0)
    aporte_salud = Column(Float, nullable=False)
    aporte_pension = Column(Float, nullable=False)
    
    monto_neto = Column(Float, nullable=False) 
    fecha_pago = Column(DateTime, default=datetime.utcnow)
    
    # --- FACTUS / DIAN ---
    cune = Column(String, nullable=True) 
    numero_comprobante_dian = Column(String, nullable=True)
    estado_dian = Column(String, default="SIN_EMITIR")  # SIN_EMITIR | EMITIDA | ERROR
    error_dian = Column(Text, nullable=True)
    intentos_dian = Column(Integer, default=0)
    
    registrado_finanzas = Column(Boolean, default=False)

    empleado = relationship("PerfilEmpleado", back_populates="pagos")
