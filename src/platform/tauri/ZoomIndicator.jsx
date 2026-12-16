import './zoom-indicator.css'

export default function ZoomIndicator({ label, visible }) {
  const shown = Boolean(visible && label)
  return (
    <p
      className={`zoom-indicator${shown ? ' zoom-indicator--visible' : ''}`}
      role="status"
      aria-live="polite"
      aria-atomic="true"
      aria-hidden={shown ? undefined : true}
    >
      {label ? (
        <>
          <span className="zoom-indicator__prefix">Zoom </span>
          {label}
        </>
      ) : null}
    </p>
  )
}
