import { isMarkdownFile } from '../../features/library/supportedFiles.js'

function directoryEntry(handle) {
  return {
    kind: 'folder',
    name: handle.name,
    async loadEntries() {
      const entries = []
      for await (const child of handle.values()) {
        if (child.kind === 'directory') entries.push(directoryEntry(child))
        else if (isMarkdownFile(child.name)) {
          entries.push({
            kind: 'file',
            name: child.name,
            read: async () => (await child.getFile()).text(),
          })
        }
      }
      return entries
    },
  }
}

export async function pickBrowserFolder() {
  const folder = directoryEntry(await window.showDirectoryPicker({ mode: 'read' }))
  return { ...folder, entries: await folder.loadEntries() }
}

// The directory input exposes file paths relative to the selected root.
export function folderFromFiles(files) {
  const rootName = files[0]?.webkitRelativePath?.split('/')[0]
  if (!rootName) return null

  const root = { kind: 'folder', name: rootName, entries: [] }
  const foldersByPath = new Map([['', root]])

  for (const file of files) {
    const segments = file.webkitRelativePath?.split('/')
    if (!segments || segments.length < 2 || segments[0] !== rootName) continue
    let parent = root
    let path = ''
    for (const name of segments.slice(1, -1)) {
      path += `/${name}`
      let folder = foldersByPath.get(path)
      if (!folder) {
        folder = { kind: 'folder', name, entries: [] }
        foldersByPath.set(path, folder)
        parent.entries.push(folder)
      }
      parent = folder
    }
    if (isMarkdownFile(file.name)) {
      parent.entries.push({ kind: 'file', name: file.name, read: () => file.text() })
    }
  }

  return root
}
