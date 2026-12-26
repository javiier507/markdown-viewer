import { isTauri } from './tauri/pickFilesFromDialog.js'

export async function writeClipboardText(content) {
  if (isTauri()) {
    const text = await content
    const { invoke } = await import('@tauri-apps/api/core')
    await invoke('write_clipboard_text', { text })
    return
  }

  const clipboard = navigator.clipboard
  if (typeof content === 'string') {
    await clipboard.writeText(content)
  } else if (clipboard?.write && typeof ClipboardItem === 'function') {
    // Start the write in the click handler so WebKit retains user activation.
    const plainText = content.then((text) => new Blob([text], { type: 'text/plain' }))
    const write = async () => clipboard.write([new ClipboardItem({ 'text/plain': plainText })])
    await Promise.all([plainText, write()])
  } else {
    const text = await content
    await clipboard.writeText(text)
  }
}
