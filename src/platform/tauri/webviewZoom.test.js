import { describe, expect, it } from 'vitest'
import {
  DEFAULT_ZOOM,
  WHEEL_ZOOM_THRESHOLD,
  ZOOM_LEVELS,
  ZOOM_STORAGE_KEY,
  formatZoomPercent,
  nearestZoom,
  nextWheelZoom,
  readStoredZoom,
  stepZoom,
  writeStoredZoom,
  zoomCommand,
  zoomLevelAfter,
} from './webviewZoom.js'

const PERCENTS = [50, 67, 75, 80, 90, 100, 110, 125, 150, 175, 200, 250, 300]

const key = (options) => ({
  key: '=',
  code: 'Equal',
  ctrlKey: false,
  metaKey: false,
  altKey: false,
  shiftKey: false,
  ...options,
})

describe('webview zoom steps', () => {
  it('walks every browser-like level and stops at 50% and 300%', () => {
    let level = ZOOM_LEVELS[0]
    const up = [formatZoomPercent(level)]
    for (let guard = 0; guard < ZOOM_LEVELS.length + 2; guard += 1) {
      const next = stepZoom(level, 1)
      if (next === level) break
      level = next
      up.push(formatZoomPercent(level))
    }
    expect(up).toEqual(PERCENTS.map((percent) => `${percent}%`))
    expect(stepZoom(level, 1)).toBe(level)

    const down = [formatZoomPercent(level)]
    for (let guard = 0; guard < ZOOM_LEVELS.length + 2; guard += 1) {
      const next = stepZoom(level, -1)
      if (next === level) break
      level = next
      down.push(formatZoomPercent(level))
    }
    expect(down).toEqual([...PERCENTS].reverse().map((percent) => `${percent}%`))
    expect(stepZoom(ZOOM_LEVELS[0], -1)).toBe(ZOOM_LEVELS[0])
  })

  it('moves to the neighboring step when the current factor sits between levels', () => {
    expect(stepZoom(0.95, 1)).toBe(1)
    expect(stepZoom(0.95, -1)).toBe(0.9)
    expect(stepZoom(0.67, 1)).toBe(0.75)
    expect(stepZoom(1, -1)).toBe(0.9)
    expect(stepZoom(1, 1)).toBe(1.1)
  })

  it('resets to 100% and keeps an unknown command unchanged', () => {
    expect(zoomLevelAfter(2.5, 'reset')).toBe(DEFAULT_ZOOM)
    expect(zoomLevelAfter(1.25, 'in')).toBe(1.5)
    expect(zoomLevelAfter(1.25, 'out')).toBe(1.1)
    expect(zoomLevelAfter(1.25, null)).toBe(1.25)
  })

  it('snaps stored factors to the nearest step, preferring 100% on a tie', () => {
    expect(nearestZoom(1.5)).toBe(1.5)
    expect(nearestZoom(0.67)).toBe(0.67)
    expect(nearestZoom(4)).toBe(3)
    expect(nearestZoom(0.1)).toBe(0.5)
    expect(nearestZoom(0.95)).toBe(1)
  })
})

describe('stored zoom', () => {
  function memoryStorage(initial = {}) {
    const values = { ...initial }
    return {
      getItem: (name) => (Object.hasOwn(values, name) ? values[name] : null),
      setItem: (name, value) => { values[name] = String(value) },
      values,
    }
  }

  it('reads a saved level and falls back to 100% for empty or invalid values', () => {
    const storage = memoryStorage({ [ZOOM_STORAGE_KEY]: '1.25' })
    expect(readStoredZoom(storage)).toBe(1.25)
    expect(readStoredZoom(memoryStorage())).toBe(DEFAULT_ZOOM)
    expect(readStoredZoom(memoryStorage({ [ZOOM_STORAGE_KEY]: '  ' }))).toBe(DEFAULT_ZOOM)
    expect(readStoredZoom(memoryStorage({ [ZOOM_STORAGE_KEY]: 'nope' }))).toBe(DEFAULT_ZOOM)
    expect(readStoredZoom(memoryStorage({ [ZOOM_STORAGE_KEY]: '0' }))).toBe(DEFAULT_ZOOM)
    expect(readStoredZoom(memoryStorage({ [ZOOM_STORAGE_KEY]: '-2' }))).toBe(DEFAULT_ZOOM)
    expect(readStoredZoom({ getItem: () => { throw new Error('blocked') } })).toBe(DEFAULT_ZOOM)
  })

  it('normalizes an in-between saved factor before writing it back', () => {
    const storage = memoryStorage({ [ZOOM_STORAGE_KEY]: '0.95' })
    const level = readStoredZoom(storage)
    writeStoredZoom(storage, level)
    expect(storage.values[ZOOM_STORAGE_KEY]).toBe('1')
  })
})

