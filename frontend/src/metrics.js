const VISITS_KEY = 'autell_visits'
const VISIT_TIMES_KEY = 'autell_visit_times'

function readJson(key, fallback) {
  try {
    const raw = localStorage.getItem(key)
    return raw ? JSON.parse(raw) : fallback
  } catch {
    return fallback
  }
}

export function createMetricsTracker() {
  let startTime = Date.now()
  const clicks = []
  const idleRegions = []
  let lastMoveAt = Date.now()
  let lastPos = { x: 0, y: 0 }
  let lastIdleRecordAt = 0

  const onPointerMove = (event) => {
    lastMoveAt = Date.now()
    lastPos = { x: Math.round(event.clientX), y: Math.round(event.clientY) }
  }
  window.addEventListener('pointermove', onPointerMove, { passive: true })

  const idleTimer = window.setInterval(() => {
    const now = Date.now()
    const idleMs = now - lastMoveAt
    if (idleMs >= 2500 && now - lastIdleRecordAt >= 5000 && idleRegions.length < 30) {
      idleRegions.push({
        x: lastPos.x,
        y: lastPos.y,
        idle_seconds: Math.round(idleMs / 1000),
        timestamp: new Date(now).toISOString(),
      })
      lastIdleRecordAt = now
    }
  }, 1000)

  let previousVisits = 0
  try {
    previousVisits = Number.parseInt(localStorage.getItem(VISITS_KEY) || '0', 10) || 0
  } catch {
    previousVisits = 0
  }

  let pageVisits = readJson(VISIT_TIMES_KEY, [])
  if (!Array.isArray(pageVisits)) pageVisits = []
  pageVisits = [...pageVisits, new Date().toISOString()].slice(-30)

  try {
    localStorage.setItem(VISITS_KEY, String(previousVisits + 1))
    localStorage.setItem(VISIT_TIMES_KEY, JSON.stringify(pageVisits))
  } catch {
    // localStorage may be unavailable — не мешаем отправке заявки
  }

  const technicalInfo = {
    user_agent: navigator.userAgent,
    language: navigator.language,
    platform: navigator.platform,
    timezone: Intl.DateTimeFormat().resolvedOptions().timeZone,
    screen: { width: window.screen.width, height: window.screen.height },
    viewport: { width: window.innerWidth, height: window.innerHeight },
    pixel_ratio: window.devicePixelRatio,
    referrer: document.referrer || null,
    url: window.location.href,
    color_scheme:
      window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light',
  }

  return {
    recordClick(label) {
      if (clicks.length >= 100) return
      clicks.push({ label, timestamp: new Date().toISOString() })
    },
    reset() {
      clicks.length = 0
      idleRegions.length = 0
      startTime = Date.now()
    },
    snapshot() {
      return {
        time_spent_seconds: Math.max(0, Math.round((Date.now() - startTime) / 100) / 10),
        button_clicks: [...clicks],
        cursor_idle_regions: [...idleRegions],
        return_count: previousVisits,
        page_visits: [...pageVisits],
        technical_info: technicalInfo,
      }
    },
    destroy() {
      window.removeEventListener('pointermove', onPointerMove)
      window.clearInterval(idleTimer)
    },
  }
}


function createSessionId() {
  try {
    if (window.crypto && typeof window.crypto.randomUUID === 'function') {
      return window.crypto.randomUUID()
    }
  } catch {
    // ignore
  }
  return `s-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`
}

function getClickLabel(element) {
  const explicit = element.getAttribute('data-metrics-label')
  if (explicit && explicit.trim()) return explicit.trim().slice(0, 120)
  const aria = element.getAttribute('aria-label')
  if (aria && aria.trim()) return aria.trim().slice(0, 120)
  if (element.tagName === 'INPUT') {
    const value = element.getAttribute('value')
    if (value && value.trim()) return value.trim().slice(0, 120)
  }
  const text = (element.innerText || element.textContent || '').replace(/\s+/g, ' ').trim()
  if (text) return text.slice(0, 120)
  const tag = element.tagName.toLowerCase()
  return element.id ? `${tag}#${element.id}` : tag
}

export function startBehaviorMetrics() {
  const startTime = Date.now()
  const sessionId = createSessionId()
  const clickCounts = {}
  const cursorPositions = []
  let lastCursor = { x: 0, y: 0 }
  let stopped = false

  const updateCursor = (event) => {
    if (typeof event.clientX === 'number' && typeof event.clientY === 'number') {
      lastCursor = { x: Math.round(event.clientX), y: Math.round(event.clientY) }
    }
  }
  const updateTouch = (event) => {
    const touch = event.touches && event.touches[0]
    if (touch) {
      lastCursor = { x: Math.round(touch.clientX), y: Math.round(touch.clientY) }
    }
  }
  const onClick = (event) => {
    const target = event.target instanceof Element
      ? event.target.closest('button, a, [role="button"], input[type="button"], input[type="submit"], input[type="reset"]')
      : null
    if (!target) return
    const label = getClickLabel(target)
    clickCounts[label] = (clickCounts[label] || 0) + 1
  }

  window.addEventListener('pointermove', updateCursor, { passive: true })
  window.addEventListener('mousemove', updateCursor, { passive: true })
  window.addEventListener('touchmove', updateTouch, { passive: true })
  document.addEventListener('click', onClick, true)

  const sendMetrics = () => {
    if (stopped) return
    const elapsed = Math.max(0, Math.round((Date.now() - startTime) / 1000))
    cursorPositions.push({
      x: lastCursor.x,
      y: lastCursor.y,
      t: elapsed,
      w: window.innerWidth,
      h: window.innerHeight,
    })
    if (cursorPositions.length > 3600) cursorPositions.shift()

    const payload = {
      application_id: 0,
      time_on_page: elapsed,
      buttons_clicked: JSON.stringify(clickCounts),
      cursor_positions: JSON.stringify(cursorPositions),
      return_frequency: 0,
    }

    fetch('/api/behavior-metrics/', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'X-Metrics-Session': sessionId,
      },
      body: JSON.stringify(payload),
    }).catch(() => {})
  }

  const timer = window.setInterval(sendMetrics, 1000)

  return () => {
    stopped = true
    window.clearInterval(timer)
    window.removeEventListener('pointermove', updateCursor)
    window.removeEventListener('mousemove', updateCursor)
    window.removeEventListener('touchmove', updateTouch)
    document.removeEventListener('click', onClick, true)
  }
}
