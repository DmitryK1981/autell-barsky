import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { createMetricsTracker, startBehaviorMetrics } from './metrics.js'

const DEFAULT_CONTACTS = ['Телефон', 'WhatsApp', 'Telegram', 'Email']
const DEFAULT_SERVICES = [
  'Полировка кузова автомобиля',
  'Химчистка салона автомобиля',
  'Керамическое покрытие кузова автомобиля',
  'Покраска автомобиля',
  'Полировка фар',
]
const DEFAULT_RAW_CONFIG = {
  services: DEFAULT_SERVICES,
  budget_min: 0,
  budget_max: 150000,
  budget_step: 1000,
  budget_presets: [],
  contact_methods: DEFAULT_CONTACTS,
}

const EMPTY_FORM = {
  first_name: '',
  last_name: '',
  patronymic: '',
  email: '',
  phone: '',
  business_niche: '',
  company_size: '',
  task_volume: '',
  role_in_company: '',
  business_info: '',
  business_size: '',
  need_volume: '',
  result_deadline: '',
  task_type: '',
  interested_product: '',
  budget: '',
  preferred_contact: '',
  convenient_time: '',
  comments: '',
}

const LEAD_FIELDS = Object.keys(EMPTY_FORM)

const isPlaceholder = (value) =>
  typeof value === 'string' && value.trim().toLowerCase() === 'string'

const toText = (item) => {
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
}

const cleanList = (list) => {
  if (!Array.isArray(list)) return []
  return list
    .filter((item) => item != null && !isPlaceholder(item))
    .map(toText)
    .map((item) => item.trim())
    .filter(Boolean)
}

const formatMoney = (value) => new Intl.NumberFormat('ru-RU').format(Math.round(value || 0))

const buildBudgetPresets = (budgetMin, budgetMax, budgetStep) =>
  [0.25, 0.5, 0.75, 1].map((part) => {
    const value =
      Math.round((budgetMin + (budgetMax - budgetMin) * part) / budgetStep) * budgetStep
    return `${formatMoney(value)} ₽`
  })

function normaliseConfig(raw) {
  const source = raw && typeof raw === 'object' ? raw : DEFAULT_RAW_CONFIG
  const services = cleanList(source.services)
  const minRaw = Number(source.budget_min)
  const maxRaw = Number(source.budget_max)
  const stepRaw = Number(source.budget_step)

  const budgetMin = Number.isFinite(minRaw) && minRaw >= 0 ? minRaw : 0
  const budgetMax = Number.isFinite(maxRaw) && maxRaw > budgetMin ? maxRaw : budgetMin + 150000
  const budgetStep = Number.isFinite(stepRaw) && stepRaw > 0 ? stepRaw : 1000

  let budgetPresets = cleanList(source.budget_presets)
  if (!budgetPresets.length) {
    budgetPresets = buildBudgetPresets(budgetMin, budgetMax, budgetStep)
  }

  let contactMethods = cleanList(source.contact_methods)
  if (!contactMethods.length) contactMethods = DEFAULT_CONTACTS

  const serviceDetails = {}
  const detailsSource = Array.isArray(source.service_details) ? source.service_details : []
  for (const item of detailsSource) {
    if (!item || typeof item !== 'object') continue
    const name = (typeof item.name === 'string' ? item.name : toText(item)).trim()
    if (!name) continue
    const sMinRaw = Number(item.budget_min)
    const sMaxRaw = Number(item.budget_max)
    const sStepRaw = Number(item.budget_step)
    const sMin = Number.isFinite(sMinRaw) && sMinRaw >= 0 ? sMinRaw : budgetMin
    const sMax =
      Number.isFinite(sMaxRaw) && sMaxRaw > sMin ? sMaxRaw : Math.max(budgetMax, sMin + budgetStep)
    const sStep = Number.isFinite(sStepRaw) && sStepRaw > 0 ? sStepRaw : budgetStep
    let sPresets = cleanList(item.budget_presets)
    if (!sPresets.length) sPresets = buildBudgetPresets(sMin, sMax, sStep)
    let sContacts = cleanList(item.contact_methods)
    if (!sContacts.length) sContacts = contactMethods
    serviceDetails[name] = {
      budgetMin: sMin,
      budgetMax: sMax,
      budgetStep: sStep,
      budgetPresets: sPresets,
      contactMethods: sContacts,
    }
  }

  return {
    services: services.length ? services : DEFAULT_SERVICES,
    budgetMin,
    budgetMax,
    budgetStep,
    budgetPresets,
    contactMethods,
    serviceDetails,
  }
}

