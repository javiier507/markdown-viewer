// Browser-like page zoom steps, from 50% through 300%.
export const ZOOM_LEVELS = [0.5, 0.67, 0.75, 0.8, 0.9, 1, 1.1, 1.25, 1.5, 1.75, 2, 2.5, 3]

export const DEFAULT_ZOOM = 1

export const ZOOM_STORAGE_KEY = 'markdown-viewer.zoom'

export const ZOOM_NOTICE_MS = 1200

// One mouse-wheel notch is typically about 100 pixels. Trackpads send much smaller deltas.
export const WHEEL_ZOOM_THRESHOLD = 80

const EPSILON = 1e-6

function zoomDistance(level, value) {
  return Math.abs(Math.round(level * 1000) - Math.round(value * 1000))
}

export function nearestZoom(value) {
  return ZOOM_LEVELS.reduce((best, level) => {
    const distance = zoomDistance(level, value)
    const bestDistance = zoomDistance(best, value)
    if (distance < bestDistance) return level
    if (distance === bestDistance && Math.abs(level - DEFAULT_ZOOM) < Math.abs(best - DEFAULT_ZOOM)) return level
    return best
  })
}

export function stepZoom(current, direction) {
  const levels = direction > 0 ? ZOOM_LEVELS : [...ZOOM_LEVELS].reverse()
  const next = levels.find((level) => (
    direction > 0 ? level > current + EPSILON : level < current - EPSILON
  ))
  if (next != null) return next
  return direction > 0 ? ZOOM_LEVELS[ZOOM_LEVELS.length - 1] : ZOOM_LEVELS[0]
}

export function zoomLevelAfter(level, command) {
  if (command === 'reset') return DEFAULT_ZOOM
  if (command === 'in') return stepZoom(level, 1)
  if (command === 'out') return stepZoom(level, -1)
  return level
}

export function formatZoomPercent(level) {
  return `${Math.round(level * 100)}%`
}

export function readStoredZoom(storage) {
  try {
    const raw = storage.getItem(ZOOM_STORAGE_KEY)
    if (raw == null || raw.trim() === '') return DEFAULT_ZOOM
    const value = Number(raw)
    if (!Number.isFinite(value) || value <= 0) return DEFAULT_ZOOM
    return nearestZoom(value)
  } catch {
    return DEFAULT_ZOOM
  }
}

export function writeStoredZoom(storage, level) {
  storage.setItem(ZOOM_STORAGE_KEY, String(level))
}

function hasZoomModifier(event) {
  return !event.altKey && event.ctrlKey !== event.metaKey
}

// Ctrl/Cmd plus "=" or "+", including Shift+= and the numpad. Minus and 0 ignore Shift.
export function zoomCommand(event) {
  if (!hasZoomModifier(event)) return null
  const { key, code } = event
  if (key === '+' || key === '=' || code === 'Equal' || code === 'NumpadAdd') return 'in'
  if (event.shiftKey) return null
  if (key === '-' || code === 'Minus' || code === 'NumpadSubtract') return 'out'
  if (key === '0' || code === 'Digit0' || code === 'Numpad0') return 'reset'
  return null
}

export function nextWheelZoom(accumulated, event) {
  if (!hasZoomModifier(event) || !event.deltaY) {
    return { accumulated, direction: 0, handled: false }
  }
  const unit = event.deltaMode === 1 ? 16 : event.deltaMode === 2 ? WHEEL_ZOOM_THRESHOLD : 1
  const total = accumulated + event.deltaY * unit
  if (Math.abs(total) < WHEEL_ZOOM_THRESHOLD) {
    return { accumulated: total, direction: 0, handled: true }
  }
  return { accumulated: 0, direction: total > 0 ? -1 : 1, handled: true }
}
