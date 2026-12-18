"""Plan de producción: qué hay que preparar cada día y cuántos insumos consume."""
from collections import OrderedDict
from datetime import date, datetime, timedelta, timezone
from typing import Optional

from fastapi import HTTPException
from sqlalchemy.orm import Session

from models.ventas import Pedido
from services import integraciones as integ
from services.ventas_service import BOGOTA

MAX_DIAS = 31

def _inicio_utc(d: date) -> datetime:
    """Inicio del día en hora de Colombia, expresado en UTC sin zona (como se guardan las fechas)."""
    return datetime(d.year, d.month, d.day, tzinfo=BOGOTA).astimezone(timezone.utc).replace(tzinfo=None)

def _lista_productos(acumulado: dict) -> list:
    return sorted(
        [{"presentacion_id": pid, "producto": v["producto"], "cantidad": v["cantidad"]} for pid, v in acumulado.items()],
        key=lambda x: x["producto"],
    )

def plan_de_produccion(db: Session, desde: Optional[date], hasta: Optional[date], id_sucursal: Optional[int]) -> dict:
    """Lo que la cocina tiene pendiente por preparar: pedidos por encargo confirmados (con abono o pagados)
    que todavía no están listos, agrupados por sucursal y día de entrega.

    No entran las ventas de vitrina (ya estaban hechas) ni los pedidos que cocina ya marcó LISTO.
    Los insumos salen de las recetas. Como el inventario se descuenta en el momento del primer pago,
    el stock que se muestra ya tiene restado lo de estos pedidos; si queda en negativo, esa cantidad
    es la que falta comprar."""
    hoy = datetime.now(BOGOTA).date()
    desde = desde or hoy
    hasta = hasta or (desde + timedelta(days=7))
    if hasta < desde:
        raise HTTPException(status_code=400, detail="'hasta' debe ser posterior a 'desde'")
    if (hasta - desde).days > MAX_DIAS:
        raise HTTPException(status_code=400, detail=f"El rango máximo es de {MAX_DIAS} días")

    query = db.query(Pedido).filter(
        Pedido.anulado.isnot(True),
        Pedido.estado_pago.in_(["ABONADO", "PAGADO_TOTAL"]),
        Pedido.estado_logistico != "ENTREGADO",
        Pedido.estado_preparacion != "LISTO",
        Pedido.venta_vitrina.isnot(True),
        Pedido.fecha_entrega_programada >= _inicio_utc(desde),
        Pedido.fecha_entrega_programada < _inicio_utc(hasta + timedelta(days=1)),
    )
    if id_sucursal is not None:
        query = query.filter(Pedido.id_sucursal == id_sucursal)
    pedidos = query.order_by(Pedido.fecha_entrega_programada).all()

    sucursales: "OrderedDict[int, dict]" = OrderedDict()
    for p in pedidos:
        s = sucursales.setdefault(p.id_sucursal, {"dias": OrderedDict(), "totales": {}, "pedidos": 0, "unidades": 0})
        local = p.fecha_entrega_programada.replace(tzinfo=timezone.utc).astimezone(BOGOTA)
        dia = s["dias"].setdefault(local.date().isoformat(), {"pedidos": [], "productos": {}})
        items = []
        for d in p.detalles:
            nombre = d.nombre_producto or f"Presentación {d.presentacion_id}"
            items.append({"presentacion_id": d.presentacion_id, "producto": nombre, "cantidad": d.cantidad})
            for acum in (dia["productos"], s["totales"]):
                acum.setdefault(d.presentacion_id, {"producto": nombre, "cantidad": 0})["cantidad"] += d.cantidad
            s["unidades"] += d.cantidad
        s["pedidos"] += 1
        dia["pedidos"].append({
            "id": p.id, "hora": local.strftime("%H:%M"), "tipo_entrega": p.tipo_entrega, "direccion_entrega": p.direccion_entrega,
            "estado_preparacion": p.estado_preparacion, "saldo_pendiente": p.saldo_pendiente, "notas": p.notas, "items": items,
        })

    resultado = []
    for sid, s in sucursales.items():
        dias = []
        for fecha, dia in s["dias"].items():
            req = integ.requerimientos_de_insumos(sid, [{"presentacion_id": k, "cantidad": v["cantidad"]} for k, v in dia["productos"].items()])
            dias.append({"fecha": fecha, "pedidos": dia["pedidos"], "productos": _lista_productos(dia["productos"]), "insumos": req.get("insumos", [])})
        total = integ.requerimientos_de_insumos(sid, [{"presentacion_id": k, "cantidad": v["cantidad"]} for k, v in s["totales"].items()])
        resultado.append({
            "id_sucursal": sid, "pedidos": s["pedidos"], "unidades": s["unidades"], "dias": dias,
            "productos_totales": _lista_productos(s["totales"]),
            "insumos_totales": total.get("insumos", []),
            "presentaciones_sin_receta": total.get("sin_receta", []),
            "aviso": total.get("error"),
        })
    return {"desde": desde.isoformat(), "hasta": hasta.isoformat(), "sucursales": resultado}
