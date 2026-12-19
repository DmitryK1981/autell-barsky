from __future__ import annotations

from datetime import datetime, timezone
from typing import Any

from pydantic import BaseModel, ConfigDict, Field, field_validator
from sqlalchemy import Boolean, DateTime, Integer, String, Text, func, text
from sqlalchemy.dialects.postgresql import JSONB
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Mapped, mapped_column

from app.core.database import Base


class Service(Base):
    """Услуга, отображаемая на сайте.

    SQL для создания таблицы:

    CREATE TABLE services (
        id SERIAL PRIMARY KEY,
        name VARCHAR(255) NOT NULL UNIQUE,
        description TEXT NOT NULL DEFAULT '',
        sort_order INTEGER NOT NULL DEFAULT 0,
        is_active BOOLEAN NOT NULL DEFAULT TRUE,
        budget_min INTEGER NOT NULL DEFAULT 0,
        budget_max INTEGER NOT NULL DEFAULT 1000000,
        budget_step INTEGER NOT NULL DEFAULT 1000,
        budget_presets JSONB NOT NULL DEFAULT '[]'::jsonb,
        contact_methods JSONB NOT NULL DEFAULT '[]'::jsonb,
        extra_config JSONB NOT NULL DEFAULT '{}'::jsonb,
        created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
        updated_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
    );
    CREATE INDEX ix_services_sort_order ON services (sort_order);
    """

    __tablename__ = "services"

    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    name: Mapped[str] = mapped_column(String(255), unique=True, nullable=False)
    description: Mapped[str] = mapped_column(Text, default="", server_default=text("''"), nullable=False)
    sort_order: Mapped[int] = mapped_column(Integer, default=0, server_default=text("0"), nullable=False, index=True)
    is_active: Mapped[bool] = mapped_column(Boolean, default=True, server_default=text("true"), nullable=False)
    budget_min: Mapped[int] = mapped_column(Integer, default=0, server_default=text("0"), nullable=False)
    budget_max: Mapped[int] = mapped_column(Integer, default=1_000_000, server_default=text("1000000"), nullable=False)
    budget_step: Mapped[int] = mapped_column(Integer, default=1000, server_default=text("1000"), nullable=False)
    budget_presets: Mapped[list[Any]] = mapped_column(
        JSONB, default=list, server_default=text("'[]'::jsonb"), nullable=False
    )
    contact_methods: Mapped[list[Any]] = mapped_column(
        JSONB, default=list, server_default=text("'[]'::jsonb"), nullable=False
    )
    extra_config: Mapped[dict[str, Any]] = mapped_column(
        JSONB, default=dict, server_default=text("'{}'::jsonb"), nullable=False
    )
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=func.now())
    updated_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=func.now())


def _validate_name(value: str) -> str:
    value = value.strip()
    if not value:
        raise ValueError("Название услуги не должно быть пустым")
    return value


class ServiceBase(BaseModel):
    name: str = Field(min_length=1, max_length=255)
    description: str = Field(default="", max_length=5000)
    is_active: bool = True
    sort_order: int | None = Field(default=None, ge=0)
    budget_min: int = Field(default=0, ge=0)
    budget_max: int = Field(default=1_000_000, ge=0)
    budget_step: int = Field(default=1000, ge=1)
    budget_presets: list[Any] = Field(default_factory=list)
    contact_methods: list[Any] = Field(default_factory=list)
    extra_config: dict[str, Any] = Field(default_factory=dict)

    @field_validator("name")
    @classmethod
    def validate_name(cls, value: str) -> str:
        return _validate_name(value)

    @field_validator("description")
    @classmethod
    def validate_description(cls, value: str) -> str:
        return (value or "").strip()


class ServiceCreate(ServiceBase):
    id: int | None = Field(default=None, ge=1)
    created_at: datetime | None = None
    updated_at: datetime | None = None


class ServiceUpdate(BaseModel):
    id: int | None = Field(default=None, ge=1)
    name: str | None = Field(default=None, min_length=1, max_length=255)
    description: str | None = Field(default=None, max_length=5000)
    is_active: bool | None = None
    sort_order: int | None = Field(default=None, ge=0)
    budget_min: int | None = Field(default=None, ge=0)
    budget_max: int | None = Field(default=None, ge=0)
    budget_step: int | None = Field(default=None, ge=1)
    budget_presets: list[Any] | None = None
    contact_methods: list[Any] | None = None
    extra_config: dict[str, Any] | None = None
    created_at: datetime | None = None
    updated_at: datetime | None = None

    @field_validator("name")
    @classmethod
    def validate_name(cls, value: str | None) -> str | None:
        if value is None:
            return None
        return _validate_name(value)

    @field_validator("description")
    @classmethod
    def validate_description(cls, value: str | None) -> str | None:
        if value is None:
            return None
        return value.strip()


class ServiceOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    name: str
    description: str
    sort_order: int
    is_active: bool
    budget_min: int
    budget_max: int
    budget_step: int
    budget_presets: list[Any]
    contact_methods: list[Any]
    extra_config: dict[str, Any]
    created_at: datetime
    updated_at: datetime


class ServiceReorder(BaseModel):
    ids: list[int] = Field(default_factory=list)


