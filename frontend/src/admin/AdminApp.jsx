import { useCallback, useEffect, useMemo, useState } from 'react'
import './admin.css'

const TOKEN_KEY = 'autell_admin_token'

const LEAD_FIELDS = [
  ['first_name', 'Имя'],
  ['last_name', 'Фамилия'],
  ['patronymic', 'Отчество'],
  ['phone', 'Телефон'],
  ['email', 'Email'],
  ['preferred_contact', 'Предпочтительный способ связи'],
  ['convenient_time', 'Удобное время для звонка'],
  ['interested_product', 'Интересующая услуга'],
  ['task_type', 'Тип задачи'],
  ['budget', 'Бюджет'],
  ['business_niche', 'Сфера деятельности'],
  ['business_size', 'Масштаб бизнеса'],
  ['company_size', 'Размер компании'],
  ['role_in_company', 'Роль в компании'],
  ['task_volume', 'Объём задачи'],
  ['result_deadline', 'Желаемый срок'],
  ['need_volume', 'Необходимый объём / пожелания'],
  ['business_info', 'Дополнительно о бизнесе или автомобиле'],
  ['comments', 'Комментарии'],
]

async function apiRequest(path, { token, method = 'GET', body } = {}) {
  const headers = {}
  if (body !== undefined) headers['Content-Type'] = 'application/json'
  if (token) headers.Authorization = `Bearer ${token}`

  let response
  try {
    response = await fetch(`/api${path}`, {
      method,
      headers,
      body: body !== undefined ? JSON.stringify(body) : undefined,
    })
  } catch {
    const error = new Error('Нет соединения с сервером')
    error.status = 0
    throw error
  }

  if (response.status === 204) return null

  let data = null
  try {
    data = await response.json()
  } catch {
    data = null
  }

  if (!response.ok) {
    let detail = `Ошибка запроса (${response.status})`
    if (typeof data?.detail === 'string') detail = data.detail
    else if (Array.isArray(data?.detail)) {
      detail = data.detail
        .map((item) => {
          const field = Array.isArray(item.loc) ? item.loc.slice(-1)[0] : ''
          return field ? `${field}: ${item.msg || ''}` : item.msg || String(item)
        })
        .join('; ')
    }
    const error = new Error(detail)
    error.status = response.status
    throw error
  }

  return data
}

const formatDateTime = (value) => {
  if (!value) return '—'
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return '—'
  return new Intl.DateTimeFormat('ru-RU', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  }).format(date)
}

const formatDateShort = (value) => {
  if (!value) return '—'
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return '—'
  return new Intl.DateTimeFormat('ru-RU', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  }).format(date)
}

const formatMoney = (value) =>
  new Intl.NumberFormat('ru-RU').format(Math.round(Number(value) || 0))

const listToLines = (list) => {
  if (!Array.isArray(list)) return ''
  return list
    .map((item) => {
      if (typeof item === 'string') return item
      if (item && typeof item === 'object') {
        const value = item.name ?? item.title ?? item.label ?? Object.values(item)[0]
        if (typeof value === 'string') return value
        try {
          return JSON.stringify(item)
        } catch {
          return String(item)
        }
      }
      return item == null ? '' : String(item)
    })
    .filter((line) => line.trim() !== '')
    .join('\n')
}

const linesToList = (text) =>
  (text || '')
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter(Boolean)

const formatDuration = (seconds) => {
  const total = Math.max(0, Math.round(Number(seconds) || 0))
  const minutes = Math.floor(total / 60)
  const rest = total % 60
  if (minutes === 0) return `${rest} сек`
  return `${minutes} мин ${String(rest).padStart(2, '0')} сек`
}

const pad2 = (value) => String(value).padStart(2, '0')

const toDateTimeLocalValue = (value) => {
  if (!value) return ''
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return ''
  return `${date.getFullYear()}-${pad2(date.getMonth() + 1)}-${pad2(date.getDate())}T${pad2(
    date.getHours(),
  )}:${pad2(date.getMinutes())}:${pad2(date.getSeconds())}`
}

const fromDateTimeLocalValue = (value) => {
  if (!value) return undefined
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return undefined
  return date.toISOString()
}

const clientName = (lead) => {
  const parts = [lead.last_name, lead.first_name, lead.patronymic].filter(Boolean)
  return parts.length ? parts.join(' ') : 'Без имени'
}

const sortServices = (items) =>
  [...items].sort((a, b) => {
    if (a.sort_order !== b.sort_order) return a.sort_order - b.sort_order
    return a.id - b.id
  })

const sortLeads = (items) =>
  [...items].sort((a, b) => {
    const priorityA = a.analysis?.priority_score ?? 0
    const priorityB = b.analysis?.priority_score ?? 0
    if (priorityB !== priorityA) return priorityB - priorityA
    return new Date(b.created_at).getTime() - new Date(a.created_at).getTime()
  })

const phoneDigits = (phone) => String(phone || '').replace(/\D/g, '')

function AdminIcon({ name }) {
  const common = {
    width: 20,
    height: 20,
    viewBox: '0 0 24 24',
    fill: 'none',
    stroke: 'currentColor',
    strokeWidth: 1.8,
    strokeLinecap: 'round',
    strokeLinejoin: 'round',
    'aria-hidden': true,
  }
  if (name === 'grid') {
    return (
      <svg {...common}>
        <rect x="3" y="3" width="7" height="7" rx="1.5" />
        <rect x="14" y="3" width="7" height="7" rx="1.5" />
        <rect x="3" y="14" width="7" height="7" rx="1.5" />
        <rect x="14" y="14" width="7" height="7" rx="1.5" />
      </svg>
    )
  }
  if (name === 'services') {
    return (
      <svg {...common}>
        <path d="M12 3l2.6 5.3 5.9.9-4.2 4.1 1 5.8L12 16.4 6.7 19.1l1-5.8L3.5 9.2l5.9-.9L12 3z" />
      </svg>
    )
  }
  if (name === 'leads') {
    return (
      <svg {...common}>
        <path d="M4 5h16v14H4z" />
        <path d="M4 7l8 6 8-6" />
      </svg>
    )
  }
  if (name === 'plus') {
    return (
      <svg {...common}>
        <path d="M12 5v14M5 12h14" />
      </svg>
    )
  }
  if (name === 'edit') {
    return (
      <svg {...common}>
        <path d="M4 20h4l10-10-4-4L4 16v4z" />
        <path d="M13.5 6.5l4 4" />
      </svg>
    )
  }
  if (name === 'trash') {
    return (
      <svg {...common}>
        <path d="M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13" />
      </svg>
    )
  }
  if (name === 'refresh') {
    return (
      <svg {...common}>
        <path d="M20 11a8 8 0 10-2.3 5.7" />
        <path d="M20 5v6h-6" />
      </svg>
    )
  }
  if (name === 'download') {
    return (
      <svg {...common}>
        <path d="M12 4v11M7 11l5 5 5-5M5 20h14" />
      </svg>
    )
  }
  if (name === 'logout') {
    return (
      <svg {...common}>
        <path d="M10 4H5v16h5M14 8l4 4-4 4M8 12h10" />
      </svg>
    )
  }
  if (name === 'up') {
    return (
      <svg {...common}>
        <path d="M6 15l6-6 6 6" />
      </svg>
    )
  }
  if (name === 'down') {
    return (
      <svg {...common}>
        <path d="M6 9l6 6 6-6" />
      </svg>
    )
  }
  if (name === 'chart') {
    return (
      <svg {...common}>
        <path d="M4 20V10M10 20V4M16 20V13M21 20H3" />
      </svg>
    )
  }
  if (name === 'close') {
    return (
      <svg {...common}>
        <path d="M6 6l12 12M18 6L6 18" />
      </svg>
    )
  }
  return null
}

function Toast({ toast, onClose }) {
  useEffect(() => {
    if (!toast) return undefined
    const timer = setTimeout(onClose, 3800)
    return () => clearTimeout(timer)
  }, [toast, onClose])

  if (!toast) return null
  return (
    <div className={`adm-toast adm-toast-${toast.type}`} role="status">
      <span>{toast.message}</span>
      <button type="button" onClick={onClose} aria-label="Закрыть уведомление">
        ×
      </button>
    </div>
  )
}

