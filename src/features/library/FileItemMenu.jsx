import { createPortal } from 'react-dom'
import CopyIcon from '../../shared/ui/icons/CopyIcon.jsx'
import DotsIcon from '../../shared/ui/icons/DotsIcon.jsx'

export default function FileItemMenu({ name, menu, children }) {
  const { isOpen, menuPos, triggerRef, menuRef, openMenu, handleMenuKeyDown } = menu

  return (
    <>
      <div className="file-item__menu-wrap">
        <button
          ref={triggerRef}
          type="button"
          className={`file-item__dots${isOpen ? ' file-item__dots--open' : ''}`}
          onClick={openMenu}
          aria-label={`Options for ${name}`}
          aria-haspopup="menu"
          aria-expanded={isOpen}
        >
          <DotsIcon />
        </button>
      </div>
      {isOpen && createPortal(
        <ul
          ref={menuRef}
          className="file-item__dropdown"
          role="menu"
          style={{ top: menuPos.top, left: menuPos.left }}
          onKeyDown={handleMenuKeyDown}
        >
          {children}
        </ul>,
        document.body
      )}
    </>
  )
}

export function CopyMarkdownMenuItem({ menu, onCopy }) {
  function copy() {
    menu.closeMenu()
    menu.triggerRef.current?.focus()
    onCopy()
  }

  return (
    <li role="none">
      <button type="button" className="file-item__dropdown-action" role="menuitem" onClick={copy}>
        <CopyIcon />
        Copy Markdown
      </button>
    </li>
  )
}
