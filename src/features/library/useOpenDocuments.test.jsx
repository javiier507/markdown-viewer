import { act, renderHook } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import { useOpenDocuments } from './useOpenDocuments.js'

const makeFile = (name, content = name) =>
  new File([content], name, { lastModified: 123 })

describe('useOpenDocuments', () => {
  it('reports successful openings and ignores empty, unsupported and unreadable files', async () => {
    const { result } = renderHook(useOpenDocuments)
    await act(async () => {
      expect(await result.current.addFiles([])).toBe(false)
      expect(await result.current.addFiles([makeFile('photo.png')])).toBe(false)
      expect(await result.current.addFiles([{ name: 'broken.md', text: () => Promise.reject(new Error('unreadable')) }])).toBe(false)
      const file = makeFile('one.md')
      expect(await result.current.addFiles([file])).toBe(true)
      expect(await result.current.addFiles([file])).toBe(true)
    })
    act(() => {
      expect(result.current.addFilesFromPaths([])).toBe(false)
      expect(result.current.addFileFromPath({ path: '/native.md', name: 'native.md', content: 'native' })).toBe(true)
    })
  })
  it('opens multiple native paths and selects the first, including existing files', () => {
    const { result } = renderHook(useOpenDocuments)
    const first = { path: '/first.md', name: 'first.md', content: 'first' }
    const second = { path: '/second.md', name: 'second.md', content: 'second' }

    act(() => result.current.addFilesFromPaths([first, second]))
    expect(result.current.documents).toHaveLength(2)
    expect(result.current.activeDocument.name).toBe('first.md')

    act(() => result.current.addFilesFromPaths([second, first]))
    expect(result.current.documents).toHaveLength(2)
    expect(result.current.activeDocument.name).toBe('second.md')
  })
  it('reactivates an existing browser file instead of duplicating it', async () => {
    const { result } = renderHook(useOpenDocuments)
    const first = makeFile('first.md')
    const second = makeFile('second.md')

    await act(async () => result.current.addFiles([first, second]))
    const firstId = result.current.documents[0].id
    act(() => result.current.selectDocument(result.current.documents[1].id))
    await act(async () => result.current.addFiles([first]))

    expect(result.current.documents).toHaveLength(2)
    expect(result.current.activeId).toBe(firstId)
  })

  it('deduplicates overlapping reads of the same file', async () => {
    const { result } = renderHook(useOpenDocuments)
    const file = makeFile('shared.md')

    await act(async () => {
      await Promise.all([
        result.current.addFiles([file]),
        result.current.addFiles([file]),
      ])
    })

    expect(result.current.documents).toHaveLength(1)
  })

  it('keeps a draft created and renamed while a browser file is loading', async () => {
    const { result } = renderHook(useOpenDocuments)
    let finishRead
    const file = {
      name: 'slow.md', size: 1, lastModified: 1,
      text: () => new Promise((resolve) => { finishRead = resolve }),
    }
    let pendingOpen
    act(() => {
      pendingOpen = result.current.addFiles([file])
      result.current.addDraft('    indented code\n')
    })

    const draft = result.current.activeDocument
    expect(draft).toMatchObject({ kind: 'draft', name: 'Draft 1', content: '    indented code\n' })
    act(() => result.current.renameDraft(draft.id, '  Code sample  '))
    expect(result.current.activeDocument).toEqual({ ...draft, name: 'Code sample' })

    await act(async () => {
      finishRead('# From disk')
      await pendingOpen
    })

    expect(result.current.documents).toEqual([
      { ...draft, name: 'Code sample' },
      expect.objectContaining({ kind: 'file', name: 'slow.md' }),
    ])
    expect(result.current.activeDocument.name).toBe('slow.md')
  })

  it('ignores empty draft titles, unknown drafts and attempts to rename a file', () => {
    const { result } = renderHook(useOpenDocuments)
    act(() => {
      result.current.addFileFromPath({ path: '/notes.md', name: 'notes.md', content: 'notes' })
      result.current.addDraft('draft')
    })
    const unchanged = result.current.documents
    const [file, draft] = unchanged
    act(() => {
      result.current.renameDraft(file.id, 'Document')
      result.current.renameDraft(draft.id, '  \t ')
      result.current.renameDraft(draft.id + 1, 'Missing')
    })
    expect(result.current.documents).toBe(unchanged)
  })

  it('activates the first picked file in a batch', async () => {
    const { result } = renderHook(useOpenDocuments)
    await act(async () => result.current.addFiles([
      makeFile('first.md'), makeFile('second.md'),
    ]))

    expect(result.current.activeDocument.name).toBe('first.md')
  })

  it('deduplicates Tauri files by path and reactivates them', () => {
    const { result } = renderHook(useOpenDocuments)
    act(() => result.current.addFileFromPath({ path: '/one.md', name: 'one.md', content: 'one' }))
    const firstId = result.current.activeId
    act(() => result.current.addFileFromPath({ path: '/two.md', name: 'two.md', content: 'two' }))
    act(() => result.current.addFileFromPath({ path: '/one.md', name: 'one.md', content: 'changed' }))

    expect(result.current.documents).toHaveLength(2)
    expect(result.current.activeId).toBe(firstId)
    expect(result.current.activeDocument.content).toBe('one')
  })

  it('keeps native paths and updates only the content of the matching file', () => {
    const { result } = renderHook(useOpenDocuments)
    act(() => result.current.addFileFromPath({ path: '/one.md', name: 'one.md', content: 'one' }))
    const firstId = result.current.activeId
    act(() => result.current.addFileFromPath({ path: '/two.md', name: 'two.md', content: 'two' }))
    expect(result.current.documents.map((f) => f.path)).toEqual(['/one.md', '/two.md'])

    act(() => result.current.updateFileContent(firstId, 'one updated'))
    expect(result.current.documents.map((f) => f.content)).toEqual(['one updated', 'two'])

    const unchanged = result.current.documents
    act(() => result.current.updateFileContent(firstId, 'one updated'))
    expect(result.current.documents).toBe(unchanged)

    act(() => result.current.removeDocument(firstId))
    act(() => result.current.updateFileContent(firstId, 'late read'))
    expect(result.current.documents).toHaveLength(1)
    expect(result.current.documents[0].content).toBe('two')
  })

  it('keeps the active file when removing another and clears it when removing the active file', () => {
    const { result } = renderHook(useOpenDocuments)
    act(() => result.current.addFileFromPath({ path: '/one.md', name: 'one.md', content: 'one' }))
    const firstId = result.current.activeId
    act(() => result.current.addFileFromPath({ path: '/two.md', name: 'two.md', content: 'two' }))
    const secondId = result.current.activeId

    act(() => result.current.removeDocument(firstId))
    expect(result.current.activeId).toBe(secondId)
    expect(result.current.documents).toHaveLength(1)

    act(() => result.current.removeDocument(secondId))
    expect(result.current.documents).toHaveLength(0)
    expect(result.current.activeId).toBeNull()
    expect(result.current.activeDocument).toBeNull()
  })

  it('selects another open file', () => {
    const { result } = renderHook(useOpenDocuments)
    act(() => result.current.addFileFromPath({ path: '/one.md', name: 'one.md', content: 'one' }))
    const firstId = result.current.activeId
    act(() => result.current.addFileFromPath({ path: '/two.md', name: 'two.md', content: 'two' }))
    act(() => result.current.selectDocument(firstId))

    expect(result.current.activeId).toBe(firstId)
    expect(result.current.activeDocument.name).toBe('one.md')
  })
})
