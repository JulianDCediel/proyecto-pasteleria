"""Vitrina: productos terminados listos para venta inmediata en mostrador.

- PRODUCIR: la pastelera registra lo que hizo. Se descuentan los insumos de la receta y suben las unidades.
- VENTA: el POS ("para hoy") descuenta unidades. No toca insumos (ya se descontaron al producir).
- MERMA: lo que se dañó o no se vendió sale de vitrina y queda registrado.
- DEVOLUCION: si se anula una venta de vitrina, las unidades vuelven.
"""
from typing import Optional

from fastapi import HTTPException
from sqlalchemy.orm import Session

from models.inventario import MovimientoVitrina, Presentacion, Producto, RecetaItem, StockVitrina
from services.inventario_service import _aplicar_movimiento


def _nombre(db: Session, presentacion_id: int) -> str:
    fila = (
        db.query(Producto.nombre, Presentacion.nombre_presentacion)
        .join(Presentacion, Presentacion.producto_id == Producto.id)
        .filter(Presentacion.id == presentacion_id)
        .first()
    )
    return f"{fila[0]} - {fila[1]}" if fila else f"Presentación {presentacion_id}"


def _mover(db: Session, presentacion_id: int, sucursal_id: int, delta: int, tipo: str,
           referencia: Optional[str] = None, usuario_id: Optional[str] = None, nota: Optional[str] = None):
    """Cambia las unidades en vitrina (fila bloqueada) y deja el movimiento. Nunca queda en negativo.
    Devuelve (stock, movimiento)."""
    stock = (
        db.query(StockVitrina)
        .filter(StockVitrina.presentacion_id == presentacion_id, StockVitrina.sucursal_id == sucursal_id)
        .with_for_update()
        .first()
    )
    if not stock:
        stock = StockVitrina(presentacion_id=presentacion_id, sucursal_id=sucursal_id, cantidad=0)
        db.add(stock)
        db.flush()
    if stock.cantidad + delta < 0:
        disponible = stock.cantidad
        nombre = _nombre(db, presentacion_id)
        db.rollback()
        raise HTTPException(status_code=409, detail=f"En vitrina solo hay {disponible} de '{nombre}'")
    stock.cantidad += delta
    mov = MovimientoVitrina(
        presentacion_id=presentacion_id, sucursal_id=sucursal_id, tipo=tipo, cantidad=delta,
        saldo_resultante=stock.cantidad, referencia=referencia, usuario_id=usuario_id, nota=nota,
    )
    db.add(mov)
    return stock, mov


def listar(db: Session, sucursal_id: int, solo_con_stock: bool = False) -> list:
    """Presentaciones activas con sus unidades en vitrina en esa sucursal."""
    stock = {
        s.presentacion_id: s.cantidad
        for s in db.query(StockVitrina).filter(StockVitrina.sucursal_id == sucursal_id).all()
    }
    filas = (
        db.query(Presentacion, Producto)
        .join(Producto, Presentacion.producto_id == Producto.id)
        .filter(Presentacion.activo.isnot(False), Producto.activo.isnot(False))
        .order_by(Producto.nombre, Presentacion.nombre_presentacion)
        .all()
    )
    resultado = []
    for pres, prod in filas:
        cantidad = stock.get(pres.id, 0)
        if solo_con_stock and cantidad <= 0:
            continue
        resultado.append({
            "presentacion_id": pres.id, "producto_id": prod.id, "producto": prod.nombre,
            "presentacion": pres.nombre_presentacion, "precio": pres.precio,
            "sucursal_id": sucursal_id, "cantidad": cantidad,
        })
    return resultado


