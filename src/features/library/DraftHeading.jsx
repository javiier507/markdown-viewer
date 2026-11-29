import { useId, useLayoutEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'

const VIEWPORT_MARGIN = 8

export default function DraftHeading() {
  const tooltipId = useId()
  const triggerRef = useRef(null)
  const tooltipRef = useRef(null)
  const [isOpen, setIsOpen] = useState(false)

  useLayoutEffect(() => {
    if (!isOpen) return
    const trigger = triggerRef.current
    const tooltip = tooltipRef.current
    const listArea = trigger.closest('.sidebar__lists')

    const positionTooltip = () => {
      const anchor = trigger.getBoundingClientRect()
      const { width, height } = tooltip.getBoundingClientRect()
      const left = Math.min(anchor.left, window.innerWidth - width - VIEWPORT_MARGIN)
      const top = anchor.bottom + height + VIEWPORT_MARGIN <= window.innerHeight
        ? anchor.bottom
        : anchor.top - height
      tooltip.style.left = `${Math.max(VIEWPORT_MARGIN, left)}px`
      tooltip.style.top = `${Math.max(VIEWPORT_MARGIN, top)}px`
    }

    const close = () => setIsOpen(false)
    const handleScroll = () => {
      const anchor = trigger.getBoundingClientRect()
      const bounds = listArea.getBoundingClientRect()
      if (anchor.bottom <= bounds.top || anchor.top >= bounds.bottom) close()
      else positionTooltip()
    }
    const handleKeyDown = (event) => {
      if (event.key === 'Escape') close()
    }
    const handlePointerDown = (event) => {
      if (!trigger.contains(event.target) && !tooltip.contains(event.target)) close()
    }

    positionTooltip()
    document.addEventListener('keydown', handleKeyDown)
    document.addEventListener('pointerdown', handlePointerDown)
    listArea.addEventListener('scroll', handleScroll)
    window.addEventListener('resize', handleScroll)
    return () => {
      document.removeEventListener('keydown', handleKeyDown)
      document.removeEventListener('pointerdown', handlePointerDown)
      listArea.removeEventListener('scroll', handleScroll)
      window.removeEventListener('resize', handleScroll)
    }
  }, [isOpen])

  const handlePointerLeave = (event) => {
    if (event.pointerType === 'touch') return
    const trigger = triggerRef.current
    const next = event.relatedTarget
    if (next instanceof Node && (trigger.contains(next) || tooltipRef.current.contains(next))) return
    if (!trigger.matches(':focus-visible')) setIsOpen(false)
  }

  return (
    <h2 id="sidebar-drafts" className="sidebar__title">
      <button
        ref={triggerRef}
        type="button"
        className="sidebar__draft-help"
        aria-describedby={tooltipId}
        onPointerEnter={(event) => {
          if (event.pointerType !== 'touch') setIsOpen(true)
        }}
        onPointerLeave={handlePointerLeave}
        onFocus={() => setIsOpen(true)}
        onBlur={() => setIsOpen(false)}
        onClick={() => setIsOpen(true)}
      >
        Draft
      </button>
      {createPortal(
        <div
          ref={tooltipRef}
          id={tooltipId}
          className="sidebar__draft-tooltip"
          role="tooltip"
          hidden={!isOpen}
          onPointerLeave={handlePointerLeave}
        >
          Copy Markdown, then paste it here with Ctrl+V or Cmd+V. Each paste opens a new draft.
        </div>,
        document.body,
      )}
    </h2>
  )
}
