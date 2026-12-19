from datetime import datetime

from pydantic import BaseModel, ConfigDict, Field, field_validator
from sqlalchemy import DateTime, Integer, String, func
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Mapped, mapped_column

from app.core.database import Base


class Admin(Base):
    """Администратор панели управления.

    SQL для создания таблицы:

    CREATE TABLE admins (
        id SERIAL PRIMARY KEY,
        username VARCHAR(100) NOT NULL UNIQUE,
        password_hash VARCHAR(255) NOT NULL,
        created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
        updated_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
    );
    CREATE INDEX ix_admins_username ON admins (username);
    """

    __tablename__ = "admins"

    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    username: Mapped[str] = mapped_column(String(100), unique=True, index=True, nullable=False)
    password_hash: Mapped[str] = mapped_column(String(255), nullable=False)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=func.now())
    updated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), server_default=func.now(), onupdate=func.now()
    )


def _normalise_username(value: str) -> str:
    value = value.strip()
    if " " in value:
        raise ValueError("Логин не должен содержать пробелы")
    return value


class AdminRegister(BaseModel):
    username: str = Field(min_length=3, max_length=100)
    password: str = Field(min_length=8, max_length=128)

    @field_validator("username")
    @classmethod
    def validate_username(cls, value: str) -> str:
        return _normalise_username(value)


class AdminLogin(BaseModel):
    username: str = Field(min_length=1, max_length=100)
    password: str = Field(min_length=1, max_length=128)

    @field_validator("username")
    @classmethod
    def validate_username(cls, value: str) -> str:
        return value.strip()


class AdminOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    username: str
    created_at: datetime


class TokenResponse(BaseModel):
    access_token: str
    token_type: str = "bearer"
    expires_in: int
    admin: AdminOut


class AdminCRUD:
    @staticmethod
    def count(db) -> int:
        return db.query(Admin).count()

    @staticmethod
    def get(db, admin_id: int) -> Admin | None:
        return db.get(Admin, admin_id)

    @staticmethod
    def get_by_username(db, username: str) -> Admin | None:
        return db.query(Admin).filter(Admin.username == username).first()

    @staticmethod
    def list(db, skip: int = 0, limit: int = 100) -> list[Admin]:
        return db.query(Admin).order_by(Admin.id).offset(skip).limit(limit).all()

    @staticmethod
    def create(db, username: str, password_hash: str) -> Admin:
        item = Admin(username=username, password_hash=password_hash)
        db.add(item)
        try:
            db.commit()
        except IntegrityError as exc:
            db.rollback()
            raise ValueError("Администратор с таким логином уже существует") from exc
        db.refresh(item)
        return item
