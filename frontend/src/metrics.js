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
