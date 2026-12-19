from fastapi import APIRouter, Depends, HTTPException, Query
from sqlalchemy.orm import Session

from app.core.database import get_db
from app.core.deps import require_admin_access
from app.models.metrics import (
    LeadMetricsCreate,
    LeadMetricsOut,
    LeadMetricsUpdate,
    MetricsCRUD,
)

router = APIRouter(prefix="/metrics", tags=["Метрики"])


@router.post("", response_model=LeadMetricsOut, status_code=201)
def create_metrics(
    data: LeadMetricsCreate,
    db: Session = Depends(get_db),
    _: None = Depends(require_admin_access),
):
    if data.lead_id is None:
        raise HTTPException(status_code=422, detail="lead_id is required")
    if MetricsCRUD.get(db, data.lead_id) is not None:
        raise HTTPException(status_code=409, detail="Metrics already exist for this lead")
    return MetricsCRUD.create(db, data)


@router.get("", response_model=list[LeadMetricsOut])
def list_metrics(
    skip: int = Query(default=0, ge=0),
    limit: int = Query(default=100, ge=1, le=1000),
    db: Session = Depends(get_db),
    _: None = Depends(require_admin_access),
):
    return MetricsCRUD.list(db, skip, limit)


@router.get("/{lead_id}", response_model=LeadMetricsOut)
def get_metrics(
    lead_id: int,
    db: Session = Depends(get_db),
    _: None = Depends(require_admin_access),
):
    metrics = MetricsCRUD.get(db, lead_id)
    if metrics is None:
        raise HTTPException(status_code=404, detail="Metrics not found")
    return metrics


@router.put("/{lead_id}", response_model=LeadMetricsOut)
def update_metrics(
    lead_id: int,
    data: LeadMetricsUpdate,
    db: Session = Depends(get_db),
    _: None = Depends(require_admin_access),
):
    metrics = MetricsCRUD.get(db, lead_id)
    if metrics is None:
        raise HTTPException(status_code=404, detail="Metrics not found")
    return MetricsCRUD.update(db, metrics, data)


@router.delete("/{lead_id}", status_code=204)
def delete_metrics(
    lead_id: int,
    db: Session = Depends(get_db),
    _: None = Depends(require_admin_access),
):
    metrics = MetricsCRUD.get(db, lead_id)
    if metrics is None:
        raise HTTPException(status_code=404, detail="Metrics not found")
    MetricsCRUD.delete(db, metrics)
