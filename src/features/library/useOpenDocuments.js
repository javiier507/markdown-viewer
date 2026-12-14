import { useCallback, useMemo, useRef, useState } from 'react'
import { readPickedFiles } from './readPickedFiles.js'
import { makePathKey } from './fileKey.js'

export function useOpenDocuments() {
  const [documents, setDocuments] = useState([])
  const [activeId, setActiveId] = useState(null)
  const [folders, setFolders] = useState([])
  const lastIdRef = useRef(0)
  const lastDraftNumberRef = useRef(0)
  const pendingFolderFile = useRef(null)
  // Keep pending updates visible to overlapping async reads before React commits.
  const documentsRef = useRef(documents)

  const activeDocument = useMemo(
    () => documents.find((document) => document.id === activeId) ?? null,
    [documents, activeId],
  )

  const replaceDocuments = useCallback((nextDocuments) => {
    documentsRef.current = nextDocuments
    setDocuments(nextDocuments)
  }, [])

  const selectDocument = (id) => {
    pendingFolderFile.current = null
    setActiveId(id)
  }

  const getOpenFileKeys = () => new Map(
    documentsRef.current
      .filter((document) => document.kind === 'file')
      .map((file) => [file.key, file.id]),
  )

  const addFiles = async (fileList) => {
    const loaded = await readPickedFiles(fileList, () => ++lastIdRef.current)
    if (loaded.length === 0) return false

    const existingKeys = getOpenFileKeys()
    const additions = []
    let firstId = null
    for (const file of loaded) {
      const existingId = existingKeys.get(file.key)
      if (existingId != null) {
        if (firstId == null) firstId = existingId
      } else {
        additions.push(file)
        existingKeys.set(file.key, file.id)
        if (firstId == null) firstId = file.id
      }
    }

    if (firstId != null) selectDocument(firstId)
    if (additions.length > 0) {
      replaceDocuments([...documentsRef.current, ...additions])
    }
    return firstId != null
  }

  const addFilesFromPaths = (payloads) => {
    if (payloads.length === 0) return false
    const existingKeys = getOpenFileKeys()
    const additions = []
    let firstId = null
    for (const { path, name, content } of payloads) {
      const key = makePathKey(path)
      let id = existingKeys.get(key)
      if (id == null) {
        id = ++lastIdRef.current
        additions.push({ id, kind: 'file', name, key, path, content })
        existingKeys.set(key, id)
      }
      if (firstId == null) firstId = id
    }
    selectDocument(firstId)
    if (additions.length > 0) {
      replaceDocuments([...documentsRef.current, ...additions])
    }
    return true
  }

  const addFileFromPath = (payload) => addFilesFromPaths([payload])

  const addFolder = (folder) => {
    const id = ++lastIdRef.current
    setFolders((current) => {
      if (folder.path && current.some((item) => item.path === folder.path)) return current
      return [...current, { ...folder, id }]
    })
  }

  const removeFolder = (folderId) => {
    if (pendingFolderFile.current?.folderId === folderId) pendingFolderFile.current = null
    setFolders((current) => current.filter((folder) => folder.id !== folderId))
    const file = documentsRef.current.find((document) => document.folderId === folderId)
    if (file) removeDocument(file.id)
  }

  const openFolderFile = async (folderId, entry) => {
    const currentFile = documentsRef.current.find((document) => document.kind === 'folder-file')
    if (currentFile?.folderId === folderId && currentFile.entry === entry) {
      selectDocument(currentFile.id)
      return true
    }

    const request = { folderId }
    pendingFolderFile.current = request
    let content
    try {
      content = await entry.read()
    } catch (error) {
      if (pendingFolderFile.current !== request) return false
      pendingFolderFile.current = null
      throw error
    }
    if (pendingFolderFile.current !== request) return false

    const file = { id: ++lastIdRef.current, kind: 'folder-file', folderId, entry, name: entry.name, path: entry.path, content }
    replaceDocuments([...documentsRef.current.filter((document) => document.kind !== 'folder-file'), file])
    selectDocument(file.id)
    return true
  }

  const addDraft = (content) => {
    if (!content.trim()) return false

    const draft = {
      id: ++lastIdRef.current,
      kind: 'draft',
      name: `Draft ${++lastDraftNumberRef.current}`,
      content,
    }
    replaceDocuments([...documentsRef.current, draft])
    selectDocument(draft.id)
    return true
  }

  const renameDraft = (id, title) => {
    const name = title.trim()
    const draft = documentsRef.current.find((document) => document.id === id)
    if (!name || draft?.kind !== 'draft' || draft.name === name) return

    replaceDocuments(documentsRef.current.map((document) =>
      document.id === id ? { ...document, name } : document,
    ))
  }

  const removeDocument = (id) => {
    replaceDocuments(documentsRef.current.filter((document) => document.id !== id))
    setActiveId((prev) => (prev === id ? null : prev))
  }

  const updateFileContent = (id, content) => {
    const current = documentsRef.current.find((document) => document.id === id)
    if (!current || current.kind === 'draft' || current.content === content) return
    replaceDocuments(documentsRef.current.map((document) =>
      document.id === id ? { ...document, content } : document,
    ))
  }

  return {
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
  }
}
