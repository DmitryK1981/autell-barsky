from __future__ import annotations

import re
from typing import Any


HIGH_URGENCY_KEYWORDS = (
    "срочно",
    "сегодня",
    "немедленно",
    "asap",
    "горит",
    "до конца дня",
    "в течение 24",
    "в течение суток",
    "завтра",
    "как можно скорее",
    "экстренно",
    "прямо сейчас",
    "в течение 1 дня",
    "в течение одного дня",
)

MEDIUM_URGENCY_KEYWORDS = (
    "до конца недели",
    "на этой неделе",
    "в течение недели",
    "в течение 2",
    "в течение 3",
    "в течение 5",
    "2-3 дня",
    "3-5 дней",
    "несколько дней",
    "ближайшие дни",
    "к концу недели",
    "в ближайшее время",
)

LOW_URGENCY_KEYWORDS = (
    "не срочно",
    "не горит",
    "не к спеху",
    "не ASAP",
    "когда-нибудь",
    "когда нибудь",
    "не определил",
    "гибк",
    "позже",
    "в течение месяца",
    "в течение года",
    "нет дедлайна",
    "без срока",
    "не важно",
    "полгода",
    "через год",
    "просто интересуюсь",
    "узнаю стоимость",
    "узнать цену",
    "просто узнать",
)

HIGH_ROLES = (
    "собственник",
    "владелец",
    "основатель",
    "директор",
    "генеральный",
    "управляющий",
    "руководитель",
    "ceo",
    "президент",
    "партнер",
    "партнёр",
)

MID_ROLES = (
    "менеджер",
    "администратор",
    "маркетолог",
    "начальник",
    "координатор",
    "специалист",
)

LOW_ROLES = (
    "сотрудник",
    "исполнитель",
    "водитель",
    "частное лицо",
    "клиент",
    "стажер",
    "стажёр",
    "помощник",
)

HIGH_NICHES = (
    "автобизнес",
    "автосалон",
    "автопарк",
    "такси",
    "каршеринг",
    "логистика",
    "корпоратив",
    "детейлинг",
    "премиум",
    "аренда авто",
    "прокат авто",
    "транспортная",
)

MID_NICHES = (
    "частный клиент",
    "предприниматель",
    "бизнес",
    "сервис",
    "автомойка",
    "шиномонтаж",
    "автосервис",
)

CORPORATE_KEYWORDS = (
    "автобизнес",
    "автопарк",
    "такси",
    "каршеринг",
    "логистика",
    "корпоратив",
    "аренда авто",
    "прокат авто",
    "транспортная",
    "автосалон",
)

SCOPE_HIGH = (
    "автопарк",
    "весь парк",
    "10+",
    "несколько десятков",
    "серия",
    "крупный объем",
    "крупный объём",
    "большой объем",
    "большой объём",
    "полный комплекс",
    "под ключ",
    "весь автопарк",
)

SCOPE_MEDIUM = (
    "несколько",
    "комплекс",
    "2 авто",
    "два авто",
    "3 авто",
    "три авто",
    "4 авто",
    "5 авто",
)

PREMIUM_SERVICES = ("керами", "покраск")
MID_SERVICES = ("полировк", "химчистк")


def _norm(value: Any) -> str:
    return str(value or "").strip().lower().replace("ё", "е")


def _contains_any(text: str, keywords: tuple[str, ...]) -> bool:
    return any(keyword in text for keyword in keywords)


def _parse_budget(raw: Any) -> int | None:
    text = _norm(raw).replace("\xa0", " ")
    if not text:
        return None
    best = 0
    for match in re.finditer(r"(\d+(?:[.,]\d+)?)\s*(?:тыс|тысяч|к)\b", text):
        try:
            value = int(float(match.group(1).replace(",", ".")) * 1000)
            best = max(best, value)
        except ValueError:
            continue
    for match in re.finditer(r"\d[\d\s]*", text):
        digits = re.sub(r"\D", "", match.group(0))
        if digits:
            best = max(best, int(digits))
    return best if best > 0 else None