class ServiceCRUD:
    @staticmethod
    def list(db) -> list[Service]:
        return db.query(Service).order_by(Service.sort_order, Service.id).all()

    @staticmethod
    def list_active(db) -> list[Service]:
        return (
            db.query(Service)
            .filter(Service.is_active.is_(True))
            .order_by(Service.sort_order, Service.id)
            .all()
        )

    @staticmethod
    def get(db, service_id: int) -> Service | None:
        return db.get(Service, service_id)

    @staticmethod
    def _next_sort_order(db) -> int:
        max_order = db.query(func.max(Service.sort_order)).scalar()
        return 1 if max_order is None else int(max_order) + 1

    @staticmethod
    def _sync_sequence(db) -> None:
        db.execute(
            text(
                "SELECT setval(pg_get_serial_sequence('services', 'id'), "
                "GREATEST((SELECT COALESCE(MAX(id), 1) FROM services), 1), true)"
            )
        )

    @staticmethod
    def create(db, data: ServiceCreate) -> Service:
        values = data.model_dump()
        if values["budget_max"] <= values["budget_min"]:
            raise ValueError("Максимальный бюджет должен быть больше минимального")
        if values.get("sort_order") is None:
            values["sort_order"] = ServiceCRUD._next_sort_order(db)
        for key in ("id", "created_at", "updated_at"):
            if values.get(key) is None:
                values.pop(key, None)
        item = Service(**values)
        db.add(item)
        try:
            db.flush()
            ServiceCRUD._sync_sequence(db)
            db.commit()
        except IntegrityError as exc:
            db.rollback()
            raise ValueError("Услуга с таким названием или ID уже существует") from exc
        db.refresh(item)
        return item

    @staticmethod
    def update(db, item: Service, data: ServiceUpdate) -> Service:
        values = data.model_dump(exclude_unset=True)
        new_id = values.pop("id", None)
        if new_id is not None and new_id != item.id:
            if db.get(Service, new_id) is not None:
                raise ValueError("Услуга с таким ID уже существует")
            item.id = new_id

        if "sort_order" in values and values["sort_order"] is None:
            values.pop("sort_order")

        values = {key: value for key, value in values.items() if value is not None}
        final_min = values.get("budget_min", item.budget_min)
        final_max = values.get("budget_max", item.budget_max)
        if final_max <= final_min:
            raise ValueError("Максимальный бюджет должен быть больше минимального")

        created_at = values.pop("created_at", None)
        if created_at is not None:
            item.created_at = created_at

        updated_at_provided = "updated_at" in values
        updated_at = values.pop("updated_at", None)
        if updated_at_provided and updated_at is not None:
            try:
                same_updated_at = item.updated_at is not None and abs(
                    (updated_at - item.updated_at).total_seconds()
                ) < 0.001
            except TypeError:
                same_updated_at = False
            if same_updated_at:
                item.updated_at = datetime.now(timezone.utc)
            else:
                item.updated_at = updated_at
        else:
            item.updated_at = datetime.now(timezone.utc)

        for key, value in values.items():
            setattr(item, key, value)
        try:
            db.flush()
            ServiceCRUD._sync_sequence(db)
            db.commit()
        except IntegrityError as exc:
            db.rollback()
            raise ValueError("Услуга с таким названием или ID уже существует") from exc
        db.refresh(item)
        return item

    @staticmethod
    def reorder(db, ids: list[int]) -> list[Service]:
        items = ServiceCRUD.list(db)
        by_id = {item.id: item for item in items}
        position = 1
        for service_id in ids:
            item = by_id.pop(service_id, None)
            if item is not None:
                item.sort_order = position
                position += 1
        for item in sorted(by_id.values(), key=lambda value: (value.sort_order, value.id)):
            item.sort_order = position
            position += 1
        now = datetime.now(timezone.utc)
        for item in items:
            item.updated_at = now
        db.commit()
        return ServiceCRUD.list(db)

    @staticmethod
    def sync_names(db, raw_names: list) -> list[Service]:
        """Синхронизирует таблицу услуг со списком названий (для POST /admin/config)."""
        names: list[str] = []
        for raw in raw_names or []:
            if isinstance(raw, str):
                name = raw.strip()
            elif isinstance(raw, dict):
                name = str(raw.get("name") or raw.get("title") or raw.get("label") or "").strip()
            else:
                name = ""
            if name and name not in names:
                names.append(name)

        existing = ServiceCRUD.list(db)
        by_name = {item.name: item for item in existing}
        kept_ids: set[int] = set()

        for index, name in enumerate(names, start=1):
            item = by_name.get(name)
            if item is None:
                item = Service(name=name, description="", sort_order=index, is_active=True)
                db.add(item)
            else:
                item.sort_order = index
                item.is_active = True
                kept_ids.add(item.id)

        for item in existing:
            if item.name not in names:
                db.delete(item)
        now = datetime.now(timezone.utc)
        for item in existing:
            if item.name in names:
                item.updated_at = now

        db.commit()
        return ServiceCRUD.list(db)

    @staticmethod
    def delete(db, item: Service) -> None:
        db.delete(item)
        db.commit()
