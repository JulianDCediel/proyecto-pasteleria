import csv
import io
from datetime import datetime
from typing import Optional
from sqlalchemy import func, case
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session
from fastapi import HTTPException
from models.finanzas import TransaccionFinanciera as T
from schemas.finanzas import (
    TransaccionCreate, MovimientoManual, ResumenFinanciero, FilaCategoria, FilaPeriodo, FilaSucursal
)

LIMITE_MAXIMO = 500

def _redondear(x) -> float:
    return round(float(x or 0.0), 2)

def _aplicar_filtros(query, tipo=None, categoria=None, sucursal_id=None, desde=None, hasta=None,
                     referencia_id=None, incluir_anuladas=False):
    if not incluir_anuladas:
        query = query.filter(T.anulada.isnot(True))
    if tipo:
        query = query.filter(T.tipo == tipo.upper())
    if categoria:
        query = query.filter(T.categoria == categoria.upper())
    if sucursal_id is not None:
        query = query.filter(T.sucursal_id == sucursal_id)
    if desde:
        query = query.filter(T.fecha >= desde)
    if hasta:
        query = query.filter(T.fecha <= hasta)
    if referencia_id:
        query = query.filter(T.referencia_id == referencia_id)
    return query

# ------------------------------------------------------------------ REGISTRO
def registrar_transaccion(db: Session, datos: TransaccionCreate):
    """Idempotente: si llega dos veces la misma clave_idempotencia, devuelve el movimiento ya guardado."""
    if datos.clave_idempotencia:
        existente = db.query(T).filter(T.clave_idempotencia == datos.clave_idempotencia).first()
        if existente:
            return existente
    valores = datos.model_dump()
    valores["categoria"] = valores["categoria"].upper()
    nueva = T(**valores)
    db.add(nueva)
    try:
        db.commit()
    except IntegrityError:
        # Otra petición con la misma clave se adelantó
        db.rollback()
        existente = db.query(T).filter(T.clave_idempotencia == datos.clave_idempotencia).first()
        if existente:
            return existente
        raise
    db.refresh(nueva)
    return nueva

def registrar_manual(db: Session, datos: MovimientoManual, usuario_id: str):
    valores = datos.model_dump(exclude={"fecha"})
    valores["categoria"] = valores["categoria"].upper()
    nueva = T(**valores, usuario_id=usuario_id, fecha=datos.fecha or datetime.utcnow())
    db.add(nueva)
    db.commit()
    db.refresh(nueva)
    return nueva

def reversar_por_clave(db: Session, clave_idempotencia: str, motivo: str):
    """Reverso solicitado por otro servicio (ej. ventas al anular un pedido). Idempotente."""
    original = db.query(T).filter(T.clave_idempotencia == clave_idempotencia).first()
    if not original:
        return {"status": "sin_movimiento", "message": "No había un movimiento con esa clave"}
    if original.anulada:
        return {"status": "ya_anulado", "movimiento_id": original.id}
    contra = reversar_movimiento(db, original.id, motivo, usuario_id="sistema")
    return {"status": "reversado", "movimiento_id": original.id, "contra_asiento_id": contra.id}

def reversar_movimiento(db: Session, movimiento_id: int, motivo: str, usuario_id: str):
    """No se borra nada: el original y su contra-asiento quedan anulados y visibles para auditoría."""
    original = db.query(T).filter(T.id == movimiento_id).first()
    if not original:
        raise HTTPException(status_code=404, detail="Movimiento no encontrado")
    if original.anulada:
        raise HTTPException(status_code=400, detail="El movimiento ya está anulado")
    contra = T(
        tipo="EGRESO" if original.tipo == "INGRESO" else "INGRESO",
        categoria=original.categoria, monto=original.monto, fecha=datetime.utcnow(),
        descripcion=f"Reverso del movimiento #{original.id}: {motivo}",
        referencia_id=original.referencia_id, sucursal_id=original.sucursal_id,
        metodo_pago=original.metodo_pago, usuario_id=usuario_id,
        anulada=True, reversa_de=original.id, motivo_anulacion=motivo,
    )
    original.anulada = True
    original.motivo_anulacion = motivo
    db.add(contra)
    db.commit()
    db.refresh(contra)
    return contra

