import json
from datetime import datetime
from typing import Any

from pydantic import BaseModel, ConfigDict, Field
from sqlalchemy import DateTime, Integer, func, text
from sqlalchemy.dialects.postgresql import JSONB
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Mapped, mapped_column

from app.core.database import Base


class AdminData(Base):
    """SQL для создания таблицы административных настроек интерфейса.

    CREATE TABLE admin_data (
        id INTEGER PRIMARY KEY,
        services JSONB NOT NULL DEFAULT '[]'::jsonb,
        budget_min INTEGER NOT NULL DEFAULT 0,
        budget_max INTEGER NOT NULL DEFAULT 1000000,
        budget_step INTEGER NOT NULL DEFAULT 1000,
        budget_presets JSONB NOT NULL DEFAULT '[]'::jsonb,
        contact_methods JSONB NOT NULL DEFAULT '[]'::jsonb,
        extra_config JSONB NOT NULL DEFAULT '{}'::jsonb,
        updated_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
    );
    """

    __tablename__ = "admin_data"

    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    services: Mapped[list[Any]] = mapped_column(JSONB, default=list, server_default=text("'[]'::jsonb"), nullable=False)
    budget_min: Mapped[int] = mapped_column(Integer, default=0, server_default=text("0"), nullable=False)
    budget_max: Mapped[int] = mapped_column(Integer, default=1_000_000, server_default=text("1000000"), nullable=False)
    budget_step: Mapped[int] = mapped_column(Integer, default=1_000, server_default=text("1000"), nullable=False)
    budget_presets: Mapped[list[Any]] = mapped_column(JSONB, default=list, server_default=text("'[]'::jsonb"), nullable=False)
    contact_methods: Mapped[list[Any]] = mapped_column(JSONB, default=list, server_default=text("'[]'::jsonb"), nullable=False)
    extra_config: Mapped[dict[str, Any]] = mapped_column(JSONB, default=dict, server_default=text("'{}'::jsonb"), nullable=False)
    updated_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=func.now(), onupdate=func.now())


class AdminDataBase(BaseModel):
    services: list[Any] = Field(default_factory=list)
    budget_min: int = 0
    budget_max: int = 1_000_000
    budget_step: int = 1_000
    budget_presets: list[Any] = Field(default_factory=list)
    contact_methods: list[Any] = Field(default_factory=list)
    extra_config: dict[str, Any] = Field(default_factory=dict)


class AdminDataCreate(AdminDataBase):
    pass


class AdminDataUpdate(AdminDataBase):
    pass


class AdminDataOut(AdminDataBase):
    model_config = ConfigDict(from_attributes=True)
    id: int
    updated_at: datetime


def _unique_services(services: list[Any]) -> list[Any]:
    """Убирает пустые значения и дубликаты, сохраняя порядок."""
    result: list[Any] = []
    seen: set[str] = set()
    for item in services:
        if item is None:
            continue
        if isinstance(item, str):
            item = item.strip()
            if not item:
                continue
        key = json.dumps(item, sort_keys=True, ensure_ascii=False, default=str)
        if key in seen:
            continue
        seen.add(key)
        result.append(item)
    return result


class AdminCRUD:
    ACTIVE_ID = 1

    @staticmethod
    def combined(db) -> AdminDataOut | None:
        """Собирает конфигурацию из всех строк: настройки берутся из первой
        строки, а услуги — из всех строк по порядку id."""
        items = db.query(AdminData).order_by(AdminData.id).all()
        if not items:
            return None
        base = items[0]
        services: list[Any] = []
        seen: set[str] = set()
        for item in items:
            for service in item.services or []:
                key = json.dumps(service, sort_keys=True, ensure_ascii=False, default=str)
                if key in seen:
                    continue
                seen.add(key)
                services.append(service)
        updated_at = max((item.updated_at for item in items if item.updated_at), default=base.updated_at)
        return AdminDataOut(
            id=base.id,
            services=services,
            budget_min=base.budget_min,
            budget_max=base.budget_max,
            budget_step=base.budget_step,
            budget_presets=base.budget_presets,
            contact_methods=base.contact_methods,
            extra_config=base.extra_config,
            updated_at=updated_at,
        )

    @staticmethod
    def save(db, data: AdminDataBase) -> AdminDataOut:
        """Сохраняет конфигурацию: каждая услуга — отдельная строка со своим id
        (1, 2, ...), остальные настройки дублируются в каждой строке."""
        services = _unique_services(data.services)
        fields = data.model_dump(exclude={"services"})

        db.query(AdminData).delete(synchronize_session=False)
        if services:
            for config_id, service in enumerate(services, start=1):
                db.add(AdminData(id=config_id, services=[service], **fields))
        else:
            db.add(AdminData(id=AdminCRUD.ACTIVE_ID, services=[], **fields))
        db.flush()
        db.execute(
            text("SELECT setval(pg_get_serial_sequence('admin_data', 'id'), :value, true)"),
            {"value": max(len(services), AdminCRUD.ACTIVE_ID)},
        )
        db.commit()
        return AdminCRUD.combined(db)

    @staticmethod
    def create(db, data: AdminDataCreate) -> AdminData:
        """Создаёт единственную активную конфигурацию (id=1)."""
        if db.get(AdminData, AdminCRUD.ACTIVE_ID) is not None:
            raise ValueError("Admin config already exists, use update")

        item = AdminData(id=AdminCRUD.ACTIVE_ID, **data.model_dump())
        db.add(item)
        try:
            db.commit()
        except IntegrityError as exc:
            db.rollback()
            raise ValueError("Admin config already exists, use update") from exc
        db.refresh(item)
        return item

    @staticmethod
    def get(db, config_id: int = ACTIVE_ID) -> AdminData | None:
        return db.get(AdminData, config_id)

    @staticmethod
    def list(db, skip: int = 0, limit: int = 100) -> list[AdminData]:
        return db.query(AdminData).offset(skip).limit(limit).all()

    @staticmethod
    def update(
        db,
        item: AdminData,
        data: AdminDataBase,
        *,
        partial: bool = True,
    ) -> AdminData:
        for key, value in data.model_dump(exclude_unset=partial).items():
            setattr(item, key, value)
        db.commit()
        db.refresh(item)
        return item

    @staticmethod
    def delete(db, item: AdminData) -> None:
        db.delete(item)
        db.commit()
