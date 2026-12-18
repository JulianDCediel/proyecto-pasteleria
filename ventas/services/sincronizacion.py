"""Reintento de lo que quedó pendiente con otros servicios.

Cuando inventario, finanzas, clientes o Factus no responden en el momento de la venta, el pedido se guarda igual
y queda marcado como pendiente. Este módulo lo termina de procesar, de forma segura: todas las operaciones
destino son idempotentes (inventario por pedido_id, finanzas por clave de pago, Factus por código de referencia).
"""
import json
import logging
import threading
from typing import Optional

from sqlalchemy import and_, or_, exists
from sqlalchemy.orm import Session

from core.config import settings
from db.session import SessionLocal
from models.ventas import Pedido, HistorialPago
from services import integraciones as integ

logger = logging.getLogger("ventas.sincronizacion")

def aplicar_resultado_factura(pedido: Pedido, resultado: dict):
    """Guarda en el pedido todo lo que devolvió Factus (o el error)."""
    if resultado.get("ok"):
        pedido.cufe = resultado.get("cufe")
        pedido.numero_factura_dian = resultado.get("number")
        pedido.qr_factus = resultado.get("qr")
        pedido.factura_url = resultado.get("public_url")
        pedido.factura_estado = "EMITIDA"
        pedido.factura_error = None
        pedido.factura_respuesta = json.dumps(resultado.get("raw"), ensure_ascii=False)
    else:
        pedido.factura_estado = "ERROR"
        pedido.factura_error = resultado.get("error")
        if resultado.get("raw") is not None:
            pedido.factura_respuesta = json.dumps(resultado["raw"], ensure_ascii=False)

def facturar(pedido: Pedido):
    pedido.factura_intentos = (pedido.factura_intentos or 0) + 1
    aplicar_resultado_factura(pedido, integ.emitir_factura(pedido))

def sincronizar_pedido(db: Session, pedido: Pedido):
    """Completa todo lo pendiente de un pedido. Cada paso es independiente: uno que falle no frena a los demás."""
    if pedido.anulado:
        if pedido.inventario_descontado and integ.devolver_inventario(pedido.id):
            pedido.inventario_descontado = False
        for pago in pedido.pagos:
            if pago.finanzas_reversado:
                continue
            if not pago.finanzas_registrado:
                pago.finanzas_reversado = True  # Nunca llegó a finanzas: no hay nada que reversar
            elif integ.reversar_ingreso(pago.id, f"Pedido #{pedido.id} anulado"):
                pago.finanzas_reversado = True
        if (pedido.puntos_acreditados or 0) > 0 and integ.revertir_puntos(pedido.id):
            pedido.puntos_acreditados = 0
        db.commit()
        return

    if pedido.estado_pago in ("ABONADO", "PAGADO_TOTAL") and not pedido.inventario_descontado:
        if integ.descontar_inventario(pedido):
            pedido.inventario_descontado = True

    for pago in pedido.pagos:
        if pago.estado == "APROBADO" and not pago.finanzas_registrado:
            if integ.registrar_ingreso(pedido, pago):
                pago.finanzas_registrado = True

    if pedido.estado_pago == "PAGADO_TOTAL":
        if pedido.requiere_factura is not False and not pedido.cufe and (pedido.factura_intentos or 0) < settings.FACTURA_MAX_INTENTOS:
            facturar(pedido)
        # Con la factura ya emitida, se envía al correo del cliente (una sola vez).
        if pedido.cufe and not pedido.factura_correo_enviado:
            if integ.enviar_factura_por_correo(pedido):
                pedido.factura_correo_enviado = True
        if not pedido.puntos_procesados:
            puntos = integ.acreditar_puntos(pedido)
            if puntos is not None:
                pedido.puntos_acreditados = puntos
                pedido.puntos_procesados = True
    db.commit()

