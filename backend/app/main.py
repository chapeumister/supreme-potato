from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from app.api.routes_admin import router as admin_router
from app.api.routes_attendant import router as attendant_router
from app.api.routes_auth import router as auth_router
from app.api.routes_customer import router as customer_router
from app.core.config import settings
from app.db.session import create_db_and_tables

app = FastAPI(title=settings.app_name)

app.add_middleware(
    CORSMiddleware,
    allow_origins=[origin.strip() for origin in settings.cors_origins.split(",") if origin.strip()],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


@app.on_event("startup")
def on_startup():
    create_db_and_tables()


@app.get("/health")
def health():
    return {"status": "ok"}


app.include_router(auth_router, prefix="/api")
app.include_router(customer_router, prefix="/api")
app.include_router(attendant_router, prefix="/api")
app.include_router(admin_router, prefix="/api")