function formatPhone(raw) {
  let digits = String(raw || '').replace(/\D/g, '')
  if (!digits) return ''
  if (digits[0] === '8') digits = `7${digits.slice(1)}`
  if (digits[0] !== '7') digits = `7${digits}`
  digits = digits.slice(0, 11)

  let out = '+7'
  if (digits.length > 1) out += ` (${digits.slice(1, 4)}`
  if (digits.length >= 5) out += `) ${digits.slice(4, 7)}`
  if (digits.length >= 8) out += `-${digits.slice(7, 9)}`
  if (digits.length >= 10) out += `-${digits.slice(9, 11)}`
  return out
}

function parsePresetNumber(preset) {
  const match = String(preset).match(/\d[\d\s ]*/)
  if (!match) return NaN
  return Number(match[0].replace(/\D/g, ''))
}

function validateForm(form, consent) {
  const errors = {}
  if (!form.last_name.trim()) errors.last_name = 'Укажите фамилию'
  if (!form.first_name.trim()) errors.first_name = 'Укажите имя'
  if (!form.interested_product.trim()) {
    errors.interested_product = 'Выберите услугу или укажите её вручную'
  }
  if (!form.phone.trim() && !form.email.trim()) {
    errors.phone = 'Укажите телефон или email'
    errors.email = 'Укажите телефон или email'
  }
  if (form.email.trim() && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(form.email.trim())) {
    errors.email = 'Проверьте формат email'
  }
  if (form.phone.trim() && form.phone.replace(/\D/g, '').length < 11) {
    errors.phone = 'Введите номер телефона полностью'
  }
  if (!consent) errors.consent = 'Необходимо согласие на обработку персональных данных'
  return errors
}

function Field({ label, htmlFor, error, hint, className = '', required = false, children }) {
  return (
    <div className={`field ${className} ${error ? 'has-error' : ''}`}>
      <label className="field-label" htmlFor={htmlFor}>
        {label}
        {required && <span className="req">*</span>}
      </label>
      {children}
      {hint && !error && <span className="field-hint">{hint}</span>}
      {error && <span className="field-error">{error}</span>}
    </div>
  )
}

const ORB_COUNT = 8

