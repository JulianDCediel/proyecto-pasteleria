from datetime import datetime
from typing import List, Optional
from fastapi import APIRouter, Depends
from fastapi.responses import Response
from sqlalchemy.orm import Session
from db.session import get_db
from schemas.finanzas import (
    TransaccionCreate, TransaccionResponse, ResumenFinanciero, MovimientoManual, ReversoCreate, ReversoPorClave,
    FilaCategoria, FilaPeriodo, FilaSucursal,
)
from services import finanzas_service as svc
from core.security import requerir_rol, requerir_clave_interna

router = APIRouter()

CONTABLE = ["CEO", "CONTADOR"]

# --- Ruta interna (servicio a servicio): exige X-Internal-Key ---
@router.post("/registrar", response_model=TransaccionResponse)
def ruta_registrar_transaccion(
    datos: TransaccionCreate, db: Session = Depends(get_db), _: None = Depends(requerir_clave_interna)
):
    """Idempotente: reenviar la misma clave_idempotencia no duplica el movimiento."""
    return svc.registrar_transaccion(db, datos)

@router.post("/reversar-por-clave")
def reversar_por_clave(datos: ReversoPorClave, db: Session = Depends(get_db), _: None = Depends(requerir_clave_interna)):
    """Ruta interna: anula el movimiento registrado con esa clave de idempotencia (idempotente)."""
    return svc.reversar_por_clave(db, datos.clave_idempotencia, datos.motivo)

# --- Movimientos manuales y reversos ---
@router.post("/movimientos", response_model=TransaccionResponse)
def registrar_movimiento_manual(
    datos: MovimientoManual, db: Session = Depends(get_db), usuario: dict = Depends(requerir_rol(CONTABLE))
):
    """Gastos o ingresos que no vienen de una venta (arriendo, servicios, impuestos...)."""
    return svc.registrar_manual(db, datos, usuario["id"])

@router.post("/movimientos/{movimiento_id}/reversar", response_model=TransaccionResponse)
def reversar_movimiento(
    movimiento_id: int, datos: ReversoCreate,
    db: Session = Depends(get_db), usuario: dict = Depends(requerir_rol(["CEO"]))
):
    """Anula un movimiento sin borrarlo: queda el original y su contra-asiento, ambos fuera de los reportes."""
    return svc.reversar_movimiento(db, movimiento_id, datos.motivo, usuario["id"])

# --- Consultas ---
@router.get("/historial", response_model=List[TransaccionResponse])
def ruta_obtener_historial(
    tipo: Optional[str] = None, categoria: Optional[str] = None, sucursal_id: Optional[int] = None,
    desde: Optional[datetime] = None, hasta: Optional[datetime] = None, referencia_id: Optional[str] = None,
    incluir_anuladas: bool = False, skip: int = 0, limit: int = 100,
    db: Session = Depends(get_db), _: dict = Depends(requerir_rol(CONTABLE))
):
    return svc.obtener_historial(
        db, skip=skip, limit=limit, tipo=tipo, categoria=categoria, sucursal_id=sucursal_id,
        desde=desde, hasta=hasta, referencia_id=referencia_id, incluir_anuladas=incluir_anuladas,
    )

@router.get("/movimientos/{movimiento_id}", response_model=TransaccionResponse)
def ruta_obtener_movimiento(movimiento_id: int, db: Session = Depends(get_db), _: dict = Depends(requerir_rol(CONTABLE))):
    return svc.obtener_movimiento(db, movimiento_id)

@router.get("/resumen", response_model=ResumenFinanciero)
def ruta_obtener_resumen(
    sucursal_id: Optional[int] = None, desde: Optional[datetime] = None, hasta: Optional[datetime] = None,
    db: Session = Depends(get_db), _: dict = Depends(requerir_rol(CONTABLE))
):
    return svc.obtener_resumen(db, sucursal_id=sucursal_id, desde=desde, hasta=hasta)

# --- Reportes ---
@router.get("/reportes/por-categoria", response_model=List[FilaCategoria])
def reporte_por_categoria(
    tipo: Optional[str] = None, sucursal_id: Optional[int] = None,
    desde: Optional[datetime] = None, hasta: Optional[datetime] = None,
    db: Session = Depends(get_db), _: dict = Depends(requerir_rol(CONTABLE))
):
    return svc.reporte_por_categoria(db, tipo=tipo, sucursal_id=sucursal_id, desde=desde, hasta=hasta)

@router.get("/reportes/flujo-mensual", response_model=List[FilaPeriodo])
def reporte_flujo_mensual(
    anio: Optional[int] = None, sucursal_id: Optional[int] = None,
    db: Session = Depends(get_db), _: dict = Depends(requerir_rol(CONTABLE))
):
    return svc.reporte_flujo_mensual(db, anio=anio, sucursal_id=sucursal_id)

@router.get("/reportes/por-sucursal", response_model=List[FilaSucursal])
def reporte_por_sucursal(
    desde: Optional[datetime] = None, hasta: Optional[datetime] = None,
    db: Session = Depends(get_db), _: dict = Depends(requerir_rol(CONTABLE))
):
    return svc.reporte_por_sucursal(db, desde=desde, hasta=hasta)

@router.get("/exportar.csv")
def exportar_csv(
    tipo: Optional[str] = None, categoria: Optional[str] = None, sucursal_id: Optional[int] = None,
    desde: Optional[datetime] = None, hasta: Optional[datetime] = None, incluir_anuladas: bool = False,
    db: Session = Depends(get_db), _: dict = Depends(requerir_rol(CONTABLE))
):
    contenido = svc.exportar_csv(db, tipo=tipo, categoria=categoria, sucursal_id=sucursal_id,
                                 desde=desde, hasta=hasta, incluir_anuladas=incluir_anuladas)
    return Response(content=contenido, media_type="text/csv",
                    headers={"Content-Disposition": "attachment; filename=movimientos.csv"})
