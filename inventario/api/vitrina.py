from typing import List, Optional
from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.orm import Session

from api.routes import _sucursal_permitida
from core.security import requerir_clave_interna, requerir_rol
from db.session import get_db
from schemas.vitrina import (
    DevolucionVitrina, FilaVitrina, MovimientoVitrinaCreate, MovimientoVitrinaResponse, VentaVitrina,
)
from services import vitrina_service

router = APIRouter()

VEN = ["CEO", "GERENTE", "VENDEDOR", "PASTELERA"]      # Ven la vitrina
PRODUCEN = ["CEO", "GERENTE", "PASTELERA"]             # Cargan producción a vitrina
REGISTRAN_MERMA = ["CEO", "GERENTE", "PASTELERA", "VENDEDOR"]


def _sucursal(usuario: dict, pedida: Optional[int]) -> int:
    sucursal = _sucursal_permitida(usuario, pedida)
    if sucursal is None:
        raise HTTPException(status_code=400, detail="Indica la sucursal")
    return sucursal


@router.get("/vitrina", response_model=List[FilaVitrina])
def ver_vitrina(sucursal_id: Optional[int] = None, solo_con_stock: bool = False,
                db: Session = Depends(get_db), usuario: dict = Depends(requerir_rol(VEN))):
    """Unidades listas para vender en mostrador. Vendedor y pastelera ven solo su sucursal."""
    return vitrina_service.listar(db, _sucursal(usuario, sucursal_id), solo_con_stock)


@router.post("/vitrina/producir")
def producir(datos: MovimientoVitrinaCreate, db: Session = Depends(get_db),
             usuario: dict = Depends(requerir_rol(PRODUCEN))):
    """Entran unidades a vitrina; se descuentan los insumos de la receta."""
    sucursal = _sucursal(usuario, datos.sucursal_id)
    return vitrina_service.producir(db, datos.presentacion_id, sucursal, datos.cantidad, usuario["id"], datos.nota)


@router.post("/vitrina/merma")
def registrar_merma(datos: MovimientoVitrinaCreate, db: Session = Depends(get_db),
                    usuario: dict = Depends(requerir_rol(REGISTRAN_MERMA))):
    """Salen unidades por daño o vencimiento."""
    sucursal = _sucursal(usuario, datos.sucursal_id)
    return vitrina_service.merma(db, datos.presentacion_id, sucursal, datos.cantidad, usuario["id"], datos.nota)


@router.get("/vitrina/movimientos", response_model=List[MovimientoVitrinaResponse])
def movimientos(sucursal_id: Optional[int] = None, limit: int = 50,
                db: Session = Depends(get_db), usuario: dict = Depends(requerir_rol(VEN))):
    return vitrina_service.movimientos(db, _sucursal_permitida(usuario, sucursal_id), limit)


# ------------------------------- uso interno (ventas). El gateway nunca expone rutas /internal.
@router.post("/internal/vitrina/descontar")
def descontar(datos: VentaVitrina, db: Session = Depends(get_db), _=Depends(requerir_clave_interna)):
    return vitrina_service.descontar_venta(db, datos.pedido_id, datos.sucursal_id, datos.items)


@router.post("/internal/vitrina/devolver")
def devolver(datos: DevolucionVitrina, db: Session = Depends(get_db), _=Depends(requerir_clave_interna)):
    return vitrina_service.devolver_venta(db, datos.pedido_id)