export default function App() {
  const [config, setConfig] = useState(() => normaliseConfig(null))
  const [form, setForm] = useState(EMPTY_FORM)
  const [consent, setConsent] = useState(false)
  const [errors, setErrors] = useState({})
  const [sliderValue, setSliderValue] = useState(75000)
  const [selectedPreset, setSelectedPreset] = useState(null)
  const [submitting, setSubmitting] = useState(false)
  const [submitError, setSubmitError] = useState('')
  const [submitted, setSubmitted] = useState(false)
  const trackerRef = useRef(null)

  useEffect(() => {
    const tracker = createMetricsTracker()
    trackerRef.current = tracker
    return () => {
      tracker.destroy()
      trackerRef.current = null
    }
  }, [])

  useEffect(() => {
    const stopBehaviorMetrics = startBehaviorMetrics()
    return stopBehaviorMetrics
  }, [])

  const loadConfig = useCallback(async () => {
    const response = await fetch('/api/admin/config', { cache: 'no-store' })
    if (!response.ok) throw new Error(`HTTP ${response.status}`)
    const data = await response.json()
    setConfig(normaliseConfig(data))
  }, [])

  useEffect(() => {
    let cancelled = false
    loadConfig().catch(() => {
      if (!cancelled) setConfig(normaliseConfig(null))
    })
    const handleFocus = () => {
      loadConfig().catch(() => {})
    }
    window.addEventListener('focus', handleFocus)
    return () => {
      cancelled = true
      window.removeEventListener('focus', handleFocus)
    }
  }, [loadConfig])

  const activeServiceConfig = config.serviceDetails?.[form.interested_product]
  const budgetMin = activeServiceConfig?.budgetMin ?? config.budgetMin
  const budgetMax = activeServiceConfig?.budgetMax ?? config.budgetMax
  const budgetStep = activeServiceConfig?.budgetStep ?? config.budgetStep
  const budgetPresets = activeServiceConfig?.budgetPresets ?? config.budgetPresets
  const contactMethods = activeServiceConfig?.contactMethods ?? config.contactMethods

  useEffect(() => {
    const midpoint =
      budgetMin + Math.round((budgetMax - budgetMin) / 2 / budgetStep) * budgetStep
    setSliderValue(Math.min(budgetMax, Math.max(budgetMin, midpoint)))
  }, [budgetMin, budgetMax, budgetStep])

  const budgetText = useMemo(
    () => selectedPreset ?? `${formatMoney(sliderValue)} ₽`,
    [selectedPreset, sliderValue],
  )

  const trackClick = useCallback((label) => {
    trackerRef.current?.recordClick(label)
  }, [])

  const setField = useCallback((name, value) => {
    setForm((prev) => ({ ...prev, [name]: value }))
    setErrors((prev) => {
      if (!prev[name]) return prev
      const next = { ...prev }
      delete next[name]
      return next
    })
  }, [])

  const handleServiceSelect = (service) => {
    setField('interested_product', service)
    setSelectedPreset(null)
    trackClick(`Услуга: ${service}`)
    loadConfig().catch(() => {})
  }

  const handlePresetSelect = (preset) => {
    setSelectedPreset(preset)
    const numeric = parsePresetNumber(preset)
    if (Number.isFinite(numeric) && numeric >= 0) {
      setSliderValue(Math.min(budgetMax, Math.max(budgetMin, numeric)))
    }
    trackClick(`Бюджет: ${preset}`)
  }

  const handleContactSelect = (method) => {
    setField('preferred_contact', method)
    trackClick(`Способ связи: ${method}`)
  }

  const handleSubmit = async (event) => {
    event.preventDefault()
    const validationErrors = validateForm(form, consent)
    setErrors(validationErrors)
    if (Object.keys(validationErrors).length > 0) {
      const firstKey = Object.keys(validationErrors)[0]
      const el = document.getElementById(`field-${firstKey}`)
      el?.scrollIntoView({ behavior: 'smooth', block: 'center' })
      el?.focus?.({ preventScroll: true })
      return
    }

    setSubmitting(true)
    setSubmitError('')
    trackClick('Отправка заявки')

    const lead = {}
    for (const key of LEAD_FIELDS) {
      const value = (form[key] ?? '').trim()
      lead[key] = value === '' ? null : value
    }
    lead.first_name = form.first_name.trim()
    lead.last_name = form.last_name.trim()
    lead.budget = budgetText

    const payload = {
      ...lead,
      metrics: trackerRef.current ? trackerRef.current.snapshot() : undefined,
    }

    try {
      const response = await fetch('/api/leads/submissions', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      })
      if (!response.ok) {
        let detail = `Не удалось отправить заявку (код ${response.status})`
        try {
          const body = await response.json()
          if (typeof body?.detail === 'string') detail = body.detail
          else if (Array.isArray(body?.detail)) {
            detail = body.detail.map((item) => item.msg || String(item)).join('; ')
          }
        } catch {
          // ignore body parse errors
        }
        throw new Error(detail)
      }
      setSubmitted(true)
      window.scrollTo({ top: 0, behavior: 'smooth' })
    } catch (error) {
      setSubmitError(error?.message || 'Не удалось отправить заявку. Попробуйте ещё раз.')
    } finally {
      setSubmitting(false)
    }
  }

  const handleReset = () => {
    setForm(EMPTY_FORM)
    setConsent(false)
    setErrors({})
    setSelectedPreset(null)
    setSubmitError('')
    setSubmitted(false)
    const midpoint =
      budgetMin + Math.round((budgetMax - budgetMin) / 2 / budgetStep) * budgetStep
    setSliderValue(Math.min(budgetMax, Math.max(budgetMin, midpoint)))
    trackerRef.current?.reset()
  }

  const sliderPercent =
    budgetMax > budgetMin
      ? ((sliderValue - budgetMin) / (budgetMax - budgetMin)) * 100
      : 100

  return (
    <div className="page">
      <div className="orbs" aria-hidden="true">
        {Array.from({ length: ORB_COUNT }).map((_, index) => (
          <span key={index} className={`orb orb-${index + 1}`} />
        ))}
      </div>
      <div className="grain" aria-hidden="true" />

      <header className="site-header">
        <a className="brand" href="#top" aria-label="Autell Barsky — на главную">
          <span className="brand-mark">AB</span>
          <span className="brand-text">
            <span className="brand-name">Autell Barsky</span>
            <span className="brand-sub">Automotive Atelier</span>
          </span>
        </a>
        <div className="header-meta">
          <span className="status-dot" aria-hidden="true" />
          Принимаем заявки · Ежедневно 09:00 — 21:00
        </div>
      </header>

      <main id="top">
        <section className="hero">
          <p className="eyebrow">Premium Car Care · Est. 2014</p>
          <h1>
            Безупречный уход
            <br />
            <em>за вашим автомобилем</em>
          </h1>
          <p className="hero-sub">
            Расскажите о задаче — мы свяжемся с вами, подберём решение и назовём точную
            стоимость.
          </p>
        </section>

        <section className="form-shell" aria-label="Форма заявки">
          {submitted ? (
            <div className="success-panel" role="status">
              <div className="success-ring" aria-hidden="true">
                <svg viewBox="0 0 48 48" fill="none">
                  <path
                    d="M12 25.5L20.5 34L36 16"
                    strokeWidth="2.2"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  />
                </svg>
              </div>
              <p className="eyebrow">Заявка принята</p>
              <h2>Спасибо, {form.first_name || 'мы получили вашу заявку'}!</h2>
              <p>
                Мы уже получили вашу заявку и свяжемся с вами в ближайшее время, чтобы
                обсудить детали и подобрать лучшее решение.
              </p>
              <dl className="success-summary">
                {form.interested_product && (
                  <div>
                    <dt>Услуга</dt>
                    <dd>{form.interested_product}</dd>
                  </div>
                )}
                <div>
                  <dt>Бюджет</dt>
                  <dd>{budgetText}</dd>
                </div>
                {(form.phone || form.email) && (
                  <div>
                    <dt>Связь</dt>
                    <dd>{[form.phone, form.email].filter(Boolean).join(' · ')}</dd>
                  </div>
                )}
              </dl>
              <button type="button" className="submit-btn" onClick={handleReset}>
                <span>Отправить ещё одну заявку</span>
                <span className="btn-arrow" aria-hidden="true">
                  →
                </span>
              </button>
            </div>
          ) : (
            <form onSubmit={handleSubmit} noValidate>
              {submitError && (
                <div className="banner-error" role="alert">
                  {submitError}
                </div>
              )}

              <section className="form-section">
                <div className="section-head">
                  <span className="section-index">01</span>
                  <div>
                    <h2>Выберите услугу</h2>
                    <p className="section-note">Что требуется вашему автомобилю?</p>
                  </div>
                </div>

                <div className="service-grid" role="radiogroup" aria-label="Услуги">
                  {config.services.map((service) => {
                    const active = form.interested_product === service
                    return (
                      <button
                        type="button"
                        key={service}
                        role="radio"
                        aria-checked={active}
                        className={`service-card ${active ? 'is-active' : ''}`}
                        onClick={() => handleServiceSelect(service)}
                      >
                        <span className="service-dot" aria-hidden="true" />
                        <span className="service-name">{service}</span>
                      </button>
                    )
                  })}
                </div>
                {errors.interested_product && (
                  <p className="field-error">{errors.interested_product}</p>
                )}

                <div className="field-grid">
                  <Field
                    label="Интересующая услуга или продукт"
                    htmlFor="field-interested_product"
                    error={errors.interested_product}
                    required
                  >
                    <input
                      id="field-interested_product"
                      type="text"
                      value={form.interested_product}
                      onChange={(event) =>
                        setField('interested_product', event.target.value)
                      }
                      placeholder="Например, керамическое покрытие"
                    />
                  </Field>
                  <Field label="Тип задачи" htmlFor="field-task_type">
                    <input
                      id="field-task_type"
                      type="text"
                      value={form.task_type}
                      onChange={(event) => setField('task_type', event.target.value)}
                      placeholder="Например, комплексный уход"
                    />
                  </Field>
                </div>
              </section>

              <section className="form-section">
                <div className="section-head">
                  <span className="section-index">02</span>
                  <div>
                    <h2>О задаче</h2>
                    <p className="section-note">
                      Несколько деталей помогут подготовить точное предложение.
                    </p>
                  </div>
                </div>

                <div className="field-grid">
                  <Field label="Сфера деятельности" htmlFor="field-business_niche">
                    <input
                      id="field-business_niche"
                      type="text"
                      value={form.business_niche}
                      onChange={(event) => setField('business_niche', event.target.value)}
                      placeholder="Автобизнес, частный клиент, такси и т.д."
                    />
                  </Field>
                  <Field label="Роль в компании" htmlFor="field-role_in_company">
                    <input
                      id="field-role_in_company"
                      type="text"
                      value={form.role_in_company}
                      onChange={(event) => setField('role_in_company', event.target.value)}
                      placeholder="Собственник, управляющий, руководитель"
                    />
                  </Field>

                  <Field label="Размер компании" htmlFor="field-company_size">
                    <select
                      id="field-company_size"
                      value={form.company_size}
                      onChange={(event) => setField('company_size', event.target.value)}
                    >
                      <option value="">Выберите вариант</option>
                      <option value="1–10 человек">1–10 человек</option>
                      <option value="11–50 человек">11–50 человек</option>
                      <option value="51–200 человек">51–200 человек</option>
                      <option value="200+ человек">200+ человек</option>
                    </select>
                  </Field>
                  <Field label="Масштаб бизнеса" htmlFor="field-business_size">
                    <select
                      id="field-business_size"
                      value={form.business_size}
                      onChange={(event) => setField('business_size', event.target.value)}
                    >
                      <option value="">Выберите вариант</option>
                      <option value="Микро">Микро</option>
                      <option value="Малый">Малый</option>
                      <option value="Средний">Средний</option>
                      <option value="Крупный">Крупный</option>
                    </select>
                  </Field>

                  <Field label="Желаемый срок" htmlFor="field-result_deadline">
                    <input
                      id="field-result_deadline"
                      type="text"
                      value={form.result_deadline}
                      onChange={(event) => setField('result_deadline', event.target.value)}
                      placeholder="Например, до конца недели"
                    />
                  </Field>
                  <Field label="Объём задачи" htmlFor="field-task_volume">
                    <input
                      id="field-task_volume"
                      type="text"
                      value={form.task_volume}
                      onChange={(event) => setField('task_volume', event.target.value)}
                      placeholder="Например, 2 автомобиля"
                    />
                  </Field>

                  <Field
                    label="Необходимый объём / пожелания"
                    htmlFor="field-need_volume"
                    className="field-span-2"
                  >
                    <textarea
                      id="field-need_volume"
                      value={form.need_volume}
                      onChange={(event) => setField('need_volume', event.target.value)}
                      placeholder="Опишите желаемый результат и объём работ"
                    />
                  </Field>
                  <Field
                    label="Дополнительно о бизнесе или автомобиле"
                    htmlFor="field-business_info"
                    className="field-span-2"
                  >
                    <textarea
                      id="field-business_info"
                      value={form.business_info}
                      onChange={(event) => setField('business_info', event.target.value)}
                      placeholder="Марка и модель автомобиля, состояние покрытия, особенности"
                    />
                  </Field>
                </div>
              </section>

              <section className="form-section">
                <div className="section-head">
                  <span className="section-index">03</span>
                  <div>
                    <h2>Бюджет</h2>
                    <p className="section-note">Ориентир, который поможет подобрать решение.</p>
                  </div>
                </div>

                <div className="budget-box">
                  <div className="budget-readout">
                    <span className="budget-label">Ориентировочный бюджет</span>
                    <span className="budget-value">{budgetText}</span>
                  </div>
                  <input
                    type="range"
                    className="budget-range"
                    min={budgetMin}
                    max={budgetMax}
                    step={budgetStep}
                    value={sliderValue}
                    aria-label="Бюджет"
                    style={{
                      background: `linear-gradient(90deg, var(--gold-light) 0%, var(--gold) ${sliderPercent}%, rgba(193,154,91,.2) ${sliderPercent}%, rgba(193,154,91,.2) 100%)`,
                    }}
                    onChange={(event) => {
                      setSliderValue(Number(event.target.value))
                      setSelectedPreset(null)
                    }}
                  />
                  <div className="budget-bounds">
                    <span>{formatMoney(budgetMin)} ₽</span>
                    <span>{formatMoney(budgetMax)} ₽</span>
                  </div>
                  {budgetPresets.length > 0 && (
                    <div className="chip-row">
                      {budgetPresets.map((preset) => (
                        <button
                          type="button"
                          key={preset}
                          className={`chip ${selectedPreset === preset ? 'is-active' : ''}`}
                          onClick={() => handlePresetSelect(preset)}
                        >
                          {preset}
                        </button>
                      ))}
                    </div>
                  )}
                </div>
              </section>

              <section className="form-section">
                <div className="section-head">
                  <span className="section-index">04</span>
                  <div>
                    <h2>Контакты</h2>
                    <p className="section-note">Как с вами удобнее связаться?</p>
                  </div>
                </div>

                <div className="field-grid field-grid-3">
                  <Field
                    label="Фамилия"
                    htmlFor="field-last_name"
                    error={errors.last_name}
                    required
                  >
                    <input
                      id="field-last_name"
                      type="text"
                      autoComplete="family-name"
                      value={form.last_name}
                      onChange={(event) => setField('last_name', event.target.value)}
                      placeholder="Иванов"
                    />
                  </Field>
                  <Field label="Имя" htmlFor="field-first_name" error={errors.first_name} required>
                    <input
                      id="field-first_name"
                      type="text"
                      autoComplete="given-name"
                      value={form.first_name}
                      onChange={(event) => setField('first_name', event.target.value)}
                      placeholder="Александр"
                    />
                  </Field>
                  <Field label="Отчество" htmlFor="field-patronymic">
                    <input
                      id="field-patronymic"
                      type="text"
                      autoComplete="additional-name"
                      value={form.patronymic}
                      onChange={(event) => setField('patronymic', event.target.value)}
                      placeholder="Сергеевич"
                    />
                  </Field>
                </div>

                <div className="field-grid" style={{ marginTop: 18 }}>
                  <Field label="Телефон" htmlFor="field-phone" error={errors.phone}>
                    <input
                      id="field-phone"
                      type="tel"
                      inputMode="tel"
                      autoComplete="tel"
                      value={form.phone}
                      onChange={(event) => setField('phone', formatPhone(event.target.value))}
                      placeholder="+7 (___) ___-__-__"
                    />
                  </Field>
                  <Field label="Email" htmlFor="field-email" error={errors.email}>
                    <input
                      id="field-email"
                      type="email"
                      inputMode="email"
                      autoComplete="email"
                      value={form.email}
                      onChange={(event) => setField('email', event.target.value)}
                      placeholder="name@example.com"
                    />
                  </Field>

                  <Field
                    label="Предпочтительный способ связи"
                    className="field-span-2"
                  >
                    <div className="chip-row" role="group" aria-label="Способ связи">
                      {contactMethods.map((method) => (
                        <button
                          type="button"
                          key={method}
                          className={`chip ${
                            form.preferred_contact === method ? 'is-active' : ''
                          }`}
                          onClick={() => handleContactSelect(method)}
                        >
                          {method}
                        </button>
                      ))}
                    </div>
                  </Field>

                  <Field label="Удобное время для звонка" htmlFor="field-convenient_time">
                    <select
                      id="field-convenient_time"
                      value={form.convenient_time}
                      onChange={(event) => setField('convenient_time', event.target.value)}
                    >
                      <option value="">Любое время</option>
                      <option value="Утро (9:00–12:00)">Утро (9:00–12:00)</option>
                      <option value="День (12:00–17:00)">День (12:00–17:00)</option>
                      <option value="Вечер (17:00–21:00)">Вечер (17:00–21:00)</option>
                    </select>
                  </Field>

                  <Field
                    label="Комментарии"
                    htmlFor="field-comments"
                    className="field-span-2"
                  >
                    <textarea
                      id="field-comments"
                      value={form.comments}
                      onChange={(event) => setField('comments', event.target.value)}
                      placeholder="Любые дополнительные вопросы или пожелания"
                    />
                  </Field>
                </div>

                <div className="consent-wrap">
                  <label className="consent">
                    <input
                      type="checkbox"
                      checked={consent}
                      onChange={(event) => {
                        setConsent(event.target.checked)
                        setErrors((prev) => {
                          if (!prev.consent) return prev
                          const next = { ...prev }
                          delete next.consent
                          return next
                        })
                      }}
                    />
                    <span className="consent-box" aria-hidden="true" />
                    <span>
                      Я согласен(на) на обработку персональных данных и получение обратной
                      связи по заявке
                    </span>
                  </label>
                  {errors.consent && <p className="field-error">{errors.consent}</p>}
                </div>

                <div className="submit-row">
                  <p className="submit-note">
                    Ответим в рабочее время в течение 15 минут. Ваши данные используются
                    только для обработки заявки.
                  </p>
                  <button type="submit" className="submit-btn" disabled={submitting}>
                    {submitting ? (
                      <>
                        <span className="spinner" aria-hidden="true" />
                        <span>Отправляем…</span>
                      </>
                    ) : (
                      <>
                        <span>Отправить заявку</span>
                        <span className="btn-arrow" aria-hidden="true">
                          →
                        </span>
                      </>
                    )}
                  </button>
                </div>
              </section>
            </form>
          )}
        </section>
      </main>

      <footer>© {new Date().getFullYear()} Autell Barsky · Premium Automotive Atelier</footer>
    </div>
  )
}
