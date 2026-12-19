from fastapi import APIRouter, Depends, Header, HTTPException, Query, Response, status
from sqlalchemy.orm import Session

from app.core.database import get_db
from app.core.deps import require_admin_access
from app.models.behavior import (
    BehaviorMetricsCreate,
    BehaviorMetricsCRUD,
    BehaviorMetricsOut,
    BehaviorStatisticsOut,
)

router = APIRouter(prefix="/behavior-metrics", tags=["Метрики поведения"])


@router.post("/", response_model=BehaviorMetricsOut, status_code=status.HTTP_201_CREATED)
@router.post("", response_model=BehaviorMetricsOut, status_code=status.HTTP_201_CREATED, include_in_schema=False)
def save_behavior_metrics(
    data: BehaviorMetricsCreate,
    response: Response,
    db: Session = Depends(get_db),
    x_metrics_session: str | None = Header(default=None, alias="X-Metrics-Session"),
):
    """Публичный приём метрик с основной страницы (вызывается раз в секунду)."""
    session_id = (x_metrics_session or "").strip()[:100] or None
    if session_id:
        existing = BehaviorMetricsCRUD.get_by_session(db, session_id)
        if existing is not None:
            response.status_code = status.HTTP_200_OK
            return BehaviorMetricsCRUD.update(db, existing, data)
    return BehaviorMetricsCRUD.create(db, data, session_id)


@router.get("/", response_model=list[BehaviorMetricsOut])
@router.get("", response_model=list[BehaviorMetricsOut], include_in_schema=False)
def list_behavior_metrics(
    skip: int = Query(default=0, ge=0),
    limit: int = Query(default=100, ge=1, le=1000),
    db: Session = Depends(get_db),
    _: object = Depends(require_admin_access),
):
    return BehaviorMetricsCRUD.list(db, skip, limit)


@router.get("/statistics", response_model=BehaviorStatisticsOut)
def behavior_metrics_statistics(
    db: Session = Depends(get_db),
    _: object = Depends(require_admin_access),
):
    return BehaviorMetricsCRUD.statistics(db)


@router.get("/{metric_id}", response_model=BehaviorMetricsOut)
def get_behavior_metrics(
    metric_id: int,
    db: Session = Depends(get_db),
    _: object = Depends(require_admin_access),
):
    item = BehaviorMetricsCRUD.get(db, metric_id)
    if item is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Метрика не найдена")
    return item


@router.put("/{metric_id}", response_model=BehaviorMetricsOut)
def update_behavior_metrics(
    metric_id: int,
    data: BehaviorMetricsCreate,
    db: Session = Depends(get_db),
    _: object = Depends(require_admin_access),
):
    item = BehaviorMetricsCRUD.get(db, metric_id)
    if item is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Метрика не найдена")
    return BehaviorMetricsCRUD.update(db, item, data)


@router.delete("/{metric_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_behavior_metrics(
    metric_id: int,
    db: Session = Depends(get_db),
    _: object = Depends(require_admin_access),
):
    item = BehaviorMetricsCRUD.get(db, metric_id)
    if item is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Метрика не найдена")
    BehaviorMetricsCRUD.delete(db, item)