describe('zoom shortcuts', () => {
  it('zooms in on Ctrl/Cmd =, +, Shift+=, and numpad add', () => {
    expect(zoomCommand(key({ ctrlKey: true }))).toBe('in')
    expect(zoomCommand(key({ metaKey: true, key: '+', shiftKey: true }))).toBe('in')
    expect(zoomCommand(key({ ctrlKey: true, key: '=', shiftKey: true }))).toBe('in')
    expect(zoomCommand(key({ ctrlKey: true, key: '+', code: 'BracketRight' }))).toBe('in')
    expect(zoomCommand(key({ metaKey: true, key: '+', code: 'NumpadAdd' }))).toBe('in')
  })

  it('zooms out on Ctrl/Cmd minus and numpad subtract, and resets on 0', () => {
    expect(zoomCommand(key({ ctrlKey: true, key: '-', code: 'Minus' }))).toBe('out')
    expect(zoomCommand(key({ metaKey: true, key: '-', code: 'NumpadSubtract' }))).toBe('out')
    expect(zoomCommand(key({ ctrlKey: true, key: '-', code: 'Slash' }))).toBe('out')
    expect(zoomCommand(key({ ctrlKey: true, key: '0', code: 'Digit0' }))).toBe('reset')
    expect(zoomCommand(key({ metaKey: true, key: '0', code: 'Numpad0' }))).toBe('reset')
  })

  it('ignores shortcuts without exactly one of Ctrl or Cmd, and Shift on minus or zero', () => {
    expect(zoomCommand(key({}))).toBeNull()
    expect(zoomCommand(key({ ctrlKey: true, metaKey: true }))).toBeNull()
    expect(zoomCommand(key({ ctrlKey: true, altKey: true }))).toBeNull()
    expect(zoomCommand(key({ ctrlKey: true, key: '_', code: 'Minus', shiftKey: true }))).toBeNull()
    expect(zoomCommand(key({ metaKey: true, key: ')', code: 'Digit0', shiftKey: true }))).toBeNull()
    expect(zoomCommand(key({ ctrlKey: true, key: 'b', code: 'KeyB' }))).toBeNull()
  })
})

describe('ctrl or cmd wheel zoom', () => {
  const wheel = (options) => ({
    deltaY: 0,
    deltaMode: 0,
    ctrlKey: false,
    metaKey: false,
    altKey: false,
    ...options,
  })

  it('steps once per wheel notch and accumulates small trackpad deltas', () => {
    expect(nextWheelZoom(0, wheel({ deltaY: -100, ctrlKey: true }))).toEqual({
      accumulated: 0, direction: 1, handled: true,
    })
    expect(nextWheelZoom(0, wheel({ deltaY: 120, metaKey: true }))).toEqual({
      accumulated: 0, direction: -1, handled: true,
    })

    const partial = nextWheelZoom(0, wheel({ deltaY: -30, ctrlKey: true }))
    expect(partial).toEqual({ accumulated: -30, direction: 0, handled: true })
    expect(nextWheelZoom(partial.accumulated, wheel({ deltaY: -50, ctrlKey: true }))).toEqual({
      accumulated: 0, direction: 1, handled: true,
    })
  })

  it('treats line and page deltas as a single step and ignores unmodified scrolling', () => {
    expect(nextWheelZoom(0, wheel({ deltaY: -3, deltaMode: 1, ctrlKey: true }))).toEqual({
      accumulated: -48, direction: 0, handled: true,
    })
    expect(nextWheelZoom(0, wheel({ deltaY: 1, deltaMode: 2, metaKey: true })).direction).toBe(-1)
    expect(nextWheelZoom(12, wheel({ deltaY: -40 }))).toEqual({
      accumulated: 12, direction: 0, handled: false,
    })
    expect(nextWheelZoom(0, wheel({ deltaY: 0, ctrlKey: true })).handled).toBe(false)
    expect(nextWheelZoom(0, wheel({ deltaY: -100, ctrlKey: true, altKey: true })).handled).toBe(false)
    expect(nextWheelZoom(0, wheel({ deltaY: -WHEEL_ZOOM_THRESHOLD, ctrlKey: true, metaKey: true })).handled).toBe(false)
  })
})
