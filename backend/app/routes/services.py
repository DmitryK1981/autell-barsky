from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy.orm import Session

from app.core.database import get_db
from app.core.deps import require_admin_access
from app.models.service import (
    ServiceCreate,
    ServiceCRUD,
    ServiceOut,
    ServiceReorder,
    ServiceUpdate,
)

router = APIRouter(prefix="/services", tags=["Услуги"])


@router.get("", response_model=list[ServiceOut])
def list_services(
    db: Session = Depends(get_db),
    _: object = Depends(require_admin_access),
):
    return ServiceCRUD.list(db)


@router.post("", response_model=ServiceOut, status_code=status.HTTP_201_CREATED)
def create_service(
    data: ServiceCreate,
    db: Session = Depends(get_db),
    _: object = Depends(require_admin_access),
):
    try:
        return ServiceCRUD.create(db, data)
    except ValueError as exc:
        raise HTTPException(status_code=status.HTTP_409_CONFLICT, detail=str(exc)) from exc


@router.post("/reorder", response_model=list[ServiceOut])
def reorder_services(
    data: ServiceReorder,
    db: Session = Depends(get_db),
    _: object = Depends(require_admin_access),
):
    return ServiceCRUD.reorder(db, data.ids)


@router.get("/{service_id}", response_model=ServiceOut)
def get_service(
    service_id: int,
    db: Session = Depends(get_db),
    _: object = Depends(require_admin_access),
):
    item = ServiceCRUD.get(db, service_id)
    if item is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Услуга не найдена")
    return item


@router.put("/{service_id}", response_model=ServiceOut)
def update_service(
    service_id: int,
    data: ServiceUpdate,
    db: Session = Depends(get_db),
    _: object = Depends(require_admin_access),
):
    item = ServiceCRUD.get(db, service_id)
    if item is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Услуга не найдена")
    try:
        return ServiceCRUD.update(db, item, data)
    except ValueError as exc:
        raise HTTPException(status_code=status.HTTP_409_CONFLICT, detail=str(exc)) from exc


@router.delete("/{service_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_service(
    service_id: int,
    db: Session = Depends(get_db),
    _: object = Depends(require_admin_access),
):
    item = ServiceCRUD.get(db, service_id)
    if item is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Услуга не найдена")
    ServiceCRUD.delete(db, item)
