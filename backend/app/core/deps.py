import hmac
import os

from fastapi import Depends, Header, HTTPException, status
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer
from sqlalchemy.orm import Session

from app.core.auth import decode_access_token
from app.core.database import get_db
from app.models.admin_user import Admin, AdminCRUD

bearer_scheme = HTTPBearer(auto_error=False)


def _unauthorized(detail: str = "Требуется авторизация") -> HTTPException:
    return HTTPException(
        status_code=status.HTTP_401_UNAUTHORIZED,
        detail=detail,
        headers={"WWW-Authenticate": "Bearer"},
    )


def _admin_from_token(db: Session, token: str) -> Admin | None:
    try:
        payload = decode_access_token(token)
        admin_id = int(payload.get("sub", ""))
    except Exception:
        return None
    return AdminCRUD.get(db, admin_id)


def get_current_admin(
    credentials: HTTPAuthorizationCredentials | None = Depends(bearer_scheme),
    db: Session = Depends(get_db),
) -> Admin:
    if credentials is None or credentials.scheme.lower() != "bearer":
        raise _unauthorized()
    admin = _admin_from_token(db, credentials.credentials)
    if admin is None:
        raise _unauthorized("Токен недействителен или истёк")
    return admin


def require_admin_access(
    credentials: HTTPAuthorizationCredentials | None = Depends(bearer_scheme),
    x_admin_token: str | None = Header(default=None, alias="X-Admin-Token"),
    db: Session = Depends(get_db),
) -> Admin | None:
    """Доступ для административных методов: JWT администратора или статичный X-Admin-Token."""
    if credentials is not None and credentials.scheme.lower() == "bearer":
        admin = _admin_from_token(db, credentials.credentials)
        if admin is not None:
            return admin
        raise _unauthorized("Токен недействителен или истёк")

    expected_token = os.getenv("ADMIN_API_TOKEN")
    if expected_token and x_admin_token and hmac.compare_digest(x_admin_token, expected_token):
        return None

    if expected_token is None:
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail="Admin API is not configured",
        )
    raise _unauthorized()
