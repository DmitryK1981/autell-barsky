from typing import Any

from fastapi import APIRouter, Depends, HTTPException, Query, status
from pydantic import BaseModel, Field
from sqlalchemy.orm import Session

from app.core.database import get_db
from app.core.deps import require_admin_access
from app.core.lead_scoring import analyze_lead
from app.models.lead import (
    LeadApplicationCreate,
    LeadApplicationOut,
    LeadApplicationUpdate,
    LeadCRUD,
)
from app.models.metrics import LeadMetricsCreate, LeadMetricsOut, MetricsCRUD

router = APIRouter(prefix="/leads", tags=["Заявки"])


class LeadAnalyzedOut(LeadApplicationOut):
    analysis: dict[str, Any] = Field(default_factory=dict)


def _enrich_lead(lead) -> LeadAnalyzedOut:
    base = LeadApplicationOut.model_validate(lead)
    return LeadAnalyzedOut(**base.model_dump(), analysis=analyze_lead(lead))


class LeadSubmission(LeadApplicationCreate):
    metrics: LeadMetricsCreate | None = None


class LeadSubmissionOut(BaseModel):
    lead: LeadApplicationOut
    metrics: LeadMetricsOut | None = None


@router.post("/submissions", response_model=LeadSubmissionOut, status_code=status.HTTP_201_CREATED)
def create_submission(data: LeadSubmission, db: Session = Depends(get_db)):
    try:
        lead_data = data.model_dump(exclude={"metrics"})
        lead = LeadCRUD.prepare(db, LeadApplicationCreate(**lead_data))

        metrics = None
        if data.metrics is not None:
            metrics_data = data.metrics.model_copy(update={"lead_id": lead.id})
            metrics = MetricsCRUD.prepare(db, metrics_data)

        db.commit()
        db.refresh(lead)
        if metrics is not None:
            db.refresh(metrics)

        return LeadSubmissionOut(
            lead=LeadApplicationOut.model_validate(lead),
            metrics=LeadMetricsOut.model_validate(metrics) if metrics is not None else None,
        )
    except Exception:
        db.rollback()
        raise


@router.post("", response_model=LeadApplicationOut, status_code=status.HTTP_201_CREATED)
def create_lead(
    data: LeadApplicationCreate,
    db: Session = Depends(get_db),
    _: None = Depends(require_admin_access),
):
    return LeadCRUD.create(db, data)


@router.get("", response_model=list[LeadAnalyzedOut])
def list_leads(
    skip: int = Query(default=0, ge=0),
    limit: int = Query(default=100, ge=1, le=1000),
    db: Session = Depends(get_db),
    _: None = Depends(require_admin_access),
):
    leads = [_enrich_lead(item) for item in LeadCRUD.list(db, skip, limit)]
    leads.sort(
        key=lambda item: (
            item.analysis.get("priority_score", 0),
            item.created_at.timestamp() if item.created_at else 0,
        ),
        reverse=True,
    )
    return leads


@router.get("/{lead_id}", response_model=LeadAnalyzedOut)
def get_lead(
    lead_id: int,
    db: Session = Depends(get_db),
    _: None = Depends(require_admin_access),
):
    lead = LeadCRUD.get(db, lead_id)
    if lead is None:
        raise HTTPException(status_code=404, detail="Lead not found")
    return _enrich_lead(lead)


@router.put("/{lead_id}", response_model=LeadAnalyzedOut)
def update_lead(
    lead_id: int,
    data: LeadApplicationUpdate,
    db: Session = Depends(get_db),
    _: None = Depends(require_admin_access),
):
    lead = LeadCRUD.get(db, lead_id)
    if lead is None:
        raise HTTPException(status_code=404, detail="Lead not found")
    return _enrich_lead(LeadCRUD.update(db, lead, data))


@router.delete("/{lead_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_lead(
    lead_id: int,
    db: Session = Depends(get_db),
    _: None = Depends(require_admin_access),
):
    lead = LeadCRUD.get(db, lead_id)
    if lead is None:
        raise HTTPException(status_code=404, detail="Lead not found")
    LeadCRUD.delete(db, lead)

