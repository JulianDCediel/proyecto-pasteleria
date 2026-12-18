"""Tareas automáticas periódicas: expirar pedidos web sin pago y recordar la entrega el día antes."""
import logging
from datetime import datetime, timedelta, timezone

from sqlalchemy.orm import Session

from core.config import settings
from models.ventas import Pedido
from services import ventas_service
from services.ventas_service import BOGOTA

logger = logging.getLogger("ventas.mantenimiento")

def expirar_pedidos_sin_pago(db: Session) -> int:
    """Anula pedidos web que llevan demasiado tiempo sin recibir ningún pago, para no llenar la cola."""
    horas = settings.EXPIRAR_PEDIDOS_SIN_PAGO_HORAS
    if horas <= 0:
        return 0
    limite = datetime.utcnow() - timedelta(hours=horas)
    vencidos = db.query(Pedido).filter(
        Pedido.origen == "ECOMMERCE", Pedido.estado_pago.in_(["PENDIENTE", "PENDIENTE_PAGO_QR"]),
        Pedido.total_abonado == 0, Pedido.anulado.isnot(True), Pedido.fecha_creacion < limite,
    ).order_by(Pedido.id).limit(50).all()
    n = 0
    for p in vencidos:
        try:
            ventas_service.anular_pedido(db, p.id, f"Expirado: sin pago después de {horas} horas", "sistema")
            n += 1
        except Exception as e:
            db.rollback()
            logger.warning("No se pudo expirar el pedido %s: %s", p.id, e)
    return n

def revisar_pagos_en_linea(db: Session) -> int:
    """Cada minuto: pregunta a Factus Pay por los cobros pendientes. Devuelve cuántos pagos se confirmaron."""
    from services import integraciones as integ
    if not integ.factus_pay_activo():
        return 0
    pendientes = db.query(Pedido.id).filter(
        Pedido.anulado.isnot(True), Pedido.pago_pendiente_monto > 0,
    ).order_by(Pedido.id).limit(30).all()
    confirmados = 0
    for (pid,) in pendientes:
        try:
            antes = db.query(Pedido.total_abonado).filter(Pedido.id == pid).scalar() or 0
            pedido = ventas_service.verificar_pago_en_linea(db, pid)
            if (pedido.total_abonado or 0) > antes:
                confirmados += 1
        except Exception as e:
            db.rollback()
            logger.warning("No se pudo revisar el pago en línea del pedido %s: %s", pid, e)
    return confirmados

def enviar_recordatorios(db: Session) -> int:
    """El día antes de la entrega, WhatsApp al cliente. Si no tiene teléfono se marca para no insistir cada minuto."""
    if not settings.RECORDATORIO_ACTIVO:
        return 0
    manana = (datetime.now(BOGOTA) + timedelta(days=1)).date()
    inicio = datetime(manana.year, manana.month, manana.day, tzinfo=BOGOTA).astimezone(timezone.utc).replace(tzinfo=None)
    pedidos = db.query(Pedido).filter(
        Pedido.anulado.isnot(True), Pedido.estado_pago.in_(["ABONADO", "PAGADO_TOTAL"]),
        Pedido.estado_logistico != "ENTREGADO", Pedido.recordatorio_enviado.isnot(True),
        Pedido.fecha_entrega_programada >= inicio, Pedido.fecha_entrega_programada < inicio + timedelta(days=1),
    ).order_by(Pedido.id).limit(50).all()
    n = 0
    for p in pedidos:
        resultado = ventas_service.avisar_cliente(p, "RECORDATORIO")
        if resultado in ("enviado", "sin_telefono"):
            p.recordatorio_enviado = True
            n += 1
    db.commit()
    return n
