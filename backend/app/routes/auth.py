from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy.orm import Session

from app.core.auth import create_access_token, get_token_ttl_minutes, hash_password, verify_password
from app.core.database import get_db
from app.core.deps import get_current_admin
from app.models.admin_user import (
    Admin,
    AdminCRUD,
    AdminLogin,
    AdminOut,
    AdminRegister,
    TokenResponse,
)

router = APIRouter(prefix="/auth", tags=["Авторизация"])


def _token_response(admin: Admin) -> TokenResponse:
    return TokenResponse(
        access_token=create_access_token(admin.id, admin.username),
        expires_in=get_token_ttl_minutes() * 60,
        admin=AdminOut.model_validate(admin),
    )


@router.get("/status")
def auth_status(db: Session = Depends(get_db)):
    """Публичный статус: можно ли зарегистрировать первого администратора."""
    has_admins = AdminCRUD.count(db) > 0
    return {"has_admins": has_admins, "registration_open": not has_admins}


@router.post("/register", response_model=TokenResponse, status_code=status.HTTP_201_CREATED)
def register(data: AdminRegister, db: Session = Depends(get_db)):
    if AdminCRUD.count(db) > 0:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Регистрация закрыта: администратор уже существует",
        )
    try:
        admin = AdminCRUD.create(db, data.username, hash_password(data.password))
    except ValueError as exc:
        raise HTTPException(status_code=status.HTTP_409_CONFLICT, detail=str(exc)) from exc
    return _token_response(admin)


@router.post("/login", response_model=TokenResponse)
def login(data: AdminLogin, db: Session = Depends(get_db)):
    admin = AdminCRUD.get_by_username(db, data.username)
    if admin is None or not verify_password(data.password, admin.password_hash):
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Неверный логин или пароль",
        )
    return _token_response(admin)


@router.get("/me", response_model=AdminOut)
def me(admin: Admin = Depends(get_current_admin)):
    return admin
