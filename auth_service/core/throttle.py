import threading
import time
from fastapi import HTTPException, status
from core.config import settings

"""Bloqueo temporal por cuenta tras intentos fallidos de login.

Vive en memoria del proceso: se reinicia con el servicio y no se comparte entre réplicas. Es suficiente
contra fuerza bruta en una sola instancia; con varias réplicas habría que moverlo a Redis.
"""
_lock = threading.Lock()
_fallos: dict = {}  # email -> lista de timestamps de intentos fallidos

def _ventana() -> float:
    return settings.LOGIN_BLOQUEO_MINUTOS * 60

def _limpiar(email: str, ahora: float) -> list:
    recientes = [t for t in _fallos.get(email, []) if ahora - t < _ventana()]
    if recientes:
        _fallos[email] = recientes
    else:
        _fallos.pop(email, None)
    return recientes

def verificar_no_bloqueado(email: str):
    email = email.lower()
    ahora = time.time()
    with _lock:
        recientes = _limpiar(email, ahora)
        if len(recientes) >= settings.LOGIN_MAX_INTENTOS:
            espera = int(_ventana() - (ahora - recientes[0])) + 1
            raise HTTPException(
                status_code=status.HTTP_429_TOO_MANY_REQUESTS,
                detail=f"Demasiados intentos fallidos. Intenta de nuevo en {max(espera // 60, 1)} minuto(s).",
                headers={"Retry-After": str(espera)},
            )

def registrar_fallo(email: str):
    email = email.lower()
    with _lock:
        _fallos.setdefault(email, []).append(time.time())

def limpiar_fallos(email: str):
    with _lock:
        _fallos.pop(email.lower(), None)