def producir(db: Session, presentacion_id: int, sucursal_id: int, cantidad: int, usuario_id: str, nota: Optional[str]):
    """Entran unidades a vitrina y se descuentan en ese momento los insumos de la receta."""
    pres = db.query(Presentacion).filter(Presentacion.id == presentacion_id).first()
    if not pres or pres.activo is False:
        raise HTTPException(status_code=404, detail="Presentación no encontrada o inactiva")
    nombre = _nombre(db, presentacion_id)
    stock, mov = _mover(db, presentacion_id, sucursal_id, cantidad, "PRODUCCION", usuario_id=usuario_id, nota=nota)
    db.flush()
    mov_id = mov.id
    for receta in db.query(RecetaItem).filter(RecetaItem.presentacion_id == presentacion_id).all():
        _aplicar_movimiento(
            db, receta.insumo_id, sucursal_id, -(receta.cantidad_requerida * cantidad), "PRODUCCION",
            referencia=f"vitrina:{mov_id}", usuario_id=usuario_id, nota=f"Para vitrina: {nombre} x{cantidad}",
        )
    db.commit()
    return {"presentacion_id": presentacion_id, "sucursal_id": sucursal_id, "cantidad": stock.cantidad}


def merma(db: Session, presentacion_id: int, sucursal_id: int, cantidad: int, usuario_id: str, nota: Optional[str]):
    """Sale de vitrina algo que no se vendió o se dañó. Los insumos no vuelven (ya se usaron)."""
    stock, _ = _mover(db, presentacion_id, sucursal_id, -cantidad, "MERMA", usuario_id=usuario_id, nota=nota)
    db.commit()
    return {"presentacion_id": presentacion_id, "sucursal_id": sucursal_id, "cantidad": stock.cantidad}


def descontar_venta(db: Session, pedido_id: int, sucursal_id: int, items: list):
    """Venta de mostrador. Todo o nada: si falta una unidad de cualquier producto no se descuenta nada.
    Idempotente por pedido (un reintento no descuenta dos veces)."""
    referencia = f"pedido:{pedido_id}"
    ya = db.query(MovimientoVitrina.id).filter(
        MovimientoVitrina.tipo == "VENTA", MovimientoVitrina.referencia == referencia
    ).first()
    if ya:
        return {"ok": True, "ya_descontado": True}
    totales: dict = {}
    for it in items:  # el carrito puede repetir una presentación
        totales[it.presentacion_id] = totales.get(it.presentacion_id, 0) + it.cantidad
    for pid, cant in sorted(totales.items()):  # orden fijo: evita bloqueos cruzados entre dos cajas
        _mover(db, pid, sucursal_id, -cant, "VENTA", referencia=referencia)  # 409 + rollback si falta
    db.commit()
    return {"ok": True, "ya_descontado": False}


def devolver_venta(db: Session, pedido_id: int):
    """Anulación de una venta de vitrina: las unidades vuelven."""
    referencia = f"pedido:{pedido_id}"
    ventas = db.query(MovimientoVitrina).filter(
        MovimientoVitrina.tipo == "VENTA", MovimientoVitrina.referencia == referencia
    ).all()
    if not ventas:
        return {"devueltos": 0}
    ya = db.query(MovimientoVitrina.id).filter(
        MovimientoVitrina.tipo == "DEVOLUCION", MovimientoVitrina.referencia == referencia
    ).first()
    if ya:
        return {"devueltos": 0}
    for mov in ventas:
        _mover(db, mov.presentacion_id, mov.sucursal_id, -mov.cantidad, "DEVOLUCION", referencia=referencia)
    db.commit()
    return {"devueltos": len(ventas)}


def movimientos(db: Session, sucursal_id: Optional[int], limit: int = 50) -> list:
    q = db.query(MovimientoVitrina)
    if sucursal_id is not None:
        q = q.filter(MovimientoVitrina.sucursal_id == sucursal_id)
    filas = q.order_by(MovimientoVitrina.id.desc()).limit(max(1, min(limit, 200))).all()
    return [
        {
            "id": m.id, "presentacion_id": m.presentacion_id, "nombre": _nombre(db, m.presentacion_id),
            "sucursal_id": m.sucursal_id, "tipo": m.tipo, "cantidad": m.cantidad,
            "saldo_resultante": m.saldo_resultante, "referencia": m.referencia,
            "usuario_id": m.usuario_id, "nota": m.nota, "fecha": m.fecha,
        }
        for m in filas
    ]
