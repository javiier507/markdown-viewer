import { Blob } from 'node:buffer'
import { expect, it, vi } from 'vitest'
import { writeClipboardText } from './writeClipboardText.js'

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
