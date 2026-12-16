import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import './App.css'
import { useOpenDocuments } from '../features/library/useOpenDocuments.js'
import { useScrollActiveIntoView } from '../features/library/useScrollActiveIntoView.js'
import { useTauriOpenFile } from '../platform/tauri/useTauriOpenFile.js'
import { useTauriFileDrop } from '../platform/tauri/useTauriFileDrop.js'
import { readFileFromPath } from '../platform/tauri/readFileFromPath.js'
import { resolveLocalImages } from '../platform/tauri/resolveLocalImages.js'
import { isTauri, pickFilesFromDialog } from '../platform/tauri/pickFilesFromDialog.js'
import { pickFolderFromDialog } from '../platform/tauri/pickFolderFromDialog.js'
import { useWebviewZoom } from '../platform/tauri/useWebviewZoom.js'
import ZoomIndicator from '../platform/tauri/ZoomIndicator.jsx'
import { folderFromFiles, pickBrowserFolder } from '../platform/web/pickFolder.js'
import { useInstallPrompt } from '../platform/web/useInstallPrompt.js'
import { writeClipboardText } from '../platform/writeClipboardText.js'
import { useFileDrop } from '../features/library/useFileDrop.js'
import HiddenFileInput from '../features/library/HiddenFileInput.jsx'
import Sidebar from '../features/library/Sidebar.jsx'
import MarkdownView from '../features/reader/MarkdownView.jsx'
import { SHORTCUTS, isEditableTarget, matchesShortcut } from '../shared/keyboard/shortcuts.js'
import EmptyState from './EmptyState.jsx'

