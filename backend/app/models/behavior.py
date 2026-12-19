import json
from datetime import datetime, timedelta, timezone

from pydantic import BaseModel, ConfigDict, Field
from sqlalchemy import DateTime, Float, Integer, String, Text, func, text
from sqlalchemy.orm import Mapped, mapped_column

from app.core.database import Base


class BehaviorMetrics(Base):
    """Метрики поведения посетителей основной страницы.

    SQL для создания таблицы:

    CREATE TABLE behavior_metrics (
        id SERIAL PRIMARY KEY,
        application_id INTEGER NOT NULL DEFAULT 0,
        time_on_page DOUBLE PRECISION NOT NULL DEFAULT 0,
        buttons_clicked TEXT NOT NULL DEFAULT '',
        cursor_positions TEXT NOT NULL DEFAULT '',
        return_frequency INTEGER NOT NULL DEFAULT 0,
        client_session_id VARCHAR(100) UNIQUE,
        created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
        updated_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
    );
    CREATE INDEX ix_behavior_metrics_client_session_id ON behavior_metrics (client_session_id);
    """

    __tablename__ = "behavior_metrics"

    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    application_id: Mapped[int] = mapped_column(Integer, default=0, server_default=text("0"), nullable=False)
    time_on_page: Mapped[float] = mapped_column(Float, default=0, server_default=text("0"), nullable=False)
    buttons_clicked: Mapped[str] = mapped_column(Text, default="", server_default=text("''"), nullable=False)
    cursor_positions: Mapped[str] = mapped_column(Text, default="", server_default=text("''"), nullable=False)
    return_frequency: Mapped[int] = mapped_column(Integer, default=0, server_default=text("0"), nullable=False)
    client_session_id: Mapped[str | None] = mapped_column(String(100), unique=True, nullable=True, index=True)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=func.now())
    updated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), server_default=func.now(), onupdate=func.now()
    )


class BehaviorMetricsCreate(BaseModel):
    application_id: int = Field(default=0, ge=0)
    time_on_page: float = Field(default=0, ge=0)
    buttons_clicked: str = Field(default="", max_length=100000)
    cursor_positions: str = Field(default="", max_length=2000000)
    return_frequency: int = Field(default=0, ge=0)


class BehaviorMetricsOut(BehaviorMetricsCreate):
    model_config = ConfigDict(from_attributes=True)

    id: int
    client_session_id: str | None = None
    created_at: datetime
    updated_at: datetime


class PeriodTimeStats(BaseModel):
    avg_seconds: float
    max_seconds: float
    sessions: int


class TimeStatsOut(BaseModel):
    day: PeriodTimeStats
    week: PeriodTimeStats
    month: PeriodTimeStats


class HeatmapCell(BaseModel):
    x: int
    y: int
    count: int


class HeatmapOut(BaseModel):
    cols: int
    rows: int
    total_points: int
    max_count: int
    cells: list[HeatmapCell]


class ButtonClickStat(BaseModel):
    label: str
    count: int


class BehaviorStatisticsOut(BaseModel):
    time_stats: TimeStatsOut
    heatmaps: dict[str, HeatmapOut]
    top_buttons: list[ButtonClickStat]


