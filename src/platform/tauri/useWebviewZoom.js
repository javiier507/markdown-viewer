import { useEffect, useState } from 'react'
import { isTauri } from './pickFilesFromDialog.js'
import {
  ZOOM_NOTICE_MS,
  formatZoomPercent,
  nextWheelZoom,
  readStoredZoom,
  writeStoredZoom,
  zoomCommand,
  zoomLevelAfter,
} from './webviewZoom.js'

// zoomHotkeysEnabled is not one behavior: Windows toggles WebView2 accelerator
// keys, while macOS and Linux inject a 20% polyfill that misses some layouts,
// numpad keys, and Ctrl/Cmd+0. setZoom applies the same factor on WebView2,
// WKWebView, and WebKitGTK, so the steps, persistence, and indicator stay aligned.
export function useWebviewZoom() {
  const active = isTauri()
  const [notice, setNotice] = useState({ label: '', visible: false })

  useEffect(() => {
    if (!active) return undefined

    let cancelled = false
    let level = readStoredZoom(window.localStorage)
    let webviewPromise = null
    let chain = Promise.resolve()
    let hideTimer = 0
    let wheelAccumulated = 0

    const getWebview = () => {
      if (!webviewPromise) {
        webviewPromise = import('@tauri-apps/api/webview')
          .then((module) => module.getCurrentWebview())
          .catch((error) => {
            webviewPromise = null
            throw error
          })
      }
      return webviewPromise
    }

    const queueZoom = (requested) => {
      chain = chain.catch(() => {}).then(async () => {
        if (cancelled) return
        const webview = await getWebview()
        if (cancelled || requested !== level) return
        await webview.setZoom(requested)
      }).catch((error) => {
        console.warn('webview zoom failed:', error)
      })
    }

    const remember = (next) => {
      level = next
      try {
        writeStoredZoom(window.localStorage, next)
      } catch (error) {
        console.warn('could not store zoom level:', error)
      }
      queueZoom(next)
    }

    const show = (next) => {
      setNotice({ label: formatZoomPercent(next), visible: true })
      window.clearTimeout(hideTimer)
      hideTimer = window.setTimeout(() => {
        if (!cancelled) setNotice((current) => ({ ...current, visible: false }))
      }, ZOOM_NOTICE_MS)
    }

    const change = (next) => {
      show(next)
      if (next !== level) remember(next)
    }

    remember(level)

    const onKeyDown = (event) => {
      if (event.defaultPrevented || event.isComposing) return
      const command = zoomCommand(event)
      if (!command) return
      event.preventDefault()
      change(zoomLevelAfter(level, command))
    }

    const onWheel = (event) => {
      const result = nextWheelZoom(wheelAccumulated, event)
      if (!result.handled) return
      event.preventDefault()
      event.stopPropagation()
      wheelAccumulated = result.accumulated
      if (result.direction !== 0) change(zoomLevelAfter(level, result.direction > 0 ? 'in' : 'out'))
    }

    window.addEventListener('keydown', onKeyDown)
    window.addEventListener('wheel', onWheel, { capture: true, passive: false })

    return () => {
      cancelled = true
      window.clearTimeout(hideTimer)
      window.removeEventListener('keydown', onKeyDown)
      window.removeEventListener('wheel', onWheel, { capture: true })
    }
  }, [active])

  return { active, label: notice.label, visible: notice.visible }
}
