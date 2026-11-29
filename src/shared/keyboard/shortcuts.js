export const SHORTCUTS = {
  toggleSidebar: {
    key: 'b',
    mod: true, // Ctrl on Windows/Linux, Cmd on macOS
    ariaKeyShortcuts: 'Control+b Meta+b',
    label: 'Ctrl/Cmd+B',
  },
  refreshFile: {
    key: 'r',
    mod: true,
    ariaKeyShortcuts: 'Control+r Meta+r',
    label: 'Ctrl/Cmd+R',
  },
}

export function matchesShortcut(event, shortcut) {
  if (event.altKey || event.shiftKey) return false
  if (shortcut.mod && event.ctrlKey === event.metaKey) return false
  if (!shortcut.mod && (event.ctrlKey || event.metaKey)) return false
  return event.key.toLowerCase() === shortcut.key
}

export function isEditableTarget(target) {
  if (!(target instanceof Element)) return false
  if (target.closest('input, textarea, select')) return true
  if (typeof target.isContentEditable === 'boolean') return target.isContentEditable

  const editingHost = target.closest(
    '[contenteditable=""], [contenteditable="true" i], [contenteditable="plaintext-only" i], [contenteditable="false" i]',
  )
  return Boolean(editingHost && !editingHost.matches('[contenteditable="false" i]'))
}
