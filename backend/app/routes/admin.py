from fastapi import APIRouter, Depends, HTTPException, Query, Response, status
from sqlalchemy.orm import Session

from app.core.database import get_db
from app.core.security import require_admin_token
from app.models.admin import (
    AdminCRUD,
    AdminDataCreate,
    AdminDataOut,
    AdminDataUpdate,
)

router = APIRouter(prefix="/admin", tags=["Административные настройки"])


@router.post("/config", response_model=AdminDataOut, status_code=201)
def save_admin_config(
    data: AdminDataCreate,
    response: Response,
    db: Session = Depends(get_db),
    _: None = Depends(require_admin_token),
):
    """Сохраняет конфигурацию целиком: каждая услуга хранится в отдельной строке."""
    if AdminCRUD.combined(db) is not None:
        response.status_code = status.HTTP_200_OK
    return AdminCRUD.save(db, data)


@router.get("/config", response_model=AdminDataOut)
def get_admin_config(db: Session = Depends(get_db)):
    config = AdminCRUD.combined(db)
    if config is None:
        raise HTTPException(status_code=404, detail="Admin config not found")
    return config


@router.get("/configs", response_model=list[AdminDataOut])
def list_admin_configs(
    skip: int = Query(default=0, ge=0),
    limit: int = Query(default=100, ge=1, le=1000),
    db: Session = Depends(get_db),
    _: None = Depends(require_admin_token),
):
    return AdminCRUD.list(db, skip, limit)


@router.put("/config/{config_id}", response_model=AdminDataOut)
def update_admin_config(
    config_id: int,
    data: AdminDataUpdate,
    db: Session = Depends(get_db),
    _: None = Depends(require_admin_token),
):
    item = AdminCRUD.get(db, config_id)
    if item is None:
        raise HTTPException(status_code=404, detail="Admin config not found")
    return AdminCRUD.update(db, item, data)


@router.delete("/config/{config_id}", status_code=204)
def delete_admin_config(
    config_id: int,
    db: Session = Depends(get_db),
    _: None = Depends(require_admin_token),
):
    item = AdminCRUD.get(db, config_id)
    if item is None:
        raise HTTPException(status_code=404, detail="Admin config not found")
    AdminCRUD.delete(db, item)
