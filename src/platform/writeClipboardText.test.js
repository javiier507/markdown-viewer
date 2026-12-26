import { Blob } from 'node:buffer'
import { afterEach, expect, it, vi } from 'vitest'
import { invoke } from '@tauri-apps/api/core'
import { writeClipboardText } from './writeClipboardText.js'

vi.mock('@tauri-apps/api/core', () => ({ invoke: vi.fn() }))

afterEach(() => {
  vi.unstubAllGlobals()
  invoke.mockReset()
})

it('begins a plain-text clipboard write before the folder read finishes', async () => {
  vi.stubGlobal('Blob', Blob)
  vi.stubGlobal('ClipboardItem', class {
    constructor(data) {
      this.data = data
    }
  })

  const write = vi.fn(async ([item]) => {
    expect(Object.keys(item.data)).toEqual(['text/plain'])
    const blob = await item.data['text/plain']
    expect(blob.type).toBe('text/plain')
    expect(await blob.text()).toBe('# Café\n\n**Markdown**\n')
  })
  vi.stubGlobal('navigator', { clipboard: { write } })

  const content = Promise.withResolvers()
  const copying = writeClipboardText(content.promise)
  expect(write).toHaveBeenCalledOnce()
  content.resolve('# Café\n\n**Markdown**\n')
  await copying
})

it('invokes the native write_clipboard_text command in Tauri for strings and promises', async () => {
  vi.stubGlobal('__TAURI_INTERNALS__', {})
  invoke.mockResolvedValue(undefined)

  await writeClipboardText('# Direct text')
  expect(invoke).toHaveBeenNthCalledWith(1, 'write_clipboard_text', { text: '# Direct text' })

  await writeClipboardText(Promise.resolve('# Async folder text'))
  expect(invoke).toHaveBeenNthCalledWith(2, 'write_clipboard_text', { text: '# Async folder text' })
})

it('propagates native clipboard errors in Tauri', async () => {
  vi.stubGlobal('__TAURI_INTERNALS__', {})
  invoke.mockRejectedValueOnce(new Error('Clipboard unavailable'))

  await expect(writeClipboardText('# Markdown')).rejects.toThrow('Clipboard unavailable')
})