def _deadline_score(text: str) -> tuple[int, str | None]:
    deadline = _norm(text)
    if not deadline:
        return 0, None

    if _contains_any(deadline, LOW_URGENCY_KEYWORDS):
        return 0, "Гибкий или неопределённый срок"
    if _contains_any(deadline, HIGH_URGENCY_KEYWORDS):
        return 30, "Очень срочный срок"

    # «через N дней / недель», «до N дней»
    days_match = re.search(r"(\d+)\s*(?:дн|день|дня|сут)", deadline)
    weeks_match = re.search(r"(\d+)\s*недел", deadline)
    months_match = re.search(r"(\d+)\s*месяц", deadline)
    if weeks_match:
        days = int(weeks_match.group(1)) * 7
        if days <= 7:
            return 18, "Срок около недели"
        if days <= 14:
            return 10, "Срок около двух недель"
        if days <= 31:
            return 6, "Срок в течение месяца"
        return 0, "Длительный срок"
    if months_match:
        months = int(months_match.group(1))
        if months <= 1:
            return 6, "Срок в течение месяца"
        return 0, "Длительный срок"
    if days_match:
        days = int(days_match.group(1))
        if days <= 1:
            return 30, "Срок в течение суток"
        if days <= 3:
            return 22, "Срок 2–3 дня"
        if days <= 7:
            return 16, "Срок в течение недели"
        if days <= 14:
            return 10, "Срок около двух недель"
        if days <= 31:
            return 6, "Срок в течение месяца"
        return 0, "Длительный срок"

    if _contains_any(deadline, MEDIUM_URGENCY_KEYWORDS):
        return 18, "Срок в ближайшие дни"
    return 8, f"Указан срок: {deadline[:60]}"


def _budget_score(value: int | None) -> int:
    if value is None:
        return 0
    if value >= 300000:
        return 25
    if value >= 150000:
        return 21
    if value >= 80000:
        return 17
    if value >= 50000:
        return 13
    if value >= 25000:
        return 9
    if value >= 10000:
        return 5
    return 2


def _role_score(role: str) -> int:
    if _contains_any(role, HIGH_ROLES):
        return 15
    if _contains_any(role, MID_ROLES):
        return 8
    if _contains_any(role, LOW_ROLES):
        return 2
    return 0


def _scale_score(company_size: str, business_size: str) -> int:
    combined = f"{company_size} {business_size}"
    if "200+" in combined or _contains_any(combined, ("крупный", "крупное", "крупная")):
        return 10
    if "51" in combined or "средний" in combined:
        return 7
    if "11" in combined or "малый" in combined:
        return 4
    if "1–10" in combined or "1-10" in combined or "микро" in combined:
        return 2
    return 0


def _niche_score(niche: str) -> int:
    if _contains_any(niche, HIGH_NICHES):
        return 10
    if _contains_any(niche, MID_NICHES):
        return 5
    return 0


def _scope_score(task_volume: str, need_volume: str, task_type: str) -> int:
    combined = f"{task_volume} {need_volume} {task_type}"
    if _contains_any(combined, SCOPE_HIGH):
        return 10
    if _contains_any(combined, SCOPE_MEDIUM):
        return 7
    if combined.strip():
        return 3
    return 0


def _service_score(service: str) -> int:
    if _contains_any(service, PREMIUM_SERVICES):
        return 5
    if _contains_any(service, MID_SERVICES):
        return 5
    if service.strip():
        return 2
    return 0


def _engagement_score(phone: str, email: str, comments: str, need_volume: str, business_info: str) -> int:
    score = 0
    if phone and email:
        score += 3
    elif phone or email:
        score += 2
    if max(len(comments), len(need_volume), len(business_info)) >= 40:
        score += 2
    return min(5, score)