# ---------------------------------------------------------------- CONSULTAS
def obtener_historial(db: Session, skip: int = 0, limit: int = 100, **filtros):
    query = _aplicar_filtros(db.query(T), **filtros)
    return query.order_by(T.fecha.desc(), T.id.desc()).offset(max(skip, 0)).limit(max(1, min(limit, LIMITE_MAXIMO))).all()

def obtener_movimiento(db: Session, movimiento_id: int):
    mov = db.query(T).filter(T.id == movimiento_id).first()
    if not mov:
        raise HTTPException(status_code=404, detail="Movimiento no encontrado")
    return mov

def obtener_resumen(db: Session, **filtros):
    q = _aplicar_filtros(db.query(
        func.coalesce(func.sum(case((T.tipo == "INGRESO", T.monto), else_=0.0)), 0.0),
        func.coalesce(func.sum(case((T.tipo == "EGRESO", T.monto), else_=0.0)), 0.0),
    ), **filtros)
    ingresos, egresos = q.one()
    return ResumenFinanciero(
        total_ingresos=_redondear(ingresos), total_egresos=_redondear(egresos),
        balance_neto=_redondear(ingresos - egresos),
    )

def reporte_por_categoria(db: Session, **filtros):
    q = _aplicar_filtros(db.query(T.tipo, T.categoria, func.sum(T.monto), func.count(T.id)), **filtros)
    filas = q.group_by(T.tipo, T.categoria).order_by(T.tipo, func.sum(T.monto).desc()).all()
    return [FilaCategoria(tipo=t, categoria=c, total=_redondear(s), movimientos=n) for t, c, s, n in filas]

def reporte_flujo_mensual(db: Session, anio: Optional[int] = None, sucursal_id: Optional[int] = None):
    anio = anio or datetime.utcnow().year
    mes = func.to_char(func.date_trunc("month", T.fecha), "YYYY-MM")
    q = db.query(
        mes,
        func.coalesce(func.sum(case((T.tipo == "INGRESO", T.monto), else_=0.0)), 0.0),
        func.coalesce(func.sum(case((T.tipo == "EGRESO", T.monto), else_=0.0)), 0.0),
    ).filter(T.anulada.isnot(True), func.extract("year", T.fecha) == anio)
    if sucursal_id is not None:
        q = q.filter(T.sucursal_id == sucursal_id)
    filas = q.group_by(mes).order_by(mes).all()
    return [FilaPeriodo(periodo=p, ingresos=_redondear(i), egresos=_redondear(e), balance=_redondear(i - e)) for p, i, e in filas]

def reporte_por_sucursal(db: Session, desde=None, hasta=None):
    q = _aplicar_filtros(db.query(
        T.sucursal_id,
        func.coalesce(func.sum(case((T.tipo == "INGRESO", T.monto), else_=0.0)), 0.0),
        func.coalesce(func.sum(case((T.tipo == "EGRESO", T.monto), else_=0.0)), 0.0),
    ), desde=desde, hasta=hasta)
    filas = q.group_by(T.sucursal_id).order_by(T.sucursal_id).all()
    return [FilaSucursal(sucursal_id=s, ingresos=_redondear(i), egresos=_redondear(e), balance=_redondear(i - e)) for s, i, e in filas]

def exportar_csv(db: Session, **filtros) -> str:
    filas = _aplicar_filtros(db.query(T), **filtros).order_by(T.fecha, T.id).limit(50000).all()
    salida = io.StringIO()
    escritor = csv.writer(salida)
    escritor.writerow(["id", "fecha", "tipo", "categoria", "monto", "sucursal_id", "metodo_pago", "referencia_id", "descripcion", "anulada"])
    for m in filas:
        escritor.writerow([m.id, m.fecha.isoformat(), m.tipo, m.categoria, m.monto, m.sucursal_id or "",
                           m.metodo_pago or "", m.referencia_id or "", m.descripcion or "", bool(m.anulada)])
    return salida.getvalue()