function AuthScreen({ authStatus, onSuccess }) {
  const [mode, setMode] = useState('login')
  const [username, setUsername] = useState('')
  const [password, setPassword] = useState('')
  const [confirmPassword, setConfirmPassword] = useState('')
  const [showPassword, setShowPassword] = useState(false)
  const [error, setError] = useState('')
  const [submitting, setSubmitting] = useState(false)

  useEffect(() => {
    if (mode === 'register' && !authStatus.registration_open) {
      setMode('login')
    }
  }, [mode, authStatus.registration_open])

  const switchMode = (nextMode) => {
    setMode(nextMode)
    setError('')
    setPassword('')
    setConfirmPassword('')
  }

  const handleSubmit = async (event) => {
    event.preventDefault()
    setError('')
    const trimmedUsername = username.trim()

    if (mode === 'register') {
      if (!authStatus.registration_open) {
        setError('Регистрация закрыта: администратор уже существует')
        return
      }
      if (trimmedUsername.length < 3) {
        setError('Логин должен содержать минимум 3 символа')
        return
      }
      if (/\s/.test(trimmedUsername)) {
        setError('Логин не должен содержать пробелы')
        return
      }
      if (password.length < 8) {
        setError('Пароль должен содержать минимум 8 символов')
        return
      }
      if (password !== confirmPassword) {
        setError('Пароли не совпадают')
        return
      }
    } else {
      if (!trimmedUsername || !password) {
        setError('Введите логин и пароль')
        return
      }
    }

    setSubmitting(true)
    try {
      const endpoint = mode === 'register' ? '/auth/register' : '/auth/login'
      const result = await apiRequest(endpoint, {
        method: 'POST',
        body: { username: trimmedUsername, password },
      })
      onSuccess(result)
    } catch (requestError) {
      setError(requestError.message)
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <div className="adm-auth-page">
      <div className="adm-auth-card">
        <div className="adm-auth-brand">
          <span className="adm-brand-mark">AB</span>
          <div>
            <div className="adm-auth-brand-name">Autell Barsky</div>
            <div className="adm-auth-brand-sub">Панель администратора</div>
          </div>
        </div>

        <h1 className="adm-auth-title">
          {mode === 'login' ? 'Вход в панель управления' : 'Регистрация администратора'}
        </h1>

        {!authStatus.has_admins && (
          <div className="adm-auth-notice">
            В системе пока нет администраторов. Создайте первую учётную запись.
          </div>
        )}
        {authStatus.has_admins && mode === 'register' && (
          <div className="adm-auth-notice adm-auth-notice-warn">
            Регистрация доступна только для первого администратора.
          </div>
        )}

        {error && (
          <div className="adm-form-error" role="alert">
            {error}
          </div>
        )}

        <form className="adm-auth-form" onSubmit={handleSubmit} noValidate>
          <label className="adm-field">
            <span className="adm-label">Логин</span>
            <input
              type="text"
              autoComplete="username"
              value={username}
              onChange={(event) => setUsername(event.target.value)}
              placeholder="admin"
              autoFocus
            />
          </label>

          <label className="adm-field">
            <span className="adm-label">Пароль</span>
            <div className="adm-password-wrap">
              <input
                type={showPassword ? 'text' : 'password'}
                autoComplete={mode === 'register' ? 'new-password' : 'current-password'}
                value={password}
                onChange={(event) => setPassword(event.target.value)}
                placeholder={mode === 'register' ? 'Минимум 8 символов' : '••••••••'}
              />
              <button
                type="button"
                className="adm-password-toggle"
                onClick={() => setShowPassword((prev) => !prev)}
              >
                {showPassword ? 'Скрыть' : 'Показать'}
              </button>
            </div>
          </label>

          {mode === 'register' && (
            <label className="adm-field">
              <span className="adm-label">Повторите пароль</span>
              <input
                type={showPassword ? 'text' : 'password'}
                autoComplete="new-password"
                value={confirmPassword}
                onChange={(event) => setConfirmPassword(event.target.value)}
                placeholder="Повторите пароль"
              />
            </label>
          )}

          <button type="submit" className="adm-btn adm-btn-primary adm-btn-block" disabled={submitting}>
            {submitting
              ? 'Подождите…'
              : mode === 'login'
                ? 'Войти'
                : 'Создать администратора'}
          </button>
        </form>

        {authStatus.registration_open && mode === 'login' && (
          <button
            type="button"
            className="adm-btn adm-btn-ghost adm-btn-block"
            onClick={() => switchMode('register')}
          >
            Зарегистрироваться
          </button>
        )}

        {mode === 'register' && (
          <button
            type="button"
            className="adm-link-btn"
            onClick={() => switchMode('login')}
          >
            ← Вернуться ко входу
          </button>
        )}
      </div>
    </div>
  )
}

function ServiceModal({ service, onClose, onSave }) {
  const initialCreatedAt = toDateTimeLocalValue(service?.created_at)
  const initialUpdatedAt = toDateTimeLocalValue(service?.updated_at)
  const [serviceId, setServiceId] = useState(service?.id != null ? String(service.id) : '')
  const [name, setName] = useState(service?.name ?? '')
  const [description, setDescription] = useState(service?.description ?? '')
  const [sortOrder, setSortOrder] = useState(
    service?.sort_order != null ? String(service.sort_order) : '',
  )
  const [isActive, setIsActive] = useState(service?.is_active ?? true)
  const [budgetMin, setBudgetMin] = useState(String(service?.budget_min ?? 0))
  const [budgetMax, setBudgetMax] = useState(String(service?.budget_max ?? 1000000))
  const [budgetStep, setBudgetStep] = useState(String(service?.budget_step ?? 1000))
  const [budgetPresets, setBudgetPresets] = useState(listToLines(service?.budget_presets))
  const [contactMethods, setContactMethods] = useState(listToLines(service?.contact_methods))
  const [extraConfig, setExtraConfig] = useState(
    JSON.stringify(service?.extra_config ?? {}, null, 2),
  )
  const [createdAt, setCreatedAt] = useState(initialCreatedAt)
  const [updatedAt, setUpdatedAt] = useState(initialUpdatedAt)
  const [error, setError] = useState('')
  const [saving, setSaving] = useState(false)

  const handleSubmit = async (event) => {
    event.preventDefault()
    if (!name.trim()) {
      setError('Укажите название услуги')
      return
    }
    let parsedOrder
    if (sortOrder.trim() !== '') {
      parsedOrder = Number(sortOrder)
      if (!Number.isInteger(parsedOrder) || parsedOrder < 0) {
        setError('Порядковый номер должен быть целым неотрицательным числом')
        return
      }
    }
    let parsedId
    if (serviceId.trim() !== '') {
      parsedId = Number(serviceId)
      if (!Number.isInteger(parsedId) || parsedId < 1) {
        setError('ID должен быть целым положительным числом')
        return
      }
    }
    const parsedMin = Number(budgetMin)
    const parsedMax = Number(budgetMax)
    const parsedStep = Number(budgetStep)
    if (!Number.isInteger(parsedMin) || parsedMin < 0) {
      setError('Минимальный бюджет должен быть целым неотрицательным числом')
      return
    }
    if (!Number.isInteger(parsedMax) || parsedMax <= parsedMin) {
      setError('Максимальный бюджет должен быть целым числом больше минимального')
      return
    }
    if (!Number.isInteger(parsedStep) || parsedStep < 1) {
      setError('Шаг бюджета должен быть целым положительным числом')
      return
    }
    let parsedExtraConfig
    try {
      parsedExtraConfig = extraConfig.trim() === '' ? {} : JSON.parse(extraConfig)
      if (
        parsedExtraConfig === null ||
        typeof parsedExtraConfig !== 'object' ||
        Array.isArray(parsedExtraConfig)
      ) {
        throw new Error()
      }
    } catch {
      setError('Дополнительная конфигурация должна быть корректным JSON-объектом')
      return
    }
    setSaving(true)
    setError('')
    try {
      const payload = {
        name: name.trim(),
        description: description.trim(),
        is_active: isActive,
        budget_min: parsedMin,
        budget_max: parsedMax,
        budget_step: parsedStep,
        budget_presets: linesToList(budgetPresets),
        contact_methods: linesToList(contactMethods),
        extra_config: parsedExtraConfig,
      }
      if (parsedOrder !== undefined) payload.sort_order = parsedOrder

      if (!service) {
        if (parsedId !== undefined) payload.id = parsedId
        const createdIso = fromDateTimeLocalValue(createdAt)
        if (createdIso) payload.created_at = createdIso
        const updatedIso = fromDateTimeLocalValue(updatedAt)
        if (updatedIso) payload.updated_at = updatedIso
      } else {
        if (parsedId !== undefined && parsedId !== service.id) payload.id = parsedId
        if (createdAt !== initialCreatedAt) {
          const createdIso = fromDateTimeLocalValue(createdAt)
          if (createdIso) payload.created_at = createdIso
        }
        if (updatedAt !== initialUpdatedAt) {
          const updatedIso = fromDateTimeLocalValue(updatedAt)
          if (updatedIso) payload.updated_at = updatedIso
        }
      }

      await onSave(payload)
      onClose()
    } catch (saveError) {
      setError(saveError.message)
    } finally {
      setSaving(false)
    }
  }

  return (
    <div className="adm-modal-backdrop" onMouseDown={(event) => event.target === event.currentTarget && onClose()}>
      <div className="adm-modal adm-modal-wide" role="dialog" aria-modal="true" aria-label={service ? 'Редактирование услуги' : 'Новая услуга'}>
        <div className="adm-modal-head">
          <h2>{service ? 'Редактировать услугу' : 'Добавить услугу'}</h2>
          <button type="button" className="adm-icon-btn" onClick={onClose} aria-label="Закрыть">
            <AdminIcon name="close" />
          </button>
        </div>
        <form onSubmit={handleSubmit} className="adm-modal-body" noValidate>
          {error && <div className="adm-form-error" role="alert">{error}</div>}
          <label className="adm-field">
            <span className="adm-label">Название услуги *</span>
            <input
              type="text"
              value={name}
              onChange={(event) => setName(event.target.value)}
              placeholder="Например, Полировка фар"
              maxLength={255}
              autoFocus
            />
          </label>
          <label className="adm-field">
            <span className="adm-label">Описание</span>
            <textarea
              rows={3}
              value={description}
              onChange={(event) => setDescription(event.target.value)}
              placeholder="Необязательное описание услуги"
              maxLength={5000}
            />
          </label>
          <div className="adm-modal-section-title">Параметры бюджета</div>
          <div className="adm-modal-row adm-modal-row-3">
            <label className="adm-field">
              <span className="adm-label">Бюджет от, ₽</span>
              <input
                type="number"
                min="0"
                step="1"
                value={budgetMin}
                onChange={(event) => setBudgetMin(event.target.value)}
              />
            </label>
            <label className="adm-field">
              <span className="adm-label">Бюджет до, ₽</span>
              <input
                type="number"
                min="1"
                step="1"
                value={budgetMax}
                onChange={(event) => setBudgetMax(event.target.value)}
              />
            </label>
            <label className="adm-field">
              <span className="adm-label">Шаг, ₽</span>
              <input
                type="number"
                min="1"
                step="1"
                value={budgetStep}
                onChange={(event) => setBudgetStep(event.target.value)}
              />
            </label>
          </div>
          <label className="adm-field">
            <span className="adm-label">Пресеты бюджета (по одному на строку)</span>
            <textarea
              rows={2}
              value={budgetPresets}
              onChange={(event) => setBudgetPresets(event.target.value)}
              placeholder={'25 000 ₽\n50 000 ₽'}
            />
          </label>
          <label className="adm-field">
            <span className="adm-label">Способы связи (по одному на строку)</span>
            <textarea
              rows={3}
              value={contactMethods}
              onChange={(event) => setContactMethods(event.target.value)}
              placeholder={'Телефон\nWhatsApp\nTelegram\nEmail'}
            />
          </label>
          <label className="adm-field">
            <span className="adm-label">Дополнительная конфигурация (JSON)</span>
            <textarea
              rows={3}
              className="adm-code-input"
              value={extraConfig}
              onChange={(event) => setExtraConfig(event.target.value)}
              placeholder="{}"
            />
          </label>
          <div className="adm-modal-row">
            <label className="adm-field">
              <span className="adm-label">ID</span>
              <input
                type="number"
                min="1"
                step="1"
                value={serviceId}
                onChange={(event) => setServiceId(event.target.value)}
                placeholder="Авто"
              />
            </label>
            <label className="adm-field">
              <span className="adm-label">Порядок</span>
              <input
                type="number"
                min="0"
                step="1"
                value={sortOrder}
                onChange={(event) => setSortOrder(event.target.value)}
                placeholder="Авто"
              />
            </label>
          </div>
          <div className="adm-modal-row">
            <label className="adm-field">
              <span className="adm-label">Создана</span>
              <input
                type="datetime-local"
                step="1"
                value={createdAt}
                onChange={(event) => setCreatedAt(event.target.value)}
              />
            </label>
            <label className="adm-field">
              <span className="adm-label">Обновлена</span>
              <input
                type="datetime-local"
                step="1"
                value={updatedAt}
                onChange={(event) => setUpdatedAt(event.target.value)}
              />
            </label>
          </div>
          <label className="adm-checkbox">
            <input
              type="checkbox"
              checked={isActive}
              onChange={(event) => setIsActive(event.target.checked)}
            />
            <span>Показывать на сайте</span>
          </label>
          <p className="adm-field-hint">
            Пустые служебные поля (ID, даты) заполняются автоматически.
          </p>
          <div className="adm-modal-actions">
            <button type="button" className="adm-btn adm-btn-ghost" onClick={onClose}>
              Отмена
            </button>
            <button type="submit" className="adm-btn adm-btn-primary" disabled={saving}>
              {saving ? 'Сохранение…' : 'Сохранить'}
            </button>
          </div>
        </form>
      </div>
    </div>
  )
}

function ConfirmDialog({ title, text, confirmLabel, onConfirm, onClose, busy }) {
  return (
    <div className="adm-modal-backdrop" onMouseDown={(event) => event.target === event.currentTarget && onClose()}>
      <div className="adm-modal adm-modal-small" role="alertdialog" aria-modal="true" aria-label={title}>
        <div className="adm-modal-head">
          <h2>{title}</h2>
          <button type="button" className="adm-icon-btn" onClick={onClose} aria-label="Закрыть">
            <AdminIcon name="close" />
          </button>
        </div>
        <div className="adm-modal-body">
          <p className="adm-confirm-text">{text}</p>
          <div className="adm-modal-actions">
            <button type="button" className="adm-btn adm-btn-ghost" onClick={onClose}>
              Отмена
            </button>
            <button type="button" className="adm-btn adm-btn-danger" onClick={onConfirm} disabled={busy}>
              {busy ? 'Удаление…' : confirmLabel}
            </button>
          </div>
        </div>
      </div>
    </div>
  )
}

function LeadDrawer({ lead, metrics, metricsState, onClose, onDelete }) {
  if (!lead) return null
  const fields = LEAD_FIELDS.filter(([key]) => {
    const value = lead[key]
    return value !== null && value !== undefined && String(value).trim() !== ''
  })

  return (
    <div className="adm-modal-backdrop" onMouseDown={(event) => event.target === event.currentTarget && onClose()}>
      <aside className="adm-drawer" role="dialog" aria-modal="true" aria-label="Детали заявки">
        <div className="adm-modal-head">
          <div>
            <h2>Заявка #{lead.id}</h2>
            <p className="adm-drawer-sub">Получена {formatDateTime(lead.created_at)}</p>
          </div>
          <button type="button" className="adm-icon-btn" onClick={onClose} aria-label="Закрыть">
            <AdminIcon name="close" />
          </button>
        </div>
        <div className="adm-drawer-body">
          {lead.analysis && (
            <section className="adm-lead-analysis">
              <div className="adm-analysis-top">
                <span className={`adm-temp-badge adm-temp-badge-lg adm-temp-${lead.analysis.temperature}`}>
                  <span className="adm-temp-dot" />
                  {lead.analysis.temperature_label}
                </span>
                <span className={`adm-urgency-badge adm-urgency-${lead.analysis.urgency}`}>
                  {lead.analysis.urgency_label}
                </span>
                <span className="adm-score-note">
                  Оценка: <strong>{lead.analysis.score}</strong> / 100
                </span>
              </div>
              <div className="adm-analysis-grid">
                <div>
                  <span>Персональный менеджер</span>
                  <strong>{lead.analysis.manager_needed ? 'Нужен' : 'Не требуется'}</strong>
                </div>
                <div>
                  <span>Отдел</span>
                  <strong>{lead.analysis.department}</strong>
                </div>
              </div>
              {lead.analysis.recommended_action && (
                <p className="adm-analysis-action">
                  <strong>Рекомендация:</strong> {lead.analysis.recommended_action}
                </p>
              )}
              {Array.isArray(lead.analysis.reasons) && lead.analysis.reasons.length > 0 && (
                <ul className="adm-reasons">
                  {lead.analysis.reasons.map((reason, index) => (
                    <li key={index}>{reason}</li>
                  ))}
                </ul>
              )}
            </section>
          )}

          {(lead.phone || lead.email) && (
            <div className="adm-contact-actions">
              {lead.phone && (
                <a className="adm-btn adm-btn-primary adm-btn-small" href={`tel:${lead.phone}`}>
                  Позвонить
                </a>
              )}
              {lead.phone && phoneDigits(lead.phone).length >= 10 && (
                <a
                  className="adm-btn adm-btn-ghost adm-btn-small"
                  href={`https://wa.me/${phoneDigits(lead.phone)}`}
                  target="_blank"
                  rel="noreferrer"
                >
                  WhatsApp
                </a>
              )}
              {lead.email && (
                <a className="adm-btn adm-btn-ghost adm-btn-small" href={`mailto:${lead.email}`}>
                  Написать email
                </a>
              )}
            </div>
          )}

          <h3 className="adm-subtitle">Данные клиента</h3>
          {fields.length === 0 ? (
            <p className="adm-muted">Клиент не заполнил дополнительные данные.</p>
          ) : (
            <dl className="adm-detail-list">
              {fields.map(([key, label]) => (
                <div key={key}>
                  <dt>{label}</dt>
                  <dd>{String(lead[key])}</dd>
                </div>
              ))}
            </dl>
          )}

          <h3 className="adm-subtitle">Поведение на сайте</h3>
          {metricsState === 'loading' && <p className="adm-muted">Загружаем метрики…</p>}
          {metricsState === 'missing' && (
            <p className="adm-muted">Для этой заявки метрики не собирались.</p>
          )}
          {metricsState === 'error' && (
            <p className="adm-muted">Не удалось загрузить метрики.</p>
          )}
          {metricsState === 'ready' && metrics && (
            <div className="adm-metrics-grid">
              <div className="adm-metric-box">
                <span>Время на сайте</span>
                <strong>{formatDuration(metrics.time_spent_seconds)}</strong>
              </div>
              <div className="adm-metric-box">
                <span>Возвращений</span>
                <strong>{metrics.return_count}</strong>
              </div>
              <div className="adm-metric-box">
                <span>Кликов</span>
                <strong>{Array.isArray(metrics.button_clicks) ? metrics.button_clicks.length : 0}</strong>
              </div>
              <div className="adm-metric-box">
                <span>Посещений</span>
                <strong>{Array.isArray(metrics.page_visits) ? metrics.page_visits.length : 0}</strong>
              </div>
              {Array.isArray(metrics.button_clicks) && metrics.button_clicks.length > 0 && (
                <div className="adm-metric-wide">
                  <span>Нажатия</span>
                  <div className="adm-tag-list">
                    {metrics.button_clicks.map((click, index) => (
                      <span className="adm-tag" key={index}>
                        {typeof click === 'string' ? click : JSON.stringify(click)}
                      </span>
                    ))}
                  </div>
                </div>
              )}
              {metrics.technical_info && Object.keys(metrics.technical_info).length > 0 && (
                <div className="adm-metric-wide">
                  <span>Техническая информация</span>
                  <pre className="adm-json">{JSON.stringify(metrics.technical_info, null, 2)}</pre>
                </div>
              )}
            </div>
          )}

          <div className="adm-drawer-footer">
            <button
              type="button"
              className="adm-btn adm-btn-danger-outline"
              onClick={() => onDelete(lead)}
            >
              <AdminIcon name="trash" />
              Удалить заявку
            </button>
          </div>
        </div>
      </aside>
    </div>
  )
}

function HeatmapView({ heatmap }) {
  if (!heatmap || !heatmap.total_points || !heatmap.cells || heatmap.cells.length === 0) {
    return (
      <div className="adm-empty">
        <p>Пока нет данных о движении курсора</p>
        <span>Откройте основную страницу сайта и подвигайте мышью — точки появятся в течение минуты.</span>
      </div>
    )
  }

  const width = 640
  const height = 400
  const cols = heatmap.cols || 64
  const rows = heatmap.rows || 40
  const cellW = width / cols
  const cellH = height / rows
  const maxCount = Math.max(1, heatmap.max_count || 1)
  const sortedCells = [...heatmap.cells].sort((a, b) => a.count - b.count)

  const heatColor = (ratio) => {
    const r = Math.round(233 + (192 - 233) * ratio)
    const g = Math.round(215 + (57 - 215) * ratio)
    const b = Math.round(176 + (43 - 176) * ratio)
    return `rgb(${r}, ${g}, ${b})`
  }

  return (
    <div className="adm-heatmap-wrap">
      <div className="adm-heatmap-stage">
        <svg
          viewBox={`0 0 ${width} ${height}`}
          className="adm-heatmap-svg"
          role="img"
          aria-label="Тепловая карта движений курсора"
        >
          <rect x="0" y="0" width={width} height={height} rx="18" fill="#1f1812" />
          {Array.from({ length: 9 }).map((_, index) => {
            const x = ((index + 1) * width) / 10
            const y = ((index + 1) * height) / 10
            return (
              <g key={index} stroke="rgba(255,255,255,0.06)" strokeWidth="1">
                <line x1={x} y1="0" x2={x} y2={height} />
                <line x1="0" y1={y} x2={width} y2={y} />
              </g>
            )
          })}
          {sortedCells.map((cell) => {
            const ratio = Math.min(1, cell.count / maxCount)
            const cx = (cell.x + 0.5) * cellW
            const cy = (cell.y + 0.5) * cellH
            const radius = 3 + Math.sqrt(ratio) * 18
            const opacity = 0.32 + ratio * 0.6
            const xPercent = Math.round(((cell.x + 0.5) / cols) * 100)
            const yPercent = Math.round(((cell.y + 0.5) / rows) * 100)
            return (
              <circle
                key={`${cell.x}-${cell.y}`}
                cx={cx}
                cy={cy}
                r={radius}
                fill={heatColor(ratio)}
                fillOpacity={opacity}
                stroke={heatColor(ratio)}
                strokeOpacity={Math.min(0.9, opacity + 0.15)}
                strokeWidth="0.6"
                style={{ mixBlendMode: 'screen' }}
              >
                <title>{`X: ${xPercent}% · Y: ${yPercent}% — ${cell.count} замеров`}</title>
              </circle>
            )
          })}
        </svg>
      </div>
      <div className="adm-heatmap-meta">
        <span>
          Замеров курсора: <strong>{heatmap.total_points}</strong>
        </span>
        <span>
          Активных областей: <strong>{heatmap.cells.length}</strong>
        </span>
        <span className="adm-heat-legend">
          <span>меньше</span>
          <span className="adm-heat-legend-bar" />
          <span>больше</span>
        </span>
      </div>
    </div>
  )
}

function StatisticsModal({ data, loading, error, period, onPeriodChange, onClose, onRefresh }) {
  const heatmap = data?.heatmaps?.[period]
  const dayCards = [
    ['day', 'За последние сутки'],
    ['week', 'За последнюю неделю'],
    ['month', 'За последний месяц'],
  ]

  return (
    <div className="adm-stats-overlay" role="dialog" aria-modal="true" aria-label="Статистика пользователей">
      <div className="adm-stats-screen">
        <header className="adm-stats-header">
          <div>
            <h2>Статистика пользователей</h2>
            <p>Поведение посетителей на странице заказа услуги</p>
          </div>
          <div className="adm-topbar-actions">
            <button
              type="button"
              className="adm-btn adm-btn-ghost adm-btn-small"
              onClick={onRefresh}
              disabled={loading}
            >
              <AdminIcon name="refresh" />
              {loading ? 'Загрузка…' : 'Обновить'}
            </button>
            <button type="button" className="adm-btn adm-btn-ghost adm-btn-small" onClick={onClose}>
              <AdminIcon name="close" />
              Закрыть
            </button>
          </div>
        </header>

        <div className="adm-stats-body">
          {error && (
            <div className="adm-form-error" role="alert">
              {error}
            </div>
          )}

          {loading && !data && (
            <div className="adm-stats-loading">
              <span className="adm-spinner" aria-hidden="true" />
              <p>Собираем статистику…</p>
            </div>
          )}

          {data && (
            <>
              <section className="adm-stats-cards">
                {dayCards.map(([key, label]) => {
                  const stat = data.time_stats?.[key] || {
                    avg_seconds: 0,
                    max_seconds: 0,
                    sessions: 0,
                  }
                  return (
                    <div className="adm-stat-card" key={key}>
                      <span className="adm-stat-label">{label}</span>
                      <strong className="adm-stat-value">{formatDuration(stat.max_seconds)}</strong>
                      <span className="adm-stat-hint">максимальное время на странице</span>
                      <div className="adm-time-stats-row">
                        <span>
                          В среднем: <strong>{formatDuration(stat.avg_seconds)}</strong>
                        </span>
                        <span>
                          Сессий: <strong>{stat.sessions}</strong>
                        </span>
                      </div>
                    </div>
                  )
                })}
              </section>

              <section className="adm-card adm-heatmap-card">
                <div className="adm-card-head adm-card-head-wrap">
                  <div>
                    <h2>Хитмэп курсора</h2>
                    <p>
                      Чем крупнее и ярче круг — тем чаще курсор пользователей оказывался в этой
                      области экрана
                    </p>
                  </div>
                  <div className="adm-period-tabs" role="tablist" aria-label="Период хитмэпа">
                    {[
                      ['all', 'Всё время'],
                      ['day', 'Сутки'],
                      ['week', 'Неделя'],
                      ['month', 'Месяц'],
                    ].map(([key, label]) => (
                      <button
                        type="button"
                        key={key}
                        role="tab"
                        aria-selected={period === key}
                        className={`adm-period-tab ${period === key ? 'is-active' : ''}`}
                        onClick={() => onPeriodChange(key)}
                      >
                        {label}
                      </button>
                    ))}
                  </div>
                </div>
                <HeatmapView heatmap={heatmap} />
              </section>

              {data.top_buttons && data.top_buttons.length > 0 && (
                <section className="adm-card">
                  <div className="adm-card-head">
                    <div>
                      <h2>Популярные кнопки</h2>
                      <p>Суммарное количество нажатий по всем сессиям</p>
                    </div>
                  </div>
                  <div className="adm-top-buttons">
                    {data.top_buttons.map((item, index) => (
                      <div className="adm-top-button-item" key={`${item.label}-${index}`}>
                        <span className="adm-order-badge">{index + 1}</span>
                        <span className="adm-top-button-label">{item.label}</span>
                        <strong className="adm-top-button-count">{item.count}</strong>
                      </div>
                    ))}
                  </div>
                </section>
              )}
            </>
          )}
        </div>
      </div>
    </div>
  )
}

export default function AdminApp() {
  const [phase, setPhase] = useState('boot')
  const [authStatus, setAuthStatus] = useState({ has_admins: true, registration_open: false })
  const [token, setToken] = useState(null)
  const [admin, setAdmin] = useState(null)
  const [activeTab, setActiveTab] = useState('overview')

  const [services, setServices] = useState([])
  const [leads, setLeads] = useState([])
  const [dataLoading, setDataLoading] = useState(false)
  const [dataError, setDataError] = useState('')

  const [serviceModal, setServiceModal] = useState(null)
  const [deleteServiceTarget, setDeleteServiceTarget] = useState(null)
  const [deleteBusy, setDeleteBusy] = useState(false)

  const [selectedLead, setSelectedLead] = useState(null)
  const [metrics, setMetrics] = useState(null)
  const [metricsState, setMetricsState] = useState('idle')
  const [deleteLeadTarget, setDeleteLeadTarget] = useState(null)

  const [leadSearch, setLeadSearch] = useState('')
  const [leadPeriod, setLeadPeriod] = useState('all')
  const [leadTemp, setLeadTemp] = useState('all')
  const [toast, setToast] = useState(null)
  const [statsOpen, setStatsOpen] = useState(false)
  const [statsData, setStatsData] = useState(null)
  const [statsLoading, setStatsLoading] = useState(false)
  const [statsError, setStatsError] = useState('')
  const [statsPeriod, setStatsPeriod] = useState('all')

  const notify = useCallback((message, type = 'success') => {
    setToast({ message, type, id: Date.now() })
  }, [])

  const logout = useCallback((message) => {
    localStorage.removeItem(TOKEN_KEY)
    setToken(null)
    setAdmin(null)
    setServices([])
    setLeads([])
    setSelectedLead(null)
    setServiceModal(null)
    setDeleteServiceTarget(null)
    setDeleteLeadTarget(null)
    setStatsOpen(false)
    setStatsData(null)
    setActiveTab('overview')
    setPhase('auth')
    if (message) notify(message, 'error')
    apiRequest('/auth/status')
      .then((status) => setAuthStatus(status))
      .catch(() => {})
  }, [notify])

  const loadStatistics = useCallback(async (authToken) => {
    setStatsLoading(true)
    setStatsError('')
    try {
      const data = await apiRequest('/behavior-metrics/statistics', { token: authToken })
      setStatsData(data)
    } catch (error) {
      if (error.status === 401) logout('Сессия истекла, войдите снова')
      else setStatsError(error.message)
    } finally {
      setStatsLoading(false)
    }
  }, [logout])

  const openStatistics = () => {
    setStatsOpen(true)
    loadStatistics(token)
  }

  useEffect(() => {
    let cancelled = false
    const boot = async () => {
      try {
        const status = await apiRequest('/auth/status')
        if (cancelled) return
        setAuthStatus(status)
      } catch {
        if (cancelled) return
        setAuthStatus({ has_admins: true, registration_open: false })
      }
      const saved = localStorage.getItem(TOKEN_KEY)
      if (!saved) {
        if (!cancelled) setPhase('auth')
        return
      }
      try {
        const me = await apiRequest('/auth/me', { token: saved })
        if (cancelled) return
        setToken(saved)
        setAdmin(me)
        setPhase('panel')
      } catch {
        localStorage.removeItem(TOKEN_KEY)
        if (!cancelled) setPhase('auth')
      }
    }
    boot()
    return () => {
      cancelled = true
    }
  }, [])

  const loadServices = useCallback(async (authToken) => {
    const data = await apiRequest('/services', { token: authToken })
    return sortServices(data || [])
  }, [])

  const loadLeads = useCallback(async (authToken) => {
    const data = await apiRequest('/leads?skip=0&limit=1000', { token: authToken })
    return sortLeads(data || [])
  }, [])

  const loadAll = useCallback(async (authToken, { silent = false } = {}) => {
    if (!silent) setDataLoading(true)
    setDataError('')
    try {
      const [serviceList, leadList] = await Promise.all([
        loadServices(authToken),
        loadLeads(authToken),
      ])
      setServices(serviceList)
      setLeads(leadList)
    } catch (error) {
      if (error.status === 401) {
        logout('Сессия истекла, войдите снова')
      } else {
        setDataError(error.message)
      }
    } finally {
      if (!silent) setDataLoading(false)
    }
  }, [loadServices, loadLeads, logout])

  useEffect(() => {
    if (phase === 'panel' && token) loadAll(token)
  }, [phase, token, loadAll])

  useEffect(() => {
    if (!selectedLead || !token) {
      setMetrics(null)
      setMetricsState('idle')
      return undefined
    }
    let cancelled = false
    setMetrics(null)
    setMetricsState('loading')
    apiRequest(`/metrics/${selectedLead.id}`, { token })
      .then((data) => {
        if (cancelled) return
        setMetrics(data)
        setMetricsState('ready')
      })
      .catch((error) => {
        if (cancelled) return
        if (error.status === 401) logout('Сессия истекла, войдите снова')
        else setMetricsState(error.status === 404 ? 'missing' : 'error')
      })
    return () => {
      cancelled = true
    }
  }, [selectedLead, token, logout])

  const handleAuthSuccess = (result) => {
    localStorage.setItem(TOKEN_KEY, result.access_token)
    setToken(result.access_token)
    setAdmin(result.admin)
    setAuthStatus({ has_admins: true, registration_open: false })
    setPhase('panel')
  }

  const saveService = async (payload) => {
    if (serviceModal?.id) {
      const updated = await apiRequest(`/services/${serviceModal.id}`, {
        method: 'PUT',
        token,
        body: payload,
      })
      if (updated.id !== serviceModal.id) {
        const list = await loadServices(token)
        setServices(list)
      } else {
        setServices((prev) =>
          sortServices(prev.map((item) => (item.id === updated.id ? updated : item))),
        )
      }
      notify('Услуга обновлена')
    } else {
      const created = await apiRequest('/services', {
        method: 'POST',
        token,
        body: payload,
      })
      setServices((prev) => sortServices([...prev, created]))
      notify('Услуга добавлена')
    }
  }

  const confirmDeleteService = async () => {
    if (!deleteServiceTarget) return
    setDeleteBusy(true)
    try {
      await apiRequest(`/services/${deleteServiceTarget.id}`, { method: 'DELETE', token })
      setServices((prev) => prev.filter((item) => item.id !== deleteServiceTarget.id))
      setDeleteServiceTarget(null)
      notify('Услуга удалена')
    } catch (error) {
      if (error.status === 401) logout('Сессия истекла, войдите снова')
      else notify(error.message, 'error')
    } finally {
      setDeleteBusy(false)
    }
  }

  const toggleServiceActive = async (service) => {
    try {
      const updated = await apiRequest(`/services/${service.id}`, {
        method: 'PUT',
        token,
        body: { is_active: !service.is_active },
      })
      setServices((prev) => prev.map((item) => (item.id === updated.id ? updated : item)))
      notify(updated.is_active ? 'Услуга показывается на сайте' : 'Услуга скрыта с сайта')
    } catch (error) {
      if (error.status === 401) logout('Сессия истекла, войдите снова')
      else notify(error.message, 'error')
    }
  }

  const moveService = async (index, direction) => {
    const targetIndex = index + direction
    if (targetIndex < 0 || targetIndex >= services.length) return
    const next = [...services]
    ;[next[index], next[targetIndex]] = [next[targetIndex], next[index]]
    const ordered = next.map((item, position) => ({ ...item, sort_order: position + 1 }))
    setServices(ordered)
    try {
      const saved = await apiRequest('/services/reorder', {
        method: 'POST',
        token,
        body: { ids: ordered.map((item) => item.id) },
      })
      setServices(sortServices(saved))
      notify('Порядок услуг сохранён')
    } catch (error) {
      if (error.status === 401) logout('Сессия истекла, войдите снова')
      else {
        notify(error.message, 'error')
        loadServices(token).then(setServices).catch(() => {})
      }
    }
  }

  const confirmDeleteLead = async () => {
    if (!deleteLeadTarget) return
    setDeleteBusy(true)
    try {
      await apiRequest(`/leads/${deleteLeadTarget.id}`, { method: 'DELETE', token })
      setLeads((prev) => prev.filter((item) => item.id !== deleteLeadTarget.id))
      if (selectedLead?.id === deleteLeadTarget.id) setSelectedLead(null)
      setDeleteLeadTarget(null)
      notify('Заявка удалена')
    } catch (error) {
      if (error.status === 401) logout('Сессия истекла, войдите снова')
      else notify(error.message, 'error')
    } finally {
      setDeleteBusy(false)
    }
  }

  const filteredLeads = useMemo(() => {
    const query = leadSearch.trim().toLowerCase()
    const now = Date.now()
    return leads.filter((lead) => {
      if (leadTemp !== 'all' && (lead.analysis?.temperature || 'cold') !== leadTemp) return false
      if (leadPeriod !== 'all') {
        const days = leadPeriod === '7' ? 7 : 30
        const created = new Date(lead.created_at).getTime()
        if (!Number.isFinite(created) || created < now - days * 86400000) return false
      }
      if (!query) return true
      return [
        lead.first_name,
        lead.last_name,
        lead.patronymic,
        lead.phone,
        lead.email,
        lead.interested_product,
        lead.comments,
        lead.budget,
        lead.analysis?.department,
        lead.analysis?.temperature_label,
        lead.analysis?.urgency_label,
      ]
        .filter(Boolean)
        .some((value) => String(value).toLowerCase().includes(query))
    })
  }, [leads, leadSearch, leadPeriod, leadTemp])

  const stats = useMemo(() => {
    const weekAgo = Date.now() - 7 * 86400000
    const weekLeads = leads.filter((lead) => new Date(lead.created_at).getTime() >= weekAgo)
    const today = new Date()
    today.setHours(0, 0, 0, 0)
    const todayLeads = leads.filter((lead) => new Date(lead.created_at).getTime() >= today.getTime())
    const temperatureCounts = { hot: 0, warm: 0, cold: 0 }
    let urgentLeads = 0
    let managerLeads = 0
    let budgetSum = 0
    let budgetCount = 0
    for (const lead of leads) {
      const temp = lead.analysis?.temperature || 'cold'
      if (temperatureCounts[temp] !== undefined) temperatureCounts[temp] += 1
      if (lead.analysis?.urgency === 'high') urgentLeads += 1
      if (lead.analysis?.manager_needed) managerLeads += 1
      const budget = Number(lead.analysis?.budget_value || 0)
      if (budget > 0) {
        budgetSum += budget
        budgetCount += 1
      }
    }
    return {
      totalLeads: leads.length,
      weekLeads: weekLeads.length,
      todayLeads: todayLeads.length,
      activeServices: services.filter((item) => item.is_active).length,
      totalServices: services.length,
      hotLeads: temperatureCounts.hot,
      warmLeads: temperatureCounts.warm,
      coldLeads: temperatureCounts.cold,
      urgentLeads,
      managerLeads,
      avgBudget: budgetCount ? Math.round(budgetSum / budgetCount) : 0,
    }
  }, [leads, services])

  const exportLeadsCsv = () => {
    if (filteredLeads.length === 0) {
      notify('Нет заявок для экспорта', 'error')
      return
    }
    const columns = [
      ['id', 'ID'],
      ['created_at', 'Дата'],
      ['_temperature', 'Температура'],
      ['_score', 'Оценка лида'],
      ['_urgency', 'Срочность'],
      ['_department', 'Отдел'],
      ['_manager', 'Персональный менеджер'],
      ['last_name', 'Фамилия'],
      ['first_name', 'Имя'],
      ['patronymic', 'Отчество'],
      ['phone', 'Телефон'],
      ['email', 'Email'],
      ['interested_product', 'Услуга'],
      ['budget', 'Бюджет'],
      ['preferred_contact', 'Способ связи'],
      ['convenient_time', 'Удобное время'],
      ['task_type', 'Тип задачи'],
      ['business_niche', 'Сфера деятельности'],
      ['company_size', 'Размер компании'],
      ['business_size', 'Масштаб бизнеса'],
      ['role_in_company', 'Роль в компании'],
      ['task_volume', 'Объём задачи'],
      ['result_deadline', 'Желаемый срок'],
      ['need_volume', 'Пожелания'],
      ['business_info', 'Дополнительно'],
      ['comments', 'Комментарии'],
    ]
    const getCellValue = (lead, key) => {
      if (key === 'created_at') return formatDateTime(lead.created_at)
      if (key === '_temperature') return lead.analysis?.temperature_label || ''
      if (key === '_score') return lead.analysis?.score ?? ''
      if (key === '_urgency') return lead.analysis?.urgency_label || ''
      if (key === '_department') return lead.analysis?.department || ''
      if (key === '_manager') return lead.analysis?.manager_needed ? 'Да' : 'Нет'
      return lead[key]
    }
    const escapeCell = (value) => {
      const text = value == null ? '' : String(value)
      return `"${text.replace(/"/g, '""')}"`
    }
    const lines = [
      columns.map(([, title]) => escapeCell(title)).join(';'),
      ...filteredLeads.map((lead) =>
        columns
          .map(([key]) => escapeCell(getCellValue(lead, key)))
          .join(';'),
      ),
    ]
    const blob = new Blob(['﻿' + lines.join('\r\n')], {
      type: 'text/csv;charset=utf-8;',
    })
    const url = URL.createObjectURL(blob)
    const link = document.createElement('a')
    link.href = url
    link.download = `autell-leads-${new Date().toISOString().slice(0, 10)}.csv`
    document.body.appendChild(link)
    link.click()
    document.body.removeChild(link)
    URL.revokeObjectURL(url)
    notify(`Экспортировано заявок: ${filteredLeads.length}`)
  }

  if (phase === 'boot') {
    return (
      <div className="adm-boot">
        <span className="adm-spinner" aria-hidden="true" />
        <p>Загружаем панель управления…</p>
      </div>
    )
  }

  if (phase === 'auth') {
    return (
      <>
        <AuthScreen authStatus={authStatus} onSuccess={handleAuthSuccess} />
        <Toast toast={toast} onClose={() => setToast(null)} />
      </>
    )
  }

  const tabs = [
    { id: 'overview', label: 'Обзор', icon: 'grid' },
    { id: 'leads', label: 'Заявки', icon: 'leads', count: leads.length },
    { id: 'services', label: 'Услуги', icon: 'services', count: services.length },
  ]

  const pageTitles = {
    overview: { title: 'Обзор', subtitle: 'Ключевые показатели и последние заявки' },
    leads: { title: 'Заявки клиентов', subtitle: 'Все обращения, поступившие через сайт' },
    services: { title: 'Услуги', subtitle: 'Управление списком услуг на сайте' },
  }

  const recentLeads = leads.slice(0, 5)

  return (
    <div className="adm-shell">
      <aside className="adm-sidebar">
        <div className="adm-sidebar-brand">
          <span className="adm-brand-mark">AB</span>
          <div>
            <div className="adm-sidebar-name">Autell Barsky</div>
            <div className="adm-sidebar-sub">Админ-панель</div>
          </div>
        </div>

        <nav className="adm-nav" aria-label="Разделы панели">
          {tabs.map((tab) => (
            <button
              key={tab.id}
              type="button"
              className={`adm-nav-item ${activeTab === tab.id ? 'is-active' : ''}`}
              onClick={() => setActiveTab(tab.id)}
            >
              <AdminIcon name={tab.icon} />
              <span>{tab.label}</span>
              {tab.count !== undefined && <span className="adm-nav-count">{tab.count}</span>}
            </button>
          ))}
        </nav>

        <div className="adm-sidebar-footer">
          <div className="adm-user-card">
            <span className="adm-user-avatar">{admin?.username?.slice(0, 1).toUpperCase()}</span>
            <div>
              <div className="adm-user-name">{admin?.username}</div>
              <div className="adm-user-role">Администратор</div>
            </div>
          </div>
          <button type="button" className="adm-logout-btn" onClick={() => logout()}>
            <AdminIcon name="logout" />
            <span>Выйти</span>
          </button>
        </div>
      </aside>

      <div className="adm-main">
        <header className="adm-topbar">
          <div>
            <h1>{pageTitles[activeTab].title}</h1>
            <p>{pageTitles[activeTab].subtitle}</p>
          </div>
          <div className="adm-topbar-actions">
            <button
              type="button"
              className="adm-btn adm-btn-primary adm-btn-small"
              onClick={openStatistics}
            >
              <AdminIcon name="chart" />
              Статистика
            </button>
            <a className="adm-btn adm-btn-ghost adm-btn-small" href="/" target="_blank" rel="noreferrer">
              Открыть сайт
            </a>
            <button
              type="button"
              className="adm-btn adm-btn-ghost adm-btn-small"
              onClick={() => loadAll(token)}
              disabled={dataLoading}
            >
              <AdminIcon name="refresh" />
              {dataLoading ? 'Обновление…' : 'Обновить'}
            </button>
          </div>
        </header>

        {dataError && (
          <div className="adm-data-error" role="alert">
            <span>{dataError}</span>
            <button type="button" className="adm-btn adm-btn-small adm-btn-ghost" onClick={() => loadAll(token)}>
              Повторить
            </button>
          </div>
        )}

        <main className="adm-content">
          {activeTab === 'overview' && (
            <div className="adm-stack">
              <section className="adm-stats-grid">
                <div className="adm-stat-card">
                  <span className="adm-stat-label">Всего заявок</span>
                  <strong className="adm-stat-value">{stats.totalLeads}</strong>
                  <span className="adm-stat-hint">
                    за 7 дней: {stats.weekLeads} · сегодня: {stats.todayLeads}
                  </span>
                </div>
                <div className="adm-stat-card adm-stat-card-hot">
                  <span className="adm-stat-label">Горячие лиды</span>
                  <strong className="adm-stat-value">{stats.hotLeads}</strong>
                  <span className="adm-stat-hint">срочных: {stats.urgentLeads}</span>
                </div>
                <div className="adm-stat-card adm-stat-card-warm">
                  <span className="adm-stat-label">Тёплые лиды</span>
                  <strong className="adm-stat-value">{stats.warmLeads}</strong>
                  <span className="adm-stat-hint">нужен менеджер: {stats.managerLeads}</span>
                </div>
                <div className="adm-stat-card adm-stat-card-cold">
                  <span className="adm-stat-label">Холодные лиды</span>
                  <strong className="adm-stat-value">{stats.coldLeads}</strong>
                  <span className="adm-stat-hint">
                    средний бюджет:{' '}
                    {stats.avgBudget ? `${formatMoney(stats.avgBudget)} ₽` : '—'}
                  </span>
                </div>
                <div className="adm-stat-card">
                  <span className="adm-stat-label">Активных услуг</span>
                  <strong className="adm-stat-value">{stats.activeServices}</strong>
                  <span className="adm-stat-hint">из {stats.totalServices} всего</span>
                </div>
                <div className="adm-stat-card adm-stat-card-accent">
                  <span className="adm-stat-label">Быстрые действия</span>
                  <div className="adm-quick-actions">
                    <button
                      type="button"
                      className="adm-btn adm-btn-primary adm-btn-small"
                      onClick={() => {
                        setActiveTab('services')
                        setServiceModal('new')
                      }}
                    >
                      <AdminIcon name="plus" />
                      Добавить услугу
                    </button>
                    <button
                      type="button"
                      className="adm-btn adm-btn-ghost adm-btn-small"
                      onClick={() => setActiveTab('leads')}
                    >
                      Открыть заявки
                    </button>
                  </div>
                </div>
              </section>

              <section className="adm-two-columns">
                <div className="adm-card">
                  <div className="adm-card-head">
                    <div>
                      <h2>Приоритетные заявки</h2>
                      <p>Сначала самые горячие и срочные обращения</p>
                    </div>
                    <button
                      type="button"
                      className="adm-link-btn"
                      onClick={() => setActiveTab('leads')}
                    >
                      Все заявки →
                    </button>
                  </div>
                  {recentLeads.length === 0 ? (
                    <div className="adm-empty">
                      <p>Заявок пока нет</p>
                      <span>Новые обращения появятся здесь автоматически.</span>
                    </div>
                  ) : (
                    <ul className="adm-recent-list">
                      {recentLeads.map((lead) => (
                        <li key={lead.id}>
                          <button type="button" onClick={() => setSelectedLead(lead)}>
                            <span className="adm-recent-avatar">
                              {(lead.first_name || lead.last_name || '?').slice(0, 1).toUpperCase()}
                            </span>
                            <span className="adm-recent-main">
                              <strong>{clientName(lead)}</strong>
                              <span>{lead.interested_product || 'Услуга не указана'}</span>
                            </span>
                            <span className="adm-recent-meta">
                              <span>{formatDateShort(lead.created_at)}</span>
                              <span>{lead.budget || '—'}</span>
                              <span
                                className={`adm-temp-mini adm-temp-${
                                  lead.analysis?.temperature || 'cold'
                                }`}
                              >
                                {lead.analysis?.temperature_label || '—'} · {lead.analysis?.score ?? 0}
                              </span>
                            </span>
                          </button>
                        </li>
                      ))}
                    </ul>
                  )}
                </div>

                <div className="adm-card">
                  <div className="adm-card-head">
                    <div>
                      <h2>Услуги на сайте</h2>
                      <p>Отображаются в порядке показа клиентам</p>
                    </div>
                    <button
                      type="button"
                      className="adm-link-btn"
                      onClick={() => setActiveTab('services')}
                    >
                      Управлять →
                    </button>
                  </div>
                  {services.length === 0 ? (
                    <div className="adm-empty">
                      <p>Услуг пока нет</p>
                      <span>Добавьте первую услугу, чтобы она появилась на сайте.</span>
                    </div>
                  ) : (
                    <ol className="adm-service-mini-list">
                      {services.map((service) => (
                        <li key={service.id} className={service.is_active ? '' : 'is-hidden'}>
                          <span className="adm-order-badge">{service.sort_order}</span>
                          <span className="adm-service-mini-name">{service.name}</span>
                          <span className={`adm-status ${service.is_active ? 'is-on' : 'is-off'}`}>
                            {service.is_active ? 'Активна' : 'Скрыта'}
                          </span>
                        </li>
                      ))}
                    </ol>
                  )}
                </div>
              </section>
            </div>
          )}

          {activeTab === 'services' && (
            <div className="adm-stack">
              <section className="adm-card">
                <div className="adm-card-head">
                  <div>
                    <h2>Список услуг</h2>
                    <p>Порядок строк соответствует порядку карточек на сайте</p>
                  </div>
                  <button
                    type="button"
                    className="adm-btn adm-btn-primary"
                    onClick={() => setServiceModal('new')}
                  >
                    <AdminIcon name="plus" />
                    Добавить услугу
                  </button>
                </div>

                {services.length === 0 ? (
                  <div className="adm-empty">
                    <p>Услуг пока нет</p>
                    <span>Нажмите «Добавить услугу», чтобы создать первую.</span>
                  </div>
                ) : (
                  <div className="adm-table-wrap">
                    <table className="adm-table adm-services-table">
                      <thead>
                        <tr>
                          <th>ID</th>
                          <th>Порядок</th>
                          <th>Название</th>
                          <th>Статус</th>
                          <th className="adm-col-actions">Действия</th>
                        </tr>
                      </thead>
                      <tbody>
                        {services.map((service, index) => (
                          <tr key={service.id}>
                            <td className="adm-nowrap">#{service.id}</td>
                            <td>
                              <div className="adm-order-controls">
                                <span className="adm-order-num">{service.sort_order}</span>
                                <button
                                  type="button"
                                  className="adm-icon-btn adm-icon-btn-small"
                                  onClick={() => moveService(index, -1)}
                                  disabled={index === 0}
                                  aria-label="Переместить выше"
                                  title="Переместить выше"
                                >
                                  <AdminIcon name="up" />
                                </button>
                                <button
                                  type="button"
                                  className="adm-icon-btn adm-icon-btn-small"
                                  onClick={() => moveService(index, 1)}
                                  disabled={index === services.length - 1}
                                  aria-label="Переместить ниже"
                                  title="Переместить ниже"
                                >
                                  <AdminIcon name="down" />
                                </button>
                              </div>
                            </td>
                            <td>
                              <div className="adm-service-cell">
                                <strong>{service.name}</strong>
                                {service.description && <span>{service.description}</span>}
                                <span className="adm-service-meta">
                                  Бюджет: {formatMoney(service.budget_min)}–{formatMoney(service.budget_max)} ₽ ·
                                  шаг {formatMoney(service.budget_step)} ₽
                                </span>
                                <span className="adm-service-meta">
                                  Создана: {formatDateTime(service.created_at)} · обновлена:{' '}
                                  {formatDateTime(service.updated_at)}
                                </span>
                              </div>
                            </td>
                            <td>
                              <button
                                type="button"
                                className={`adm-switch ${service.is_active ? 'is-on' : ''}`}
                                onClick={() => toggleServiceActive(service)}
                                aria-pressed={service.is_active}
                                title={service.is_active ? 'Скрыть с сайта' : 'Показать на сайте'}
                              >
                                <span className="adm-switch-dot" />
                                <span>{service.is_active ? 'На сайте' : 'Скрыта'}</span>
                              </button>
                            </td>
                            <td>
                              <div className="adm-row-actions">
                                <button
                                  type="button"
                                  className="adm-icon-btn"
                                  onClick={() => setServiceModal(service)}
                                  aria-label="Редактировать услугу"
                                  title="Редактировать"
                                >
                                  <AdminIcon name="edit" />
                                </button>
                                <button
                                  type="button"
                                  className="adm-icon-btn adm-icon-btn-danger"
                                  onClick={() => setDeleteServiceTarget(service)}
                                  aria-label="Удалить услугу"
                                  title="Удалить"
                                >
                                  <AdminIcon name="trash" />
                                </button>
                              </div>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </section>
            </div>
          )}

          {activeTab === 'leads' && (
            <div className="adm-stack">
              <div className="adm-lead-summary">
                <div className="adm-summary-item">
                  <span>Всего заявок</span>
                  <strong>{leads.length}</strong>
                </div>
                <div className="adm-summary-item adm-summary-hot">
                  <span>Горячие</span>
                  <strong>{stats.hotLeads}</strong>
                </div>
                <div className="adm-summary-item adm-summary-warm">
                  <span>Тёплые</span>
                  <strong>{stats.warmLeads}</strong>
                </div>
                <div className="adm-summary-item adm-summary-cold">
                  <span>Холодные</span>
                  <strong>{stats.coldLeads}</strong>
                </div>
                <div className="adm-summary-item">
                  <span>Срочные</span>
                  <strong>{stats.urgentLeads}</strong>
                </div>
                <div className="adm-summary-item">
                  <span>Нужен менеджер</span>
                  <strong>{stats.managerLeads}</strong>
                </div>
              </div>
              <section className="adm-card">
                <div className="adm-card-head adm-card-head-wrap">
                  <div>
                    <h2>Заявки клиентов</h2>
                    <p>Найдено: {filteredLeads.length} из {leads.length}</p>
                  </div>
                  <div className="adm-toolbar">
                    <input
                      type="search"
                      className="adm-search"
                      value={leadSearch}
                      onChange={(event) => setLeadSearch(event.target.value)}
                      placeholder="Поиск: имя, телефон, услуга…"
                      aria-label="Поиск заявок"
                    />
                    <select
                      className="adm-select"
                      value={leadTemp}
                      onChange={(event) => setLeadTemp(event.target.value)}
                      aria-label="Температура лида"
                    >
                      <option value="all">Все температуры</option>
                      <option value="hot">Горячие</option>
                      <option value="warm">Тёплые</option>
                      <option value="cold">Холодные</option>
                    </select>
                    <select
                      className="adm-select"
                      value={leadPeriod}
                      onChange={(event) => setLeadPeriod(event.target.value)}
                      aria-label="Период"
                    >
                      <option value="all">За всё время</option>
                      <option value="7">За 7 дней</option>
                      <option value="30">За 30 дней</option>
                    </select>
                    <button
                      type="button"
                      className="adm-btn adm-btn-ghost"
                      onClick={exportLeadsCsv}
                    >
                      <AdminIcon name="download" />
                      CSV
                    </button>
                  </div>
                </div>

                {filteredLeads.length === 0 ? (
                  <div className="adm-empty">
                    <p>{leads.length === 0 ? 'Заявок пока нет' : 'Ничего не найдено'}</p>
                    <span>
                      {leads.length === 0
                        ? 'Когда клиент отправит форму на сайте, заявка появится здесь.'
                        : 'Попробуйте изменить поисковый запрос или период.'}
                    </span>
                  </div>
                ) : (
                  <div className="adm-table-wrap">
                    <table className="adm-table adm-leads-table">
                      <thead>
                        <tr>
                          <th>Дата</th>
                          <th>Клиент</th>
                          <th>Температура</th>
                          <th>Срочность</th>
                          <th>Услуга</th>
                          <th>Бюджет</th>
                          <th>Отдел и менеджер</th>
                          <th>Контакты</th>
                          <th className="adm-col-actions">Действия</th>
                        </tr>
                      </thead>
                      <tbody>
                        {filteredLeads.map((lead) => {
                          const analysis = lead.analysis || {}
                          const temperature = analysis.temperature || 'cold'
                          const urgency = analysis.urgency || 'low'
                          return (
                            <tr key={lead.id} className="adm-clickable-row" onClick={() => setSelectedLead(lead)}>
                              <td className="adm-nowrap">{formatDateTime(lead.created_at)}</td>
                              <td>
                                <strong>{clientName(lead)}</strong>
                              </td>
                              <td>
                                <span className={`adm-temp-badge adm-temp-${temperature}`}>
                                  <span className="adm-temp-dot" />
                                  {analysis.temperature_label || '—'}
                                  <strong>{analysis.score ?? 0}</strong>
                                </span>
                              </td>
                              <td>
                                <span className={`adm-urgency-badge adm-urgency-${urgency}`}>
                                  {analysis.urgency_label || '—'}
                                </span>
                              </td>
                              <td>{lead.interested_product || '—'}</td>
                              <td className="adm-nowrap">{lead.budget || '—'}</td>
                              <td>
                                <div className="adm-department-cell">
                                  <span>{analysis.department || '—'}</span>
                                  {analysis.manager_needed && (
                                    <span className="adm-manager-badge">Персональный менеджер</span>
                                  )}
                                </div>
                              </td>
                              <td>
                                <div className="adm-contacts-cell" onClick={(event) => event.stopPropagation()}>
                                  {lead.phone && (
                                    <a href={`tel:${lead.phone}`}>{lead.phone}</a>
                                  )}
                                  {lead.email && (
                                    <a href={`mailto:${lead.email}`}>{lead.email}</a>
                                  )}
                                  {!lead.phone && !lead.email && <span>—</span>}
                                </div>
                              </td>
                              <td>
                                <div className="adm-row-actions" onClick={(event) => event.stopPropagation()}>
                                  <button
                                    type="button"
                                    className="adm-btn adm-btn-ghost adm-btn-small"
                                    onClick={() => setSelectedLead(lead)}
                                  >
                                    Подробнее
                                  </button>
                                  <button
                                    type="button"
                                    className="adm-icon-btn adm-icon-btn-danger"
                                    onClick={() => setDeleteLeadTarget(lead)}
                                    aria-label="Удалить заявку"
                                    title="Удалить"
                                  >
                                    <AdminIcon name="trash" />
                                  </button>
                                </div>
                              </td>
                            </tr>
                          )
                        })}
                      </tbody>
                    </table>
                  </div>
                )}
              </section>
            </div>
          )}
        </main>
      </div>

      {serviceModal && (
        <ServiceModal
          service={serviceModal === 'new' ? null : serviceModal}
          onClose={() => setServiceModal(null)}
          onSave={saveService}
        />
      )}

      {deleteServiceTarget && (
        <ConfirmDialog
          title="Удалить услугу?"
          text={`Услуга «${deleteServiceTarget.name}» будет удалена с сайта без возможности восстановления.`}
          confirmLabel="Удалить"
          busy={deleteBusy}
          onClose={() => setDeleteServiceTarget(null)}
          onConfirm={confirmDeleteService}
        />
      )}

      {selectedLead && (
        <LeadDrawer
          lead={selectedLead}
          metrics={metrics}
          metricsState={metricsState}
          onClose={() => setSelectedLead(null)}
          onDelete={(lead) => setDeleteLeadTarget(lead)}
        />
      )}

      {deleteLeadTarget && (
        <ConfirmDialog
          title="Удалить заявку?"
          text={`Заявка #${deleteLeadTarget.id} от ${clientName(deleteLeadTarget)} будет удалена вместе с метриками.`}
          confirmLabel="Удалить"
          busy={deleteBusy}
          onClose={() => setDeleteLeadTarget(null)}
          onConfirm={confirmDeleteLead}
        />
      )}

      {statsOpen && (
        <StatisticsModal
          data={statsData}
          loading={statsLoading}
          error={statsError}
          period={statsPeriod}
          onPeriodChange={setStatsPeriod}
          onClose={() => setStatsOpen(false)}
          onRefresh={() => loadStatistics(token)}
        />
      )}

      <Toast toast={toast} onClose={() => setToast(null)} />
    </div>
  )
}
