import { useRef, useState } from 'react'
import './library.css'
import InstallIcon from '../../shared/ui/icons/InstallIcon.jsx'
import PlusIcon from '../../shared/ui/icons/PlusIcon.jsx'
import SidebarToggleIcon from '../../shared/ui/icons/SidebarToggleIcon.jsx'
import { SHORTCUTS } from '../../shared/keyboard/shortcuts.js'
import DocumentList from './DocumentList.jsx'
import DraftHeading from './DraftHeading.jsx'
import FolderList from './FolderList.jsx'

export default function Sidebar({
  ref,
  documents,
  folders = [],
  activeId,
  activeDocument,
  activeItemRef,
  isCollapsed,
  onAdd,
  onAddFolder,
  onOpenFolderFile,
  onCloseFolder,
  folderError,
  onSelect,
  onRemove,
  onRenameDraft,
  onRefresh,
  writeClipboardText,
  onInstall,
  onToggleCollapse,
}) {
  const toggleLabel = isCollapsed ? 'Expand sidebar' : 'Collapse sidebar'
  const files = documents.filter((document) => document.kind === 'file')
  const drafts = documents.filter((document) => document.kind === 'draft')
  const copyInProgress = useRef(false)
  const [copyStatus, setCopyStatus] = useState('')
  const [copyError, setCopyError] = useState('')

  async function copyMarkdown(content) {
    if (copyInProgress.current) return
    copyInProgress.current = true
    setCopyStatus('Copying Markdown…')
    setCopyError('')
    try {
      await writeClipboardText(typeof content === 'function' ? content() : content)
      setCopyStatus('Markdown copied.')
    } catch (error) {
      console.warn('copy markdown failed:', error)
      setCopyStatus('')
      setCopyError('Could not copy Markdown. Try again.')
    } finally {
      copyInProgress.current = false
    }
  }

  function copyFolderFile(folderId, entry) {
    const opened = documents.find((item) => item.folderId === folderId && item.entry === entry)
    return copyMarkdown(opened?.content ?? (() => entry.read()))
  }

  return (
    <aside ref={ref} className={`sidebar${isCollapsed ? ' sidebar--collapsed' : ''}`}>
      <div id="sidebar-content" className="sidebar__content" hidden={isCollapsed}>
        <header className="sidebar__header">
          <h2 id="sidebar-files" className="sidebar__title">Files</h2>
          <button
            type="button"
            className="sidebar__add"
            onClick={onAdd}
            aria-label="Add file"
            title="Add file"
          >
            <PlusIcon />
          </button>
        </header>

        <div className="sidebar__lists">
          <DocumentList
            documents={files}
            labelledBy="sidebar-files"
            activeId={activeId}
            activeItemRef={activeItemRef}
            onSelect={onSelect}
            onRemove={onRemove}
            onRefresh={onRefresh}
            onCopyMarkdown={copyMarkdown}
          />
          <header className="sidebar__header">
            <DraftHeading key={isCollapsed ? 'collapsed' : 'expanded'} />
          </header>
          <DocumentList
            key={isCollapsed ? 'collapsed' : 'expanded'}
            documents={drafts}
            labelledBy="sidebar-drafts"
            activeId={activeId}
            activeItemRef={activeItemRef}
            onSelect={onSelect}
            onRemove={onRemove}
            onRename={onRenameDraft}
            onCopyMarkdown={copyMarkdown}
          />
          <header className="sidebar__header">
            <h2 id="sidebar-folders" className="sidebar__title">Folders</h2>
            {onAddFolder && (
              <button
                type="button"
                className="sidebar__add"
                onClick={onAddFolder}
                aria-label="Open Folder"
                title="Open Folder"
              >
                <PlusIcon />
              </button>
            )}
          </header>
          {folderError && <p className="folder-list__status folder-list__status--error" role="alert">{folderError}</p>}
          <FolderList
            folders={folders}
            activeDocument={activeDocument}
            activeItemRef={activeItemRef}
            onOpen={onOpenFolderFile}
            onClose={onCloseFolder}
            onCopyMarkdown={copyFolderFile}
          />
        </div>
        <p className="sidebar__copy-message" role="status">{copyStatus}</p>
        <p className="sidebar__copy-message sidebar__copy-message--error" role="alert">{copyError}</p>
      </div>

      <footer className="sidebar__footer">
        {onInstall && (
          <button
            type="button"
            className="sidebar__install"
            onClick={onInstall}
            aria-label="Install app"
            title="Install app"
          >
            <InstallIcon />
          </button>
        )}
        <button
          type="button"
          className="sidebar__toggle"
          onClick={onToggleCollapse}
          aria-controls="sidebar-content"
          aria-expanded={!isCollapsed}
          aria-label={toggleLabel}
          aria-keyshortcuts={SHORTCUTS.toggleSidebar.ariaKeyShortcuts}
          title={`${toggleLabel} (${SHORTCUTS.toggleSidebar.label})`}
        >
          <SidebarToggleIcon isCollapsed={isCollapsed} />
        </button>
      </footer>
    </aside>
  )
}
