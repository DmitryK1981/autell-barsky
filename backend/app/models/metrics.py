from datetime import datetime
from typing import Any

from pydantic import BaseModel, ConfigDict, Field
from sqlalchemy import DateTime, Float, ForeignKey, Integer, func, text
from sqlalchemy.dialects.postgresql import JSONB
from sqlalchemy.orm import Mapped, mapped_column

from app.core.database import Base


class LeadMetrics(Base):
    """SQL для создания таблицы поведения пользователей.

    CREATE TABLE lead_metrics (
        lead_id INTEGER PRIMARY KEY REFERENCES lead_applications(id) ON DELETE CASCADE,
        time_spent_seconds DOUBLE PRECISION NOT NULL DEFAULT 0,
        button_clicks JSONB NOT NULL DEFAULT '[]'::jsonb,
        cursor_idle_regions JSONB NOT NULL DEFAULT '[]'::jsonb,
        return_count INTEGER NOT NULL DEFAULT 0,
        page_visits JSONB NOT NULL DEFAULT '[]'::jsonb,
        technical_info JSONB NOT NULL DEFAULT '{}'::jsonb,
        updated_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
    );
    """

    __tablename__ = "lead_metrics"

    lead_id: Mapped[int] = mapped_column(Integer, ForeignKey("lead_applications.id", ondelete="CASCADE"), primary_key=True)
    time_spent_seconds: Mapped[float] = mapped_column(Float, default=0, server_default=text("0"), nullable=False)
    button_clicks: Mapped[list[Any]] = mapped_column(JSONB, default=list, server_default=text("'[]'::jsonb"), nullable=False)
    cursor_idle_regions: Mapped[list[Any]] = mapped_column(JSONB, default=list, server_default=text("'[]'::jsonb"), nullable=False)
    return_count: Mapped[int] = mapped_column(Integer, default=0, server_default=text("0"), nullable=False)
    page_visits: Mapped[list[Any]] = mapped_column(JSONB, default=list, server_default=text("'[]'::jsonb"), nullable=False)
    technical_info: Mapped[dict[str, Any]] = mapped_column(JSONB, default=dict, server_default=text("'{}'::jsonb"), nullable=False)
    updated_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=func.now(), onupdate=func.now())


class LeadMetricsCreate(BaseModel):
    lead_id: int | None = None
    time_spent_seconds: float = 0
    button_clicks: list[Any] = Field(default_factory=list)
    cursor_idle_regions: list[Any] = Field(default_factory=list)
    return_count: int = 0
    page_visits: list[Any] = Field(default_factory=list)
    technical_info: dict[str, Any] = Field(default_factory=dict)


class LeadMetricsUpdate(LeadMetricsCreate):
    pass


class LeadMetricsOut(LeadMetricsCreate):
    model_config = ConfigDict(from_attributes=True)
    lead_id: int
    updated_at: datetime


class MetricsCRUD:
    @staticmethod
    def create(db, data: LeadMetricsCreate) -> LeadMetrics:
        metrics = LeadMetrics(**data.model_dump(exclude={"lead_id"}), lead_id=data.lead_id)
        db.add(metrics)
        db.commit()
        db.refresh(metrics)
        return metrics

    @staticmethod
    def prepare(db, data: LeadMetricsCreate) -> LeadMetrics:
        metrics = LeadMetrics(**data.model_dump(exclude={"lead_id"}), lead_id=data.lead_id)
        db.add(metrics)
        db.flush()
        return metrics

    @staticmethod
    def get(db, lead_id: int) -> LeadMetrics | None:
        return db.get(LeadMetrics, lead_id)

    @staticmethod
    def list(db, skip: int = 0, limit: int = 100) -> list[LeadMetrics]:
        return db.query(LeadMetrics).offset(skip).limit(limit).all()

    @staticmethod
    def update(db, metrics: LeadMetrics, data: LeadMetricsUpdate) -> LeadMetrics:
        values = data.model_dump(exclude_unset=True, exclude={"lead_id"})
        for key, value in values.items():
            setattr(metrics, key, value)
        db.commit()
        db.refresh(metrics)
        return metrics

    @staticmethod
    def delete(db, metrics: LeadMetrics) -> None:
        db.delete(metrics)
        db.commit()
