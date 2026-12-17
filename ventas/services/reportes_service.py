from typing import Optional
from sqlalchemy import func, cast, Date
from sqlalchemy.orm import Session
from models.ventas import Pedido, DetallePedido, HistorialPago

def _r(x) -> float:
    return round(float(x or 0.0), 2)

def _pedidos_validos(db: Session, query, desde, hasta, id_sucursal):
    query = query.filter(Pedido.anulado.isnot(True))
    if desde:
        query = query.filter(Pedido.fecha_creacion >= desde)
    if hasta:
        query = query.filter(Pedido.fecha_creacion <= hasta)
    if id_sucursal is not None:
        query = query.filter(Pedido.id_sucursal == id_sucursal)
    return query

def resumen_ventas(db: Session, desde=None, hasta=None, id_sucursal: Optional[int] = None) -> dict:
    """Totales del periodo: vendido, cobrado, por cobrar, ticket promedio y desglose por origen y medio de pago."""
    base = _pedidos_validos(db, db.query(Pedido), desde, hasta, id_sucursal)
    pedidos = base.filter(Pedido.estado_pago.in_(["ABONADO", "PAGADO_TOTAL"]))

    total_pedidos = pedidos.count()
    vendido = _r(pedidos.with_entities(func.sum(Pedido.total_a_pagar)).scalar())
    cobrado = _r(pedidos.with_entities(func.sum(Pedido.total_abonado)).scalar())
    por_cobrar = _r(pedidos.with_entities(func.sum(Pedido.saldo_pendiente)).scalar())

    por_origen = [
        {"origen": o, "pedidos": n, "vendido": _r(v)}
        for o, n, v in pedidos.with_entities(Pedido.origen, func.count(Pedido.id), func.sum(Pedido.total_a_pagar)).group_by(Pedido.origen).all()
    ]
    ids = pedidos.with_entities(Pedido.id).subquery()
    por_metodo = [
        {"metodo_pago": m, "pagos": n, "total": _r(v)}
        for m, n, v in db.query(HistorialPago.metodo_pago, func.count(HistorialPago.id), func.sum(HistorialPago.monto))
        .filter(HistorialPago.estado == "APROBADO", HistorialPago.pedido_id.in_(db.query(ids.c.id)))
        .group_by(HistorialPago.metodo_pago).all()
    ]
    anulados = _pedidos_validos(db, db.query(Pedido), desde, hasta, id_sucursal)  # solo para reutilizar filtros
    n_anulados = db.query(Pedido).filter(Pedido.anulado.is_(True))
    if desde:
        n_anulados = n_anulados.filter(Pedido.fecha_creacion >= desde)
    if hasta:
        n_anulados = n_anulados.filter(Pedido.fecha_creacion <= hasta)
    if id_sucursal is not None:
        n_anulados = n_anulados.filter(Pedido.id_sucursal == id_sucursal)
    pendientes_pago = base.filter(Pedido.estado_pago.in_(["PENDIENTE", "PENDIENTE_PAGO_QR"])).count()

    return {
        "pedidos": total_pedidos,
        "vendido": vendido,
        "cobrado": cobrado,
        "por_cobrar": por_cobrar,
        "ticket_promedio": _r(vendido / total_pedidos) if total_pedidos else 0.0,
        "por_origen": por_origen,
        "por_metodo_pago": por_metodo,
        "pedidos_sin_pago": pendientes_pago,
        "pedidos_anulados": n_anulados.count(),
    }

def top_productos(db: Session, desde=None, hasta=None, id_sucursal: Optional[int] = None, limite: int = 10) -> list:
    q = (
        db.query(DetallePedido.presentacion_id, func.max(DetallePedido.nombre_producto),
                 func.sum(DetallePedido.cantidad), func.sum(DetallePedido.subtotal))
        .join(Pedido, Pedido.id == DetallePedido.pedido_id)
        .filter(Pedido.estado_pago.in_(["ABONADO", "PAGADO_TOTAL"]))
    )
    q = _pedidos_validos(db, q, desde, hasta, id_sucursal)
    filas = q.group_by(DetallePedido.presentacion_id).order_by(func.sum(DetallePedido.cantidad).desc()).limit(max(1, min(limite, 50))).all()
    return [{"presentacion_id": p, "producto": n, "unidades": int(u or 0), "ingresos": _r(i)} for p, n, u, i in filas]

def ventas_por_dia(db: Session, desde=None, hasta=None, id_sucursal: Optional[int] = None) -> list:
    dia = cast(Pedido.fecha_creacion, Date)
    q = db.query(dia, func.count(Pedido.id), func.sum(Pedido.total_a_pagar)).filter(Pedido.estado_pago.in_(["ABONADO", "PAGADO_TOTAL"]))
    q = _pedidos_validos(db, q, desde, hasta, id_sucursal)
    return [{"fecha": str(d), "pedidos": n, "vendido": _r(v)} for d, n, v in q.group_by(dia).order_by(dia).all()]
