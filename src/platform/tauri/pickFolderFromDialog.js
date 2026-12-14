import { readFileFromPath } from './readFileFromPath.js'

export async function pickFolderFromDialog() {
  const { invoke } = await import('@tauri-apps/api/core')
  const folder = await invoke('pick_folder')
  if (!folder) return null

  function toEntry(entry) {
    if (entry.kind === 'folder') {
      return {
        ...entry,
        loadEntries: async () => {
          const children = await invoke('list_folder', { path: entry.path })
          return children.map(toEntry)
        },
      }
    }
    return {
      ...entry,
      read: async () => {
        const file = await readFileFromPath(entry.path)
        if (!file) throw new Error('Could not read the file.')
        return file.content
      },
    }
  }

  return { kind: 'folder', ...folder, entries: folder.entries.map(toEntry) }
}
