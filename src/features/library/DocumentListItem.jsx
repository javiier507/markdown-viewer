import { useLayoutEffect, useRef, useState } from 'react'
import FileIcon from '../../shared/ui/icons/FileIcon.jsx'
import CloseIcon from '../../shared/ui/icons/CloseIcon.jsx'
import EditIcon from '../../shared/ui/icons/EditIcon.jsx'
import RefreshIcon from '../../shared/ui/icons/RefreshIcon.jsx'
import { SHORTCUTS } from '../../shared/keyboard/shortcuts.js'
import { useFloatingMenu } from './useFloatingMenu.js'
import FileItemMenu, { CopyMarkdownMenuItem } from './FileItemMenu.jsx'

export default function DocumentListItem({
  document: item, isActive, itemRef, onSelect, onRemove, onRefresh, isEditing, onEditChange, onRename, onCopyMarkdown,
}) {
  const menu = useFloatingMenu()
  const { triggerRef, closeMenu } = menu
  const [title, setTitle] = useState('')
  const inputRef = useRef(null)
  const restoreFocusRef = useRef(false)

  useLayoutEffect(() => {
    if (isEditing) {
      inputRef.current?.focus()
      inputRef.current?.select()
    } else if (restoreFocusRef.current) {
      restoreFocusRef.current = false
      triggerRef.current?.focus()
    }
  }, [isEditing, triggerRef])

  function startRename() {
    closeMenu()
    setTitle(item.name)
    onEditChange(item.id)
  }

  function finishRename() {
    restoreFocusRef.current = true
    onEditChange(null)
  }

  function saveRename(event) {
    event.preventDefault()
    if (!title.trim()) return
    onRename(item.id, title)
    finishRename()
  }

  function handleRenameKeyDown(event) {
    if (event.key !== 'Escape' || event.nativeEvent.isComposing) return
    event.preventDefault()
    finishRename()
  }

  function handleRefresh() {
    closeMenu()
    onRefresh(item.id)
  }

  function handleRemove() {
    closeMenu()
    onRemove(item.id)
  }

  return (
    <li
      ref={itemRef}
      className={`file-item${isActive ? ' file-item--active' : ''}`}
    >
      {isEditing ? (
        <form className="file-item__rename" onSubmit={saveRename} onKeyDown={handleRenameKeyDown}>
          <input
            ref={inputRef}
            type="text"
            className="file-item__rename-input"
            aria-label="Draft title"
            value={title}
            onChange={(event) => setTitle(event.target.value)}
          />
          <button type="submit" className="btn file-item__rename-action" disabled={!title.trim()}>
            Save
          </button>
          <button type="button" className="btn file-item__rename-action" onClick={finishRename}>
            Cancel
          </button>
        </form>
      ) : (
        <>
          <button
            type="button"
            className="file-item__select"
            onClick={() => onSelect(item.id)}
            title={item.name}
            aria-current={isActive ? 'true' : undefined}
          >
            <FileIcon />
            <span className="file-item__name">{item.name}</span>
          </button>

          <FileItemMenu name={item.name} menu={menu}>
            {item.kind === 'draft' && onRename && (
              <li role="none">
                <button
                  type="button"
                  className="file-item__dropdown-action"
                  role="menuitem"
                  onClick={startRename}
                >
                  <EditIcon />
                  Rename draft
                </button>
              </li>
            )}
            {item.kind === 'file' && item.path && (
              <li role="none">
                <button
                  type="button"
                  className="file-item__dropdown-action"
                  role="menuitem"
                  onClick={handleRefresh}
                  aria-keyshortcuts={isActive ? SHORTCUTS.refreshFile.ariaKeyShortcuts : undefined}
                >
                  <RefreshIcon />
                  Refresh file
                </button>
              </li>
            )}
            {onCopyMarkdown && (
              <CopyMarkdownMenuItem menu={menu} onCopy={() => onCopyMarkdown(item.content)} />
            )}
            <li role="none">
              <button
                type="button"
                className="file-item__dropdown-action file-item__dropdown-action--danger"
                role="menuitem"
                onClick={handleRemove}
              >
                <CloseIcon />
                {item.kind === 'draft' ? 'Remove draft' : 'Remove file'}
              </button>
            </li>
          </FileItemMenu>
        </>
      )}
    </li>
  )
}
