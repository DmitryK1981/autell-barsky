from datetime import datetime, timezone

from fastapi import APIRouter, Depends, HTTPException, Query, Response, status
from pydantic import Field
from sqlalchemy.orm import Session

from app.core.database import get_db
from app.core.deps import require_admin_access
from app.models.admin import (
    AdminCRUD,
    AdminDataCreate,
    AdminDataOut,
    AdminDataUpdate,
)
from app.models.service import ServiceCRUD, ServiceOut

router = APIRouter(prefix="/admin", tags=["Административные настройки"])


class PublicConfigOut(AdminDataOut):
    service_details: list[ServiceOut] = Field(default_factory=list)


def _active_service_names(db: Session) -> list[str]:
    return [item.name for item in ServiceCRUD.list_active(db)]


def _public_config(db: Session, config: AdminDataOut) -> PublicConfigOut:
    active = ServiceCRUD.list_active(db)
    return PublicConfigOut(
        **config.model_dump(exclude={"services"}),
        services=[item.name for item in active],
        service_details=[ServiceOut.model_validate(item) for item in active],
    )


@router.post("/config", response_model=PublicConfigOut, status_code=201)
def save_admin_config(
    data: AdminDataCreate,
    response: Response,
    db: Session = Depends(get_db),
    _: object = Depends(require_admin_access),
):
    """Сохраняет настройки интерфейса и (если передан services) список услуг."""
    existed = AdminCRUD.combined(db) is not None
    if "services" in data.model_fields_set:
        ServiceCRUD.sync_names(db, data.services)

    settings = data.model_copy(update={"services": []})
    AdminCRUD.save(db, settings)
    if existed:
        response.status_code = status.HTTP_200_OK

    config = AdminCRUD.combined(db)
    if config is None:
        config = AdminDataOut(
            id=1,
            services=[],
            budget_min=settings.budget_min,
            budget_max=settings.budget_max,
            budget_step=settings.budget_step,
            budget_presets=settings.budget_presets,
            contact_methods=settings.contact_methods,
            extra_config=settings.extra_config,
            updated_at=datetime.now(timezone.utc),
        )
    return _public_config(db, config)


@router.get("/config", response_model=PublicConfigOut)
def get_admin_config(response: Response, db: Session = Depends(get_db)):
    response.headers["Cache-Control"] = "no-store"
    config = AdminCRUD.combined(db)
    if config is None:
        config = AdminDataOut(
            id=1,
            services=[],
            budget_min=0,
            budget_max=150000,
            budget_step=1000,
            budget_presets=[],
            contact_methods=["Телефон", "WhatsApp", "Telegram", "Email"],
            extra_config={},
            updated_at=datetime.now(timezone.utc),
        )
    return _public_config(db, config)


@router.get("/configs", response_model=list[AdminDataOut])
def list_admin_configs(
    skip: int = Query(default=0, ge=0),
    limit: int = Query(default=100, ge=1, le=1000),
    db: Session = Depends(get_db),
    _: object = Depends(require_admin_access),
):
    return AdminCRUD.list(db, skip, limit)


@router.put("/config/{config_id}", response_model=AdminDataOut)
def update_admin_config(
    config_id: int,
    data: AdminDataUpdate,
    db: Session = Depends(get_db),
    _: object = Depends(require_admin_access),
):
    item = AdminCRUD.get(db, config_id)
    if item is None:
        raise HTTPException(status_code=404, detail="Admin config not found")
    return AdminCRUD.update(db, item, data)


@router.delete("/config/{config_id}", status_code=204)
def delete_admin_config(
    config_id: int,
    db: Session = Depends(get_db),
    _: object = Depends(require_admin_access),
):
    item = AdminCRUD.get(db, config_id)
    if item is None:
        raise HTTPException(status_code=404, detail="Admin config not found")
    AdminCRUD.delete(db, item)
