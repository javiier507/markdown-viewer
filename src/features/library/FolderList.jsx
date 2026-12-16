import { useId, useState } from 'react'
import ChevronIcon from '../../shared/ui/icons/ChevronIcon.jsx'
import CloseIcon from '../../shared/ui/icons/CloseIcon.jsx'
import FileIcon from '../../shared/ui/icons/FileIcon.jsx'
import FolderIcon from '../../shared/ui/icons/FolderIcon.jsx'
import FileItemMenu, { CopyMarkdownMenuItem } from './FileItemMenu.jsx'
import { useFloatingMenu } from './useFloatingMenu.js'

const collator = new Intl.Collator(undefined, { numeric: true, sensitivity: 'base' })

function compareEntries(first, second) {
  if (first.kind !== second.kind) return first.kind === 'folder' ? -1 : 1
  return collator.compare(first.name, second.name)
}

function FolderFile({ entry, depth, isActive, itemRef, onOpen, onCopyMarkdown }) {
  const [error, setError] = useState(false)
  const menu = useFloatingMenu()

  async function openFile() {
    setError(false)
    try {
      await onOpen(entry)
    } catch {
      setError(true)
    }
  }

  return (
    <li>
      <div ref={itemRef} className={`file-item${isActive ? ' file-item--active' : ''}`}>
        <button
          type="button"
          className="file-item__select folder-list__row folder-list__row--file"
          style={{ '--folder-depth': depth }}
          aria-current={isActive ? 'true' : undefined}
          title={entry.name}
          onClick={openFile}
        >
          <FileIcon />
          <span className="file-item__name">{entry.name}</span>
        </button>
        {onCopyMarkdown && (
          <FileItemMenu name={entry.name} menu={menu}>
            <CopyMarkdownMenuItem menu={menu} onCopy={() => onCopyMarkdown(entry)} />
          </FileItemMenu>
        )}
      </div>
      {error && <p className="folder-list__status folder-list__status--error" role="alert">Could not open {entry.name}.</p>}
    </li>
  )
}

function FolderNode({ folder, depth, onClose, activeEntry, activeItemRef, onOpen, onCopyMarkdown }) {
  const [isExpanded, setIsExpanded] = useState(depth === 0)
  const [loadedEntries, setLoadedEntries] = useState(null)
  const [status, setStatus] = useState(null)
  const childrenId = useId()
  const entries = folder.entries ?? loadedEntries

  async function toggleFolder() {
    setIsExpanded(!isExpanded)
    if (isExpanded || entries || status === 'loading') return

    setStatus('loading')
    try {
      setLoadedEntries(await folder.loadEntries())
      setStatus(null)
    } catch {
      setStatus('error')
    }
  }

  return (
    <li>
      <div className="file-item">
        <button
          type="button"
          className="file-item__select folder-list__row"
          style={{ '--folder-depth': depth }}
          aria-expanded={isExpanded}
          aria-controls={childrenId}
          title={folder.path ?? folder.name}
          onClick={toggleFolder}
        >
          <span className="folder-list__chevron"><ChevronIcon /></span>
          <FolderIcon />
          <span className="file-item__name">{folder.name}</span>
        </button>
        {onClose && (
          <div className="file-item__menu-wrap">
            <button
              type="button"
              className="file-item__dots"
              aria-label={`Close folder ${folder.name}`}
              title={`Close folder ${folder.name}`}
              onClick={onClose}
            >
              <CloseIcon />
            </button>
          </div>
        )}
      </div>
      <div id={childrenId} hidden={!isExpanded}>
        {status === 'loading' && <p className="folder-list__status" role="status">Loading folder…</p>}
        {status === 'error' && <p className="folder-list__status folder-list__status--error" role="alert">Could not read this folder.</p>}
        {entries?.length === 0 && <p className="folder-list__status">No Markdown files or subfolders.</p>}
        {entries?.length > 0 && (
          <ul className="folder-list__children">
            {[...entries].sort(compareEntries).map((entry) => entry.kind === 'folder' ? (
              <FolderNode
                key={entry.name}
                folder={entry}
                depth={depth + 1}
                activeEntry={activeEntry}
                activeItemRef={activeItemRef}
                onOpen={onOpen}
                onCopyMarkdown={onCopyMarkdown}
              />
            ) : (
              <FolderFile
                key={entry.name}
                entry={entry}
                depth={depth + 1}
                isActive={entry === activeEntry}
                itemRef={entry === activeEntry ? activeItemRef : null}
                onOpen={onOpen}
                onCopyMarkdown={onCopyMarkdown}
              />
            ))}
          </ul>
        )}
      </div>
    </li>
  )
}

export default function FolderList({ folders, activeDocument, activeItemRef, onOpen, onClose, onCopyMarkdown }) {
  return (
    <ul className="file-list" aria-labelledby="sidebar-folders">
      {folders.map((folder) => (
        <FolderNode
          key={folder.id}
          folder={folder}
          depth={0}
          activeEntry={activeDocument?.folderId === folder.id ? activeDocument.entry : null}
          activeItemRef={activeItemRef}
          onOpen={(entry) => onOpen(folder.id, entry)}
          onCopyMarkdown={onCopyMarkdown && ((entry) => onCopyMarkdown(folder.id, entry))}
          onClose={() => onClose(folder.id)}
        />
      ))}
    </ul>
  )
}
