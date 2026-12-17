from datetime import datetime
from sqlalchemy import Column, String, Integer, Float, ForeignKey, Boolean, DateTime, Text, Index
from sqlalchemy.orm import relationship
from db.session import Base

class Insumo(Base):
    __tablename__ = "insumos"
    
    id = Column(Integer, primary_key=True, index=True)
    nombre = Column(String, nullable=False)
    unidad_medida = Column(String, nullable=False) 
    stock_minimo = Column(Float, default=0.0)  # Debajo de este nivel se genera alerta
    activo = Column(Boolean, default=True)
    
    stocks = relationship("StockInsumo", back_populates="insumo", cascade="all, delete-orphan")

# Inventario de cada insumo en cada sucursal
class StockInsumo(Base):
    __tablename__ = "stock_insumos"
    
    id = Column(Integer, primary_key=True, index=True)
    insumo_id = Column(Integer, ForeignKey("insumos.id"), nullable=False)
    sucursal_id = Column(Integer, nullable=False, index=True) 
    cantidad = Column(Float, default=0.0)
    
    insumo = relationship("Insumo", back_populates="stocks")

class MovimientoInventario(Base):
    """Kardex: cada cambio de stock queda registrado con su saldo resultante."""
    __tablename__ = "movimientos_inventario"

    id = Column(Integer, primary_key=True, index=True)
    insumo_id = Column(Integer, ForeignKey("insumos.id"), nullable=False, index=True)
    sucursal_id = Column(Integer, nullable=False, index=True)
    tipo = Column(String, nullable=False, index=True)  # COMPRA | VENTA | DEVOLUCION | AJUSTE
    cantidad = Column(Float, nullable=False)  # Con signo: positivo entra, negativo sale
    saldo_resultante = Column(Float, nullable=False)
    referencia = Column(String, index=True, nullable=True)  # Ej: "pedido:15"
    usuario_id = Column(String, nullable=True)
    nota = Column(Text, nullable=True)
    fecha = Column(DateTime, default=datetime.utcnow, index=True)

    insumo = relationship("Insumo")

class Producto(Base):
    __tablename__ = "productos"
    
    id = Column(Integer, primary_key=True, index=True)
    nombre = Column(String, nullable=False) 
    descripcion = Column(String, nullable=True)
    categoria = Column(String, index=True, nullable=True)
    activo = Column(Boolean, default=True)
    
    imagenes = relationship("ImagenProducto", back_populates="producto", cascade="all, delete-orphan")
    presentaciones = relationship("Presentacion", back_populates="producto", cascade="all, delete-orphan")

class ImagenProducto(Base):
    __tablename__ = "imagenes_producto"
    
    id = Column(Integer, primary_key=True, index=True)
    producto_id = Column(Integer, ForeignKey("productos.id"), nullable=False)
    url = Column(String, nullable=False)
    
    producto = relationship("Producto", back_populates="imagenes")

class Presentacion(Base):
    __tablename__ = "presentaciones"
    
    id = Column(Integer, primary_key=True, index=True)
    producto_id = Column(Integer, ForeignKey("productos.id"), nullable=False)
    nombre_presentacion = Column(String, nullable=False) 
    precio = Column(Float, nullable=False)  # Precio final al público
    iva_porcentaje = Column(Float, default=0.0)  # 0, 5 o 19. El precio ya incluye el IVA; la factura lo discrimina
    activo = Column(Boolean, default=True)
    
    producto = relationship("Producto", back_populates="presentaciones")
    recetas = relationship("RecetaItem", back_populates="presentacion", cascade="all, delete-orphan")

class RecetaItem(Base):
    __tablename__ = "recetas_items"
    
    id = Column(Integer, primary_key=True, index=True)
    presentacion_id = Column(Integer, ForeignKey("presentaciones.id"), nullable=False)
    insumo_id = Column(Integer, ForeignKey("insumos.id"), nullable=False)
    
    cantidad_requerida = Column(Float, nullable=False) 

    presentacion = relationship("Presentacion", back_populates="recetas")
    insumo = relationship("Insumo")


# ------------------------------------------------------------------ VITRINA
# Productos terminados listos para vender en mostrador (porciones, postres, tortas ya hechas).
# Van aparte del stock de insumos: los insumos se descuentan al PRODUCIR para vitrina, no al venderlo.
class StockVitrina(Base):
    __tablename__ = "stock_vitrina"

    id = Column(Integer, primary_key=True, index=True)
    presentacion_id = Column(Integer, ForeignKey("presentaciones.id"), nullable=False, index=True)
    sucursal_id = Column(Integer, nullable=False, index=True)
    cantidad = Column(Integer, default=0, nullable=False)

    __table_args__ = (Index("ux_stock_vitrina", "presentacion_id", "sucursal_id", unique=True),)


class MovimientoVitrina(Base):
    """Kardex de vitrina: PRODUCCION (entra), VENTA (sale), DEVOLUCION (vuelve), MERMA (se pierde)."""
    __tablename__ = "movimientos_vitrina"

    id = Column(Integer, primary_key=True, index=True)
    presentacion_id = Column(Integer, ForeignKey("presentaciones.id"), nullable=False, index=True)
    sucursal_id = Column(Integer, nullable=False, index=True)
    tipo = Column(String, nullable=False, index=True)
    cantidad = Column(Integer, nullable=False)  # Con signo
    saldo_resultante = Column(Integer, nullable=False)
    referencia = Column(String, index=True, nullable=True)  # "pedido:15"
    usuario_id = Column(String, nullable=True)
    nota = Column(Text, nullable=True)
    fecha = Column(DateTime, default=datetime.utcnow, index=True)