class BehaviorMetricsCRUD:
    @staticmethod
    def create(db, data: BehaviorMetricsCreate, session_id: str | None = None) -> BehaviorMetrics:
        item = BehaviorMetrics(**data.model_dump(), client_session_id=session_id)
        db.add(item)
        db.commit()
        db.refresh(item)
        return item

    @staticmethod
    def get(db, metric_id: int) -> BehaviorMetrics | None:
        return db.get(BehaviorMetrics, metric_id)

    @staticmethod
    def get_by_session(db, session_id: str) -> BehaviorMetrics | None:
        return db.query(BehaviorMetrics).filter(BehaviorMetrics.client_session_id == session_id).first()

    @staticmethod
    def list(db, skip: int = 0, limit: int = 100) -> list[BehaviorMetrics]:
        return (
            db.query(BehaviorMetrics)
            .order_by(BehaviorMetrics.id.desc())
            .offset(skip)
            .limit(limit)
            .all()
        )

    @staticmethod
    def update(db, item: BehaviorMetrics, data: BehaviorMetricsCreate) -> BehaviorMetrics:
        for key, value in data.model_dump().items():
            setattr(item, key, value)
        db.commit()
        db.refresh(item)
        return item

    @staticmethod
    def statistics(db) -> BehaviorStatisticsOut:
        now = datetime.now(timezone.utc)
        periods = {
            "day": timedelta(days=1),
            "week": timedelta(days=7),
            "month": timedelta(days=30),
        }
        thresholds = {key: now - delta for key, delta in periods.items()}
        rows = db.query(BehaviorMetrics).order_by(BehaviorMetrics.id).all()

        time_buckets: dict[str, list[float]] = {key: [] for key in periods}
        grid_keys = ["all", "day", "week", "month"]
        cols, rows_count = 64, 40
        grids: dict[str, dict[tuple[int, int], int]] = {key: {} for key in grid_keys}
        totals: dict[str, int] = {key: 0 for key in grid_keys}
        button_totals: dict[str, int] = {}

        for item in rows:
            timestamp = item.updated_at or item.created_at
            if timestamp is not None and timestamp.tzinfo is None:
                timestamp = timestamp.replace(tzinfo=timezone.utc)
            active_periods = ["all"]
            for key, threshold in thresholds.items():
                if timestamp is not None and timestamp >= threshold:
                    time_buckets[key].append(float(item.time_on_page or 0))
                    active_periods.append(key)

            try:
                clicks = json.loads(item.buttons_clicked or "{}")
            except (ValueError, TypeError):
                clicks = {}
            if isinstance(clicks, dict):
                for label, count in clicks.items():
                    try:
                        numeric = int(count)
                    except (ValueError, TypeError):
                        continue
                    if numeric > 0:
                        label_text = str(label)
                        button_totals[label_text] = button_totals.get(label_text, 0) + numeric

            try:
                points = json.loads(item.cursor_positions or "[]")
            except (ValueError, TypeError):
                points = []
            if isinstance(points, dict) and "x" in points:
                points = [points]
            if not isinstance(points, list):
                points = []

            for point in points:
                if not isinstance(point, dict):
                    continue
                try:
                    px = float(point.get("x", 0))
                    py = float(point.get("y", 0))
                except (ValueError, TypeError):
                    continue
                weight = float(point.get("w") or 1280)
                height = float(point.get("h") or 720)
                if weight <= 0 or height <= 0:
                    continue
                nx = min(1.0, max(0.0, px / weight))
                ny = min(1.0, max(0.0, py / height))
                cell = (min(cols - 1, int(nx * cols)), min(rows_count - 1, int(ny * rows_count)))
                for grid_key in active_periods:
                    grids[grid_key][cell] = grids[grid_key].get(cell, 0) + 1

        # totals for each period were not accumulated above (grids do), compute separately
        for grid_key in grid_keys:
            totals[grid_key] = sum(grids[grid_key].values())

        time_stats = {}
        for key, values in time_buckets.items():
            if values:
                time_stats[key] = PeriodTimeStats(
                    avg_seconds=round(sum(values) / len(values), 1),
                    max_seconds=round(max(values), 1),
                    sessions=len(values),
                )
            else:
                time_stats[key] = PeriodTimeStats(avg_seconds=0, max_seconds=0, sessions=0)

        heatmaps = {}
        for key in grid_keys:
            counts = grids[key]
            max_count = max(counts.values()) if counts else 0
            cells = [
                HeatmapCell(x=x, y=y, count=count)
                for (x, y), count in sorted(counts.items(), key=lambda pair: -pair[1])
            ]
            heatmaps[key] = HeatmapOut(
                cols=cols,
                rows=rows_count,
                total_points=totals[key],
                max_count=max_count,
                cells=cells,
            )

        top_buttons = [
            ButtonClickStat(label=label, count=count)
            for label, count in sorted(button_totals.items(), key=lambda pair: -pair[1])[:15]
        ]
        return BehaviorStatisticsOut(
            time_stats=TimeStatsOut(**time_stats),
            heatmaps=heatmaps,
            top_buttons=top_buttons,
        )

    @staticmethod
    def delete(db, item: BehaviorMetrics) -> None:
        db.delete(item)
        db.commit()