def _consulta_pendientes(db: Session):
    pago_sin_finanzas = exists().where(and_(
        HistorialPago.pedido_id == Pedido.id,
        HistorialPago.estado == "APROBADO",
        HistorialPago.finanzas_registrado.is_(False),
    ))
    pago_por_reversar = exists().where(and_(
        HistorialPago.pedido_id == Pedido.id,
        HistorialPago.finanzas_reversado.isnot(True),
    ))
    return db.query(Pedido).filter(or_(
        # Pedidos activos
        and_(Pedido.anulado.isnot(True), Pedido.estado_pago.in_(["ABONADO", "PAGADO_TOTAL"]), Pedido.inventario_descontado.isnot(True)),
        and_(Pedido.anulado.isnot(True), pago_sin_finanzas),
        and_(Pedido.anulado.isnot(True), Pedido.estado_pago == "PAGADO_TOTAL", Pedido.cufe.is_(None),
             Pedido.requiere_factura.isnot(False), Pedido.factura_intentos < settings.FACTURA_MAX_INTENTOS),
        and_(Pedido.anulado.isnot(True), Pedido.estado_pago == "PAGADO_TOTAL", Pedido.puntos_procesados.isnot(True)),
        # Factura emitida pero correo aún no enviado
        and_(Pedido.anulado.isnot(True), Pedido.estado_pago == "PAGADO_TOTAL",
             Pedido.cufe.isnot(None), Pedido.factura_correo_enviado.isnot(True)),
        # Pedidos anulados con reversos sin terminar
        and_(Pedido.anulado.is_(True), or_(Pedido.inventario_descontado.is_(True), Pedido.puntos_acreditados > 0, pago_por_reversar)),
    ))

def contar_pendientes(db: Session) -> int:
    return _consulta_pendientes(db).count()

def sincronizar_pendientes(limite: int = 50) -> dict:
    """Procesa los pedidos con trabajo pendiente. Devuelve cuántos había y cuántos quedaron resueltos."""
    db = SessionLocal()
    try:
        pedidos = _consulta_pendientes(db).order_by(Pedido.id).limit(limite).all()
        for pedido in pedidos:
            try:
                sincronizar_pedido(db, pedido)
            except Exception as e:
                db.rollback()
                logger.exception("Error sincronizando el pedido %s: %s", pedido.id, e)
        restantes = contar_pendientes(db)
        return {"procesados": len(pedidos), "pendientes_restantes": restantes}
    finally:
        db.close()

# ------------------------------------------------------------- Ciclo en segundo plano
_detener = threading.Event()
_hilo: Optional[threading.Thread] = None

def ejecutar_tareas_periodicas() -> dict:
    """Expirar pedidos sin pago y enviar recordatorios (import tardío: mantenimiento depende de ventas_service)."""
    from services import mantenimiento
    db = SessionLocal()
    try:
        pagos = mantenimiento.revisar_pagos_en_linea(db)
        expirados = mantenimiento.expirar_pedidos_sin_pago(db)
        recordados = mantenimiento.enviar_recordatorios(db)
        if expirados or recordados or pagos:
            logger.info("Mantenimiento: %s pagos en línea confirmados, %s pedidos expirados, %s recordatorios",
                        pagos, expirados, recordados)
        return {"pagos_en_linea_confirmados": pagos, "pedidos_expirados": expirados, "recordatorios_enviados": recordados}
    finally:
        db.close()

_tareas_periodicas = ejecutar_tareas_periodicas

def _ciclo():
    logger.info("Sincronización automática activa (cada %s s)", settings.SINCRONIZACION_INTERVALO_SEGUNDOS)
    while not _detener.wait(settings.SINCRONIZACION_INTERVALO_SEGUNDOS):
        try:
            resultado = sincronizar_pendientes()
            if resultado["procesados"]:
                logger.info("Sincronización: %s", resultado)
        except Exception as e:
            logger.exception("Falló el ciclo de sincronización: %s", e)
        try:
            _tareas_periodicas()
        except Exception as e:
            logger.exception("Fallaron las tareas periódicas: %s", e)

def iniciar_ciclo():
    global _hilo
    if not settings.SINCRONIZACION_ACTIVA or (_hilo and _hilo.is_alive()):
        return
    _detener.clear()
    _hilo = threading.Thread(target=_ciclo, name="sincronizacion-ventas", daemon=True)
    _hilo.start()

def detener_ciclo():
    _detener.set()
