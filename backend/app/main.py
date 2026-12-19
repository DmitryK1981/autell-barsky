from contextlib import asynccontextmanager

from fastapi import FastAPI

from app.core.database import Base, engine
from app.models import AdminData, LeadApplication, LeadMetrics
from app.routes.admin import router as admin_router
from app.routes.leads import router as leads_router
from app.routes.metrics import router as metrics_router


@asynccontextmanager
async def lifespan(app: FastAPI):
    Base.metadata.create_all(bind=engine)
    yield


app = FastAPI(
    title="Private Lead Backend",
    docs_url="/docs",
    redoc_url=None,
    lifespan=lifespan,
)

api = FastAPI()
api.include_router(leads_router)
api.include_router(metrics_router)
api.include_router(admin_router)

app.mount("/api", api)


@app.get("/health")
def health():
    return {"status": "ok"}