def analyze_lead(lead: Any) -> dict[str, Any]:
    result_deadline = _norm(getattr(lead, "result_deadline", ""))
    need_volume = _norm(getattr(lead, "need_volume", ""))
    comments = _norm(getattr(lead, "comments", ""))
    task_volume = _norm(getattr(lead, "task_volume", ""))

    deadline_points, deadline_reason = _deadline_score(result_deadline)
    combined_urgency_text = f"{need_volume} {comments} {task_volume}"
    if deadline_points < 30 and not _contains_any(combined_urgency_text, LOW_URGENCY_KEYWORDS):
        if _contains_any(combined_urgency_text, HIGH_URGENCY_KEYWORDS):
            deadline_points = 30
            deadline_reason = "Срочность указана в описании задачи"
        elif deadline_points < 18 and _contains_any(combined_urgency_text, MEDIUM_URGENCY_KEYWORDS):
            deadline_points = 18
            deadline_reason = "Срок в ближайшие дни (из описания задачи)"

    budget_value = _parse_budget(getattr(lead, "budget", ""))
    budget_points = _budget_score(budget_value)

    role = _norm(getattr(lead, "role_in_company", ""))
    role_points = _role_score(role)

    company_size = _norm(getattr(lead, "company_size", ""))
    business_size = _norm(getattr(lead, "business_size", ""))
    scale_points = _scale_score(company_size, business_size)

    niche = _norm(getattr(lead, "business_niche", ""))
    niche_points = _niche_score(niche)

    scope_points = _scope_score(task_volume, need_volume, _norm(getattr(lead, "task_type", "")))

    service = _norm(getattr(lead, "interested_product", ""))
    service_points = _service_score(service)

    phone = _norm(getattr(lead, "phone", ""))
    email = _norm(getattr(lead, "email", ""))
    engagement_points = _engagement_score(
        phone,
        email,
        _norm(getattr(lead, "comments", "")),
        _norm(getattr(lead, "need_volume", "")),
        _norm(getattr(lead, "business_info", "")),
    )

    factors = {
        "deadline": deadline_points,
        "budget": budget_points,
        "role": role_points,
        "scale": scale_points,
        "niche": niche_points,
        "scope": scope_points,
        "service": service_points,
        "engagement": engagement_points,
    }
    score = min(100, sum(factors.values()))

    if deadline_points >= 25:
        urgency = "high"
        urgency_label = "Срочная"
    elif deadline_points >= 10:
        urgency = "medium"
        urgency_label = "Средняя"
    else:
        urgency = "low"
        urgency_label = "Не срочная"

    if score >= 65:
        temperature = "hot"
        temperature_label = "Горячий"
    elif score >= 38:
        temperature = "warm"
        temperature_label = "Тёплый"
    else:
        temperature = "cold"
        temperature_label = "Холодный"

    combined_niche = f"{niche} {company_size} {business_size}"
    is_corporate = _contains_any(niche, CORPORATE_KEYWORDS) or _contains_any(
        f"{company_size} {business_size}", ("200+", "51–200", "51-200", "крупный", "средний")
    )
    is_premium = budget_value is not None and budget_value >= 150000 or _contains_any(
        f"{service} {niche}", ("керами", "покраск", "премиум")
    )

    if is_corporate:
        department = "Корпоративный отдел"
    elif is_premium:
        department = "Премиум-отдел детейлинга"
    elif urgency == "high":
        department = "Отдел срочных заказов"
    elif temperature == "cold":
        department = "Отдел клиентского сервиса"
    else:
        department = "Отдел детейлинга"

    manager_needed = bool(
        temperature == "hot"
        or score >= 55
        or (budget_value is not None and budget_value >= 150000)
        or department in ("Корпоративный отдел", "Премиум-отдел детейлинга")
    )

    if temperature == "hot" or urgency == "high":
        recommended_action = "Связаться в течение 15 минут и назначить персонального менеджера"
    elif temperature == "warm":
        recommended_action = "Связаться в ближайшее рабочее время и уточнить детали"
    else:
        recommended_action = "Отправить информацию и добавить в прогрев"

    reasons: list[str] = []
    if deadline_points > 0:
        reasons.append(f"{deadline_reason or 'Срок выполнения'}: +{deadline_points}")
    if budget_points > 0:
        reasons.append(f"Бюджет {budget_value:,} ₽: +{budget_points}".replace(",", " "))
    if role_points > 0:
        reasons.append(f"Роль в компании «{role}»: +{role_points}")
    if scale_points > 0:
        reasons.append(f"Масштаб бизнеса: +{scale_points}")
    if niche_points > 0:
        reasons.append(f"Перспективная ниша «{niche}»: +{niche_points}")
    if scope_points > 0:
        reasons.append(f"Объём задачи: +{scope_points}")
    if service_points > 0:
        reasons.append(f"Услуга «{service}»: +{service_points}")
    if engagement_points > 0:
        reasons.append(f"Полнота контактов и описания: +{engagement_points}")

    return {
        "score": score,
        "temperature": temperature,
        "temperature_label": temperature_label,
        "urgency": urgency,
        "urgency_label": urgency_label,
        "manager_needed": manager_needed,
        "department": department,
        "recommended_action": recommended_action,
        "reasons": reasons,
        "factors": factors,
        "budget_value": budget_value,
        "priority_score": min(100, score + (5 if urgency == "high" else 0)),
    }
