from sqlalchemy import text

from app.core.database import SessionLocal
from app.models.admin import AdminData
from app.models.service import Service

DEFAULT_SERVICE_NAMES = [
    "Полировка кузова автомобиля",
    "Химчистка салона автомобиля",
    "Керамическое покрытие кузова автомобиля",
    "Покраска автомобиля",
    "Полировка фар",
]

DEFAULT_CONTACT_METHODS = ["Телефон", "WhatsApp", "Telegram", "Email"]


def _extract_service_name(item) -> str:
    if isinstance(item, str):
        return item.strip()
    if isinstance(item, dict):
        for key in ("name", "title", "label"):
            value = item.get(key)
            if isinstance(value, str) and value.strip():
                return value.strip()
    return ""


def _create_default_admin_data(db) -> None:
    db.add(
        AdminData(
            id=1,
            services=[],
            budget_min=0,
            budget_max=150000,
            budget_step=1000,
            budget_presets=[],
            contact_methods=list(DEFAULT_CONTACT_METHODS),
            extra_config={},
        )
    )


def seed_initial_data() -> None:
    """Переносит услуги из старого admin_data.services в таблицу services
    и гарантирует наличие базовой строки настроек admin_data."""
    db = SessionLocal()
    try:
        config_rows = db.query(AdminData).order_by(AdminData.id).all()

        if db.query(Service).count() == 0:
            if config_rows:
                names: list[str] = []
                for row in config_rows:
                    for item in row.services or []:
                        name = _extract_service_name(item)
                        if name and name not in names:
                            names.append(name)
                base = config_rows[0]
                service_settings = {
                    "budget_min": base.budget_min,
                    "budget_max": base.budget_max,
                    "budget_step": base.budget_step,
                    "budget_presets": base.budget_presets,
                    "contact_methods": base.contact_methods,
                    "extra_config": base.extra_config,
                }
            else:
                names = list(DEFAULT_SERVICE_NAMES)
                service_settings = {
                    "budget_min": 0,
                    "budget_max": 150000,
                    "budget_step": 1000,
                    "budget_presets": [],
                    "contact_methods": list(DEFAULT_CONTACT_METHODS),
                    "extra_config": {},
                }

            for index, name in enumerate(names, start=1):
                db.add(
                    Service(
                        name=name,
                        description="",
                        sort_order=index,
                        is_active=True,
                        **service_settings,
                    )
                )

            # После переноса услуг в отдельную таблицу настройки храним одной строкой.
            if len(config_rows) > 1 or (config_rows and config_rows[0].services):
                base = config_rows[0]
                settings = {
                    "budget_min": base.budget_min,
                    "budget_max": base.budget_max,
                    "budget_step": base.budget_step,
                    "budget_presets": base.budget_presets,
                    "contact_methods": base.contact_methods,
                    "extra_config": base.extra_config,
                }
                db.query(AdminData).delete(synchronize_session=False)
                db.expunge_all()
                db.add(AdminData(id=1, services=[], **settings))
                db.flush()
                db.execute(
                    text("SELECT setval(pg_get_serial_sequence('admin_data', 'id'), 1, true)")
                )

        if not config_rows:
            _create_default_admin_data(db)

        db.commit()
    finally:
        db.close()
