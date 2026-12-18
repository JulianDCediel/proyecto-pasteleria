"""Caja del punto de venta: turnos de cada cajero con apertura, ventas del turno y cierre con arqueo."""
from datetime import datetime
from typing import Optional

from fastapi import HTTPException
from sqlalchemy import func
from sqlalchemy.orm import Session

from core.config import settings
from models.ventas import TurnoCaja, HistorialPago, Pedido

def _r(x) -> float:
    return round(float(x or 0.0), 2)

def turno_abierto(db: Session, usuario_id: str) -> Optional[TurnoCaja]:
    return db.query(TurnoCaja).filter(TurnoCaja.usuario_id == str(usuario_id), TurnoCaja.estado == "ABIERTO").first()

def exigir_turno_abierto(db: Session, usuario: dict):
    """Con CAJA_OBLIGATORIA, un VENDEDOR no vende en mostrador sin su caja abierta."""
    if settings.CAJA_OBLIGATORIA and usuario["rol"] == "VENDEDOR" and not turno_abierto(db, usuario["id"]):
        raise HTTPException(status_code=409, detail="Abre tu caja antes de vender (POST /ventas/caja/abrir)")

def abrir_turno(db: Session, usuario: dict, base_inicial: float, id_sucursal: Optional[int], notas: Optional[str]) -> TurnoCaja:
    if turno_abierto(db, usuario["id"]):
        raise HTTPException(status_code=409, detail="Ya tienes una caja abierta. Ciérrala antes de abrir otra.")
    sucursal = usuario.get("id_sucursal") if usuario["rol"] == "VENDEDOR" else id_sucursal
    if sucursal is None:
        raise HTTPException(status_code=400, detail="Indica id_sucursal para abrir la caja")
    turno = TurnoCaja(sucursal_id=int(sucursal), usuario_id=str(usuario["id"]), base_inicial=_r(base_inicial), notas_apertura=notas)
    db.add(turno)
    db.commit()
    db.refresh(turno)
    return turno

def _pagos_del_turno(db: Session, turno_id: int):
    """Pagos del turno de pedidos que siguen vigentes (si el pedido se anuló, se asume que el efectivo se devolvió)."""
    return (db.query(HistorialPago).join(Pedido, Pedido.id == HistorialPago.pedido_id)
            .filter(HistorialPago.turno_id == turno_id, HistorialPago.estado == "APROBADO", Pedido.anulado.isnot(True)))

def resumen_turno(db: Session, turno: TurnoCaja) -> dict:
    filas = (_pagos_del_turno(db, turno.id).with_entities(HistorialPago.metodo_pago, func.count(HistorialPago.id), func.sum(HistorialPago.monto))
             .group_by(HistorialPago.metodo_pago).all())
    # Siempre se muestran los dos medios de pago, aunque alguno no tenga ventas en el turno
    por_metodo = {m: {"metodo_pago": m, "pagos": 0, "total": 0.0} for m in ("EFECTIVO", "TRANSFERENCIA")}
    for m, n, t in filas:
        por_metodo[m] = {"metodo_pago": m, "pagos": n, "total": _r(t)}
    por_metodo = list(por_metodo.values())
    efectivo = sum(x["total"] for x in por_metodo if x["metodo_pago"] == "EFECTIVO")
    return {
        "turno": turno,
        "ventas_totales": _r(sum(x["total"] for x in por_metodo)),
        "por_metodo_pago": por_metodo,
        "efectivo_recibido": _r(efectivo),
        "efectivo_esperado_hasta_ahora": _r(turno.base_inicial + efectivo),
    }

def cerrar_turno(db: Session, usuario: dict, efectivo_contado: float, notas: Optional[str]) -> dict:
    turno = turno_abierto(db, usuario["id"])
    if not turno:
        raise HTTPException(status_code=404, detail="No tienes una caja abierta")
    resumen = resumen_turno(db, turno)
    turno.efectivo_esperado = resumen["efectivo_esperado_hasta_ahora"]
    turno.efectivo_contado = _r(efectivo_contado)
    turno.diferencia = _r(efectivo_contado - turno.efectivo_esperado)
    turno.notas_cierre = notas
    turno.cerrado_en = datetime.utcnow()
    turno.estado = "CERRADO"
    db.commit()
    db.refresh(turno)
    resumen["turno"] = turno
    return resumen

def listar_turnos(db: Session, sucursal_id: Optional[int] = None, usuario_id: Optional[str] = None, estado: Optional[str] = None,
                  desde: Optional[datetime] = None, hasta: Optional[datetime] = None, skip: int = 0, limit: int = 50):
    query = db.query(TurnoCaja)
    if sucursal_id is not None:
        query = query.filter(TurnoCaja.sucursal_id == sucursal_id)
    if usuario_id:
        query = query.filter(TurnoCaja.usuario_id == usuario_id)
    if estado:
        query = query.filter(TurnoCaja.estado == estado.upper())
    if desde:
        query = query.filter(TurnoCaja.abierto_en >= desde)
    if hasta:
        query = query.filter(TurnoCaja.abierto_en <= hasta)
    return query.order_by(TurnoCaja.id.desc()).offset(max(skip, 0)).limit(max(1, min(limit, 200))).all()

def obtener_turno(db: Session, turno_id: int) -> TurnoCaja:
    turno = db.query(TurnoCaja).filter(TurnoCaja.id == turno_id).first()
    if not turno:
        raise HTTPException(status_code=404, detail="Turno no encontrado")
    return turno
