import re
import threading
import time
from collections import defaultdict, deque

"""Límite de peticiones por IP con ventana deslizante de 60 s. Vive en memoria del proceso:
con varias réplicas del gateway habría que moverlo a Redis."""

# Rutas de acceso: fuerza bruta, spam de registros y de correos de recuperación
RUTAS_SENSIBLES = [
    re.compile(r"^/auth/(login|register|refresh|recuperar-password|resetear-password)$"),
]

_lock = threading.Lock()
_peticiones: dict = defaultdict(deque)
_ultima_limpieza = 0.0

def es_sensible(metodo: str, ruta: str) -> bool:
    return metodo == "POST" and any(r.match(ruta) for r in RUTAS_SENSIBLES)

def permitir(clave: str, limite: int, ventana: float = 60.0):
    """Devuelve (permitido, segundos_para_reintentar)."""
    global _ultima_limpieza
    ahora = time.monotonic()
    with _lock:
        cola = _peticiones[clave]
        while cola and ahora - cola[0] >= ventana:
            cola.popleft()
        if len(cola) >= limite:
            return False, max(int(ventana - (ahora - cola[0])) + 1, 1)
        cola.append(ahora)
        # Limpieza ocasional de IPs inactivas para que el diccionario no crezca sin límite
        if ahora - _ultima_limpieza > 300:
            _ultima_limpieza = ahora
            for k in [k for k, v in _peticiones.items() if not v or ahora - v[-1] >= ventana]:
                _peticiones.pop(k, None)
        return True, 0
