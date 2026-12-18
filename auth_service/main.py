from fastapi import FastAPI
from sqlalchemy import text
from api.routes import router as auth_router
from db.session import engine, Base, SessionLocal
from core.config import settings
from core.security import get_password_hash
from models.user import Usuario, RolEnum

Base.metadata.create_all(bind=engine)

# Columnas agregadas después de crear la tabla
with engine.begin() as conn:
    conn.execute(text("ALTER TABLE usuarios ADD COLUMN IF NOT EXISTS tipo_documento VARCHAR"))
    conn.execute(text("ALTER TABLE usuarios ADD COLUMN IF NOT EXISTS numero_documento VARCHAR"))

def _crear_ceo_inicial():
    """Crea el primer CEO desde ADMIN_EMAIL/ADMIN_PASSWORD si todavía no existe ninguno."""
    if not settings.ADMIN_EMAIL or not settings.ADMIN_PASSWORD:
        return
    db = SessionLocal()
    try:
        if db.query(Usuario).filter(Usuario.rol == RolEnum.CEO).first():
            return
        db.add(Usuario(
            email=settings.ADMIN_EMAIL,
            nombre="Administrador",
            hashed_password=get_password_hash(settings.ADMIN_PASSWORD),
            rol=RolEnum.CEO,
            es_fantasma=False,
        ))
        db.commit()
        print(f"✅ CEO inicial creado: {settings.ADMIN_EMAIL}")
    finally:
        db.close()

_crear_ceo_inicial()

app = FastAPI(title="Auth Service - Pastelería ERP")

app.include_router(auth_router, prefix="/auth", tags=["Autenticación"])

@app.get("/health")
def health_check():
    return {"status": "Auth service is running"}
