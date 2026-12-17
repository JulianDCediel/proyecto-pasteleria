from fastapi import FastAPI
from api.routes import router as catalogo_router, crear_indices, coleccion, recalcular_todos_los_promedios
from api.configuracion import router as configuracion_router

app = FastAPI(title="Catalogo E-Commerce - Pastelería ERP")

@app.on_event("startup")
async def preparar_catalogo():
    # Productos publicados antes de existir el campo "activo" siguen siendo visibles
    await coleccion.update_many({"activo": {"$exists": False}}, {"$set": {"activo": True}})
    await crear_indices()
    await recalcular_todos_los_promedios()

app.include_router(catalogo_router, prefix="/catalogo", tags=["Catalogo Publico"])
app.include_router(configuracion_router, prefix="/catalogo", tags=["Configuracion de la tienda"])

@app.get("/health")
def health_check():
    return {"status": "Catalogo Web is running"}