function App() {
  const {
    documents,
    activeId,
    activeDocument,
    addFiles,
    addFileFromPath,
    addFilesFromPaths,
    folders,
    addFolder,
    removeFolder,
    openFolderFile,
    addDraft,
    renameDraft,
    removeDocument,
    selectDocument,
    updateFileContent,
  } = useOpenDocuments()
  const fileInputRef = useRef(null)
  const folderInputRef = useRef(null)
  const [folderError, setFolderError] = useState('')
  const [isSidebarCollapsed, setIsSidebarCollapsed] = useState(false)
  const activeItemRef = useScrollActiveIntoView(activeId, isSidebarCollapsed)
  const sidebarRef = useRef(null)
  const zoom = useWebviewZoom()
  const documentPath = activeDocument?.path
  const resolveImages = useMemo(() => documentPath && isTauri()
    ? (sources) => resolveLocalImages(documentPath, sources)
    : undefined, [documentPath])

  const collapseSidebarOnCompactScreen = useCallback(() => {
    if (!window.matchMedia('(max-width: 1024px)').matches) return
    const sidebar = sidebarRef.current
    if (sidebar?.querySelector('.sidebar__content')?.contains(document.activeElement)) {
      sidebar.querySelector('.sidebar__toggle')?.focus()
    }
    setIsSidebarCollapsed(true)
  }, [])

  const openFiles = async (fileList) => {
    if (await addFiles(fileList)) collapseSidebarOnCompactScreen()
  }
  const openFileFromPath = (payload) => {
    if (addFileFromPath(payload)) collapseSidebarOnCompactScreen()
  }
  const openFilesFromPaths = (payloads) => {
    if (addFilesFromPaths(payloads)) collapseSidebarOnCompactScreen()
  }
  const openDocument = (id) => {
    selectDocument(id)
    collapseSidebarOnCompactScreen()
  }

  useTauriOpenFile(openFileFromPath)
  const nativeDragging = useTauriFileDrop(openFilesFromPaths)
  const { isDragging, ...dropHandlers } = useFileDrop(openFiles)
  const { canInstall, install } = useInstallPrompt()
  const onInstall = canInstall ? install : undefined

  const openFilePicker = async () => {
    if (!isTauri()) {
      fileInputRef.current?.click()
      return
    }
    const payloads = await pickFilesFromDialog()
    if (payloads.length > 0) openFilesFromPaths(payloads)
  }
  function showFolder(folder) {
    if (!folder) return
    addFolder(folder)
    setIsSidebarCollapsed(false)
  }

  async function openFolderPicker() {
    setFolderError('')
    try {
      if (isTauri()) showFolder(await pickFolderFromDialog())
      else if (typeof window.showDirectoryPicker === 'function') showFolder(await pickBrowserFolder())
      else if ('webkitdirectory' in folderInputRef.current) folderInputRef.current.click()
      else setFolderError('This browser does not support opening folders.')
    } catch (error) {
      if (error?.name !== 'AbortError') setFolderError('Could not open the folder.')
    }
  }

  function openPickedFolder(event) {
    const files = Array.from(event.target.files ?? [])
    event.target.value = ''
    if (files.length === 0) return
    const folder = folderFromFiles(files)
    if (folder) showFolder(folder)
    else setFolderError('Could not open the folder.')
  }

  async function selectFolderFile(folderId, entry) {
    if (await openFolderFile(folderId, entry)) collapseSidebarOnCompactScreen()
  }

  const hasLibrary = documents.length > 0 || folders.length > 0
  const toggleSidebar = useCallback(() => {
    setIsSidebarCollapsed((isCollapsed) => !isCollapsed)
  }, [])

  // Only native files keep a path; browser File objects cannot be reread reliably.
  const refreshFile = async (id) => {
    const file = documents.find((document) => document.id === id)
    if (!file?.path) return
    const payload = await readFileFromPath(file.path)
    if (payload) updateFileContent(id, payload.content)
  }
  const refreshFileRef = useRef(refreshFile)
  useEffect(() => {
    refreshFileRef.current = refreshFile
  })

  useEffect(() => {
    const handlePaste = (event) => {
      if (event.defaultPrevented || isEditableTarget(event.target)) return
      if (!addDraft(event.clipboardData?.getData('text/plain') ?? '')) return

      event.preventDefault()
      collapseSidebarOnCompactScreen()
    }

    window.addEventListener('paste', handlePaste)
    return () => window.removeEventListener('paste', handlePaste)
  }, [addDraft, collapseSidebarOnCompactScreen])

  useEffect(() => {
    const handleKeyDown = (event) => {
      if (!hasLibrary || event.defaultPrevented || event.repeat || event.isComposing) return
      const isToggleSidebar = matchesShortcut(event, SHORTCUTS.toggleSidebar)
      const isRefreshFile = matchesShortcut(event, SHORTCUTS.refreshFile)
      if (!isToggleSidebar && !isRefreshFile) return
      if (isRefreshFile && !activeDocument?.path) return
      if (isEditableTarget(event.target)) return

      event.preventDefault()
      if (isToggleSidebar) toggleSidebar()
      else if (activeId != null) refreshFileRef.current(activeId)
    }

    window.addEventListener('keydown', handleKeyDown)
    return () => window.removeEventListener('keydown', handleKeyDown)
  }, [hasLibrary, activeId, activeDocument?.path, toggleSidebar])

  return (
    <div className={`app ${hasLibrary ? '' : 'app--empty'}`} {...dropHandlers}>
      <HiddenFileInput ref={fileInputRef} onFilesSelected={openFiles} />
      <input ref={folderInputRef} type="file" webkitdirectory="" onChange={openPickedFolder} hidden />

      {hasLibrary && (
        <Sidebar
          ref={sidebarRef}
          documents={documents}
          folders={folders}
          activeId={activeId}
          activeDocument={activeDocument}
          activeItemRef={activeItemRef}
          isCollapsed={isSidebarCollapsed}
          onAdd={openFilePicker}
          onAddFolder={openFolderPicker}
          onOpenFolderFile={selectFolderFile}
          onCloseFolder={removeFolder}
          folderError={folderError}
          onSelect={openDocument}
          onRemove={removeDocument}
          onRenameDraft={renameDraft}
          onRefresh={refreshFile}
          writeClipboardText={writeClipboardText}
          onInstall={onInstall}
          onToggleCollapse={toggleSidebar}
        />
      )}

      <main className="content">
        {activeDocument ? (
          <MarkdownView key={activeId} content={activeDocument.content} resolveImages={resolveImages} />
        ) : folders.length > 0 ? (
          <div className="empty-state">Select a Markdown file in the sidebar.</div>
        ) : (
          <EmptyState
            onOpen={openFilePicker}
            onOpenFolder={hasLibrary ? undefined : openFolderPicker}
            folderError={hasLibrary ? undefined : folderError}
            onInstall={onInstall}
          />
        )}
      </main>
      {(isDragging || nativeDragging) && (
        <div className="app__drop-overlay" aria-hidden="true">
          <div className="app__drop-message">Drop Markdown files to open</div>
        </div>
      )}
      {zoom.active && <ZoomIndicator label={zoom.label} visible={zoom.visible} />}
    </div>
  )
}

export default App
