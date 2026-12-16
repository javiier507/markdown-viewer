import { act, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import ZoomIndicator from './ZoomIndicator.jsx'
import { useWebviewZoom } from './useWebviewZoom.js'
import { ZOOM_NOTICE_MS, ZOOM_STORAGE_KEY } from './webviewZoom.js'

const setZoom = vi.hoisted(() => vi.fn().mockResolvedValue(undefined))

vi.mock('@tauri-apps/api/webview', () => ({
  getCurrentWebview: () => ({ setZoom }),
}))

function ZoomHarness() {
  const zoom = useWebviewZoom()
  if (!zoom.active) return <div>web</div>
  return <ZoomIndicator label={zoom.label} visible={zoom.visible} />
}

async function flush() {
  await act(async () => {
    await Promise.resolve()
    await Promise.resolve()
  })
}

describe('useWebviewZoom', () => {
  afterEach(() => {
    delete window.__TAURI_INTERNALS__
    localStorage.clear()
    setZoom.mockClear()
    vi.useRealTimers()
  })

  it('leaves browser zoom alone when the page is not running in Tauri', () => {
    render(<ZoomHarness />)
    expect(screen.getByText('web')).toBeInTheDocument()
    const event = new KeyboardEvent('keydown', {
      key: '=', code: 'Equal', ctrlKey: true, bubbles: true, cancelable: true,
    })
    window.dispatchEvent(event)
    expect(event.defaultPrevented).toBe(false)
    expect(setZoom).not.toHaveBeenCalled()
    expect(screen.queryByRole('status')).not.toBeInTheDocument()
  })

  it('restores the saved factor without announcing it, then steps from the keyboard and wheel', async () => {
    vi.useFakeTimers()
    localStorage.setItem(ZOOM_STORAGE_KEY, '1.5')
    window.__TAURI_INTERNALS__ = {}
    render(<ZoomHarness />)
    await flush()

    expect(setZoom).toHaveBeenCalledTimes(1)
    expect(setZoom).toHaveBeenCalledWith(1.5)
    expect(screen.getByRole('status', { hidden: true })).toHaveAttribute('aria-hidden', 'true')

    const zoomIn = new KeyboardEvent('keydown', {
      key: '=', code: 'Equal', ctrlKey: true, bubbles: true, cancelable: true,
    })
    act(() => { window.dispatchEvent(zoomIn) })
    expect(zoomIn.defaultPrevented).toBe(true)
    expect(screen.getByRole('status')).toHaveTextContent('175%')
    expect(localStorage.getItem(ZOOM_STORAGE_KEY)).toBe('1.75')
    await flush()
    expect(setZoom).toHaveBeenLastCalledWith(1.75)

    fireEvent.keyDown(window, { key: '0', code: 'Numpad0', metaKey: true })
    expect(screen.getByRole('status')).toHaveTextContent('100%')
    expect(localStorage.getItem(ZOOM_STORAGE_KEY)).toBe('1')

    fireEvent.wheel(window, { deltaY: 100, ctrlKey: true })
    expect(screen.getByRole('status')).toHaveTextContent('90%')

    act(() => { vi.advanceTimersByTime(ZOOM_NOTICE_MS) })
    expect(screen.getByRole('status', { hidden: true })).toHaveAttribute('aria-hidden', 'true')
  })

  it('shows the limit again when zoom cannot step further', async () => {
    localStorage.setItem(ZOOM_STORAGE_KEY, '3')
    window.__TAURI_INTERNALS__ = {}
    render(<ZoomHarness />)
    await flush()
    setZoom.mockClear()

    fireEvent.keyDown(window, { key: '+', code: 'NumpadAdd', ctrlKey: true })
    expect(screen.getByRole('status')).toHaveTextContent('300%')
    expect(localStorage.getItem(ZOOM_STORAGE_KEY)).toBe('3')
    expect(setZoom).not.toHaveBeenCalled()
  })
})
