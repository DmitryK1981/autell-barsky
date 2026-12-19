from datetime import datetime

from pydantic import BaseModel, ConfigDict
from sqlalchemy import DateTime, Integer, String, Text, func
from sqlalchemy.orm import Mapped, mapped_column

from app.core.database import Base


class LeadApplication(Base):
    """SQL для создания таблицы заявок.

    CREATE TABLE lead_applications (
        id SERIAL PRIMARY KEY,
        first_name VARCHAR(100) NOT NULL,
        last_name VARCHAR(100) NOT NULL,
        patronymic VARCHAR(100),
        email VARCHAR(255),
        phone VARCHAR(50),
        business_niche TEXT,
        company_size VARCHAR(100),
        task_volume TEXT,
        role_in_company VARCHAR(100),
        business_info TEXT,
        business_size VARCHAR(100),
        need_volume TEXT,
        result_deadline VARCHAR(100),
        task_type VARCHAR(255),
        interested_product VARCHAR(255),
        budget VARCHAR(100),
        preferred_contact VARCHAR(100),
        convenient_time VARCHAR(100),
        comments TEXT,
        created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
        updated_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
    );
    """

    __tablename__ = "lead_applications"

    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    first_name: Mapped[str] = mapped_column(String(100), nullable=False)
    last_name: Mapped[str] = mapped_column(String(100), nullable=False)
    patronymic: Mapped[str | None] = mapped_column(String(100))
    email: Mapped[str | None] = mapped_column(String(255))
    phone: Mapped[str | None] = mapped_column(String(50))
    business_niche: Mapped[str | None] = mapped_column(Text)
    company_size: Mapped[str | None] = mapped_column(String(100))
    task_volume: Mapped[str | None] = mapped_column(Text)
    role_in_company: Mapped[str | None] = mapped_column(String(100))
    business_info: Mapped[str | None] = mapped_column(Text)
    business_size: Mapped[str | None] = mapped_column(String(100))
    need_volume: Mapped[str | None] = mapped_column(Text)
    result_deadline: Mapped[str | None] = mapped_column(String(100))
    task_type: Mapped[str | None] = mapped_column(String(255))
    interested_product: Mapped[str | None] = mapped_column(String(255))
    budget: Mapped[str | None] = mapped_column(String(100))
    preferred_contact: Mapped[str | None] = mapped_column(String(100))
    convenient_time: Mapped[str | None] = mapped_column(String(100))
    comments: Mapped[str | None] = mapped_column(Text)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=func.now())
    updated_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=func.now(), onupdate=func.now())


class LeadApplicationCreate(BaseModel):
    first_name: str
    last_name: str
    patronymic: str | None = None
    email: str | None = None
    phone: str | None = None
    business_niche: str | None = None
    company_size: str | None = None
    task_volume: str | None = None
    role_in_company: str | None = None
    business_info: str | None = None
    business_size: str | None = None
    need_volume: str | None = None
    result_deadline: str | None = None
    task_type: str | None = None
    interested_product: str | None = None
    budget: str | None = None
    preferred_contact: str | None = None
    convenient_time: str | None = None
    comments: str | None = None


class LeadApplicationUpdate(BaseModel):
    first_name: str | None = None
    last_name: str | None = None
    patronymic: str | None = None
    email: str | None = None
    phone: str | None = None
    business_niche: str | None = None
    company_size: str | None = None
    task_volume: str | None = None
    role_in_company: str | None = None
    business_info: str | None = None
    business_size: str | None = None
    need_volume: str | None = None
    result_deadline: str | None = None
    task_type: str | None = None
    interested_product: str | None = None
    budget: str | None = None
    preferred_contact: str | None = None
    convenient_time: str | None = None
    comments: str | None = None


class LeadApplicationOut(LeadApplicationCreate):
    model_config = ConfigDict(from_attributes=True)
    id: int
    created_at: datetime
    updated_at: datetime


class LeadCRUD:
    @staticmethod
    def create(db, data: LeadApplicationCreate) -> LeadApplication:
        lead = LeadApplication(**data.model_dump())
        db.add(lead)
        db.commit()
        db.refresh(lead)
        return lead

    @staticmethod
    def prepare(db, data: LeadApplicationCreate) -> LeadApplication:
        lead = LeadApplication(**data.model_dump())
        db.add(lead)
        db.flush()
        return lead

    @staticmethod
    def get(db, lead_id: int) -> LeadApplication | None:
        return db.get(LeadApplication, lead_id)

    @staticmethod
    def list(db, skip: int = 0, limit: int = 100) -> list[LeadApplication]:
        return db.query(LeadApplication).offset(skip).limit(limit).all()

    @staticmethod
    def update(db, lead: LeadApplication, data: LeadApplicationUpdate) -> LeadApplication:
        for key, value in data.model_dump(exclude_unset=True).items():
            setattr(lead, key, value)
        db.commit()
        db.refresh(lead)
        return lead

    @staticmethod
    def delete(db, lead: LeadApplication) -> None:
        db.delete(lead)
        db.commit()
