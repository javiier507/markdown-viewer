import { act, createEvent, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import App from './App.jsx'
import { readFileFromPath } from '../platform/tauri/readFileFromPath.js'
import { pickFilesFromDialog } from '../platform/tauri/pickFilesFromDialog.js'
import { pickFolderFromDialog } from '../platform/tauri/pickFolderFromDialog.js'
import { writeText as writeNativeClipboardText } from '@tauri-apps/plugin-clipboard-manager'

const tauri = vi.hoisted(() => ({ openFile: null }))
vi.mock('../platform/tauri/useTauriOpenFile.js', () => ({
  useTauriOpenFile: (handler) => { tauri.openFile = handler },
}))
vi.mock('../platform/tauri/readFileFromPath.js', () => ({ readFileFromPath: vi.fn() }))
vi.mock('../platform/tauri/useTauriFileDrop.js', () => ({ useTauriFileDrop: () => false }))
vi.mock('../platform/tauri/pickFilesFromDialog.js', async (importOriginal) => ({
  ...(await importOriginal()),
  pickFilesFromDialog: vi.fn(),
}))
vi.mock('../platform/tauri/pickFolderFromDialog.js', () => ({ pickFolderFromDialog: vi.fn() }))
vi.mock('@tauri-apps/plugin-clipboard-manager', () => ({ writeText: vi.fn() }))
vi.mock('@tauri-apps/api/webview', () => ({
  getCurrentWebview: () => ({ setZoom: vi.fn().mockResolvedValue(undefined) }),
}))

vi.mock('../features/reader/mermaid.js', () => ({
  renderDiagram: vi.fn().mockResolvedValue('<svg viewBox="0 0 400 200"><text>Diagram</text></svg>'),
}))

function pasteText(target, text = '') {
  const event = createEvent.paste(target, {
    clipboardData: { getData: (type) => type === 'text/plain' ? text : '<p>Rich text</p>' },
  })
  fireEvent(target, event)
  return event
}

describe('App', () => {
  beforeEach(() => {
    vi.stubGlobal('matchMedia', vi.fn(() => ({ matches: false, addEventListener: vi.fn(), removeEventListener: vi.fn() })))
  })

  afterEach(() => {
    delete Element.prototype.scrollIntoView
    vi.unstubAllGlobals()
  })

  it.each([1024, 1025])('applies automatic collapse at a viewport width of %i', async (width) => {
    Element.prototype.scrollIntoView = vi.fn()
    let viewportWidth = width
    vi.stubGlobal('matchMedia', vi.fn((query) => ({
      matches: query === '(max-width: 1024px)' && viewportWidth <= 1024,
      addEventListener: vi.fn(), removeEventListener: vi.fn(),
    })))
    const user = userEvent.setup()
    const { container } = render(<App />)
    const input = container.querySelector('input[type="file"]')
    const files = [new File(['# First'], 'first.md'), new File(['# Second'], 'second.md')]
    await user.upload(input, files)
    expect(container.querySelector('.sidebar')).toHaveClass(width <= 1024 ? 'sidebar--collapsed' : 'sidebar')
    if (width > 1024) expect(container.querySelector('.sidebar')).not.toHaveClass('sidebar--collapsed')

    if (width <= 1024) await user.click(screen.getByRole('button', { name: 'Expand sidebar' }))
    const activeRow = screen.getByRole('button', { name: 'first.md' })
    activeRow.focus()
    await user.click(activeRow)
    expect(screen.getByRole('button', { name: width <= 1024 ? 'Expand sidebar' : 'Collapse sidebar' }))
      .toHaveAttribute('aria-expanded', width <= 1024 ? 'false' : 'true')
    if (width <= 1024) {
      expect(screen.getByRole('button', { name: 'Expand sidebar' })).toHaveFocus()
      await user.click(screen.getByRole('button', { name: 'Expand sidebar' }))
    }

    viewportWidth = 1024
    fireEvent(window, new Event('resize'))
    expect(screen.getByRole('button', { name: 'Collapse sidebar' })).toBeInTheDocument()
    await user.upload(input, [files[0]])
    expect(screen.getByRole('button', { name: 'Expand sidebar' })).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Expand sidebar' }))
    await user.click(screen.getByRole('button', { name: 'second.md' }))
    expect(screen.getByRole('heading', { name: 'Second' })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Expand sidebar' })).toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: 'Expand sidebar' }))
    const app = container.querySelector('.app')
    fireEvent.drop(app, { dataTransfer: { types: ['Files'], files: [new File(['image'], 'photo.png')] } })
    fireEvent.change(input, { target: { files: [] } })
    expect(screen.getByRole('button', { name: 'Collapse sidebar' })).toBeInTheDocument()
    fireEvent.drop(app, { dataTransfer: { types: ['Files'], files: [new File(['# Dropped'], 'drop.md')] } })
    await screen.findByRole('heading', { name: 'Dropped' })
    expect(screen.getByRole('button', { name: 'Expand sidebar' })).toBeInTheDocument()
  })

  it('shows the empty state without a sidebar when no file is open', () => {
    const { container } = render(<App />)
    expect(screen.getByRole('button', { name: 'Open File' })).toBeInTheDocument()
    expect(container.querySelector('.sidebar')).toBeNull()
  })

  it('resolves native document images against the opened file and preserves web images', async () => {
    const path = 'C:\\Notes\\Guide\\Start.md'
    const invoke = vi.fn().mockResolvedValue(['relative.png', 'absolute.png', 'file.png', null])
    vi.stubGlobal('__TAURI_INTERNALS__', {
      invoke,
      convertFileSrc: (path) => `http://asset.localhost/${path}`,
    })
    render(<App />)
    act(() => tauri.openFile({ path, name: 'Start.md', content: [
      '![Relative](<../Pictures/my photo.png>)',
      '![Absolute](C:\\Pictures\\photo.png)',
      '<img alt="File URL" src="file:///C:/Pictures/photo.png" onerror="alert(1)">',
      '![Missing](missing.png)',
      '![Web](https://example.com/photo.png)',
      '<img alt="Injected" data-local-image="unrequested.png" src="javascript:alert(2)">',
    ].join('\n\n') }))

    await waitFor(() => expect(screen.getByAltText('Relative')).toHaveAttribute('src', 'http://asset.localhost/relative.png'))
    expect(screen.getByAltText('Absolute')).toHaveAttribute('src', 'http://asset.localhost/absolute.png')
    expect(screen.getByAltText('File URL')).toHaveAttribute('src', 'http://asset.localhost/file.png')
    expect(screen.getByAltText('File URL')).not.toHaveAttribute('onerror')
    expect(screen.getByAltText('Missing')).not.toHaveAttribute('src')
    expect(screen.getByAltText('Web')).toHaveAttribute('src', 'https://example.com/photo.png')
    expect(screen.getByAltText('Injected')).not.toHaveAttribute('src')
    expect(invoke).toHaveBeenCalledExactlyOnceWith('resolve_local_images', {
      documentPath: path,
      sources: ['../Pictures/my%20photo.png', 'C:%5CPictures%5Cphoto.png', 'file:///C:/Pictures/photo.png', 'missing.png'],
    }, undefined)
  })

  it('browses a directory selection and keeps same-named Markdown files distinct', async () => {
    const user = userEvent.setup()
    const writeText = vi.spyOn(navigator.clipboard, 'writeText')
    const { container } = render(<App />)
    const folderInput = container.querySelector('input[webkitdirectory]')
    Object.defineProperty(folderInput, 'webkitdirectory', { value: true })
    const openPicker = vi.spyOn(folderInput, 'click')
    const makeEntry = (name, path, content) => {
      const file = new File([content], name, { lastModified: 1 })
      Object.defineProperty(file, 'webkitRelativePath', { value: path })
      return file
    }

    await user.click(screen.getByRole('button', { name: 'Open Folder' }))
    expect(openPicker).toHaveBeenCalledOnce()
    fireEvent.change(folderInput, { target: { files: [
      makeEntry('Intro.MD', 'Notes/Intro.MD', '# Intro'),
      makeEntry('Intro.MD', 'Notes/Guides/Intro.MD', '# Guide'),
      makeEntry('photo.png', 'Notes/Guides/photo.png', 'image'),
    ] } })

    const folders = within(screen.getByRole('list', { name: 'Folders' }))
    const root = folders.getByRole('button', { name: 'Notes' })
    expect(root).toHaveAttribute('aria-expanded', 'true')
    expect(folders.getAllByRole('button', { name: 'Intro.MD' })).toHaveLength(1)
    await user.click(folders.getByRole('button', { name: 'Intro.MD' }))
    expect(await screen.findByRole('heading', { name: 'Intro' })).toBeInTheDocument()

    const guides = folders.getByRole('button', { name: 'Guides' })
    guides.focus()
    await user.keyboard('{Enter}')
    const nested = within(guides.closest('li'))
    const nestedOptions = nested.getByRole('button', { name: 'Options for Intro.MD' })
    await user.click(nestedOptions)
    await user.click(screen.getByRole('menuitem', { name: 'Copy Markdown' }))
    await waitFor(() => expect(writeText).toHaveBeenCalledWith('# Guide'))
    expect(await screen.findByText('Markdown copied.')).toBeVisible()
    expect(nestedOptions).toHaveFocus()
    expect(screen.getByRole('heading', { name: 'Intro' })).toBeInTheDocument()
    expect(nested.getByRole('button', { name: 'Intro.MD' })).not.toHaveAttribute('aria-current')

    await user.click(nested.getByRole('button', { name: 'Intro.MD' }))
    expect(await screen.findByRole('heading', { name: 'Guide' })).toBeInTheDocument()
    expect(nested.getByRole('button', { name: 'Intro.MD' })).toHaveAttribute('aria-current', 'true')
    expect(nested.queryByText('photo.png')).toBeNull()
    expect(within(screen.getByRole('list', { name: 'Files' })).queryByRole('listitem')).toBeNull()

    await user.click(folders.getByRole('button', { name: 'Close folder Notes' }))
    expect(screen.queryByRole('heading', { name: 'Guide' })).toBeNull()
    expect(screen.getByRole('button', { name: 'Open Folder' })).toBeInTheDocument()
  })

  it('loads native subfolders on expansion and refreshes a selected Markdown file', async () => {
    vi.stubGlobal('__TAURI_INTERNALS__', {})
    const read = vi.fn().mockResolvedValue('# Native file')
    const loadEntries = vi.fn().mockResolvedValue([
      { kind: 'file', name: 'Start.md', path: 'C:\\Notes\\Guide\\Start.md', read },
    ])
    pickFolderFromDialog.mockResolvedValue({
      name: 'Notes',
      path: 'C:\\Notes',
      entries: [
        { kind: 'folder', name: 'Guide', loadEntries },
        { kind: 'folder', name: 'Empty', loadEntries: vi.fn().mockResolvedValue([]) },
      ],
    })

    const user = userEvent.setup()
    render(<App />)
    await user.click(screen.getByRole('button', { name: 'Open Folder' }))
    const guide = await screen.findByRole('button', { name: 'Guide' })
    expect(loadEntries).not.toHaveBeenCalled()
    await user.click(screen.getByRole('button', { name: 'Empty' }))
    expect(await screen.findByText('No Markdown files or subfolders.')).toBeVisible()
    await user.click(guide)
    const file = await screen.findByRole('button', { name: 'Start.md' })
    expect(loadEntries).toHaveBeenCalledOnce()
    expect(read).not.toHaveBeenCalled()
    await user.click(file)
    expect(await screen.findByRole('heading', { name: 'Native file' })).toBeInTheDocument()

    readFileFromPath.mockResolvedValueOnce({ content: '# Updated native file' })
    fireEvent.keyDown(window, { key: 'r', ctrlKey: true })
    expect(await screen.findByRole('heading', { name: 'Updated native file' })).toBeInTheDocument()
    expect(readFileFromPath).toHaveBeenCalledWith('C:\\Notes\\Guide\\Start.md')

    await user.click(screen.getByRole('button', { name: 'Options for Start.md' }))
    await user.click(screen.getByRole('menuitem', { name: 'Copy Markdown' }))
    expect(await screen.findByText('Markdown copied.')).toBeVisible()
    expect(writeNativeClipboardText).toHaveBeenLastCalledWith('# Updated native file')
    expect(read).toHaveBeenCalledOnce()
  })

  it('retries after a folder read fails and copies an empty file without opening it', async () => {
    vi.stubGlobal('__TAURI_INTERNALS__', {})
    const read = vi.fn().mockRejectedValueOnce(new Error('File unavailable')).mockResolvedValue('')
    pickFolderFromDialog.mockResolvedValue({
      name: 'Notes',
      entries: [{ kind: 'file', name: 'empty.md', read }],
    })
    writeNativeClipboardText.mockClear()

    const user = userEvent.setup()
    render(<App />)
    await user.click(screen.getByRole('button', { name: 'Open Folder' }))
    const options = await screen.findByRole('button', { name: 'Options for empty.md' })
    await user.click(options)
    await user.click(screen.getByRole('menuitem', { name: 'Copy Markdown' }))
    expect(await screen.findByText('Could not copy Markdown. Try again.')).toHaveAttribute('role', 'alert')
    expect(writeNativeClipboardText).not.toHaveBeenCalled()

    await user.click(options)
    await user.click(screen.getByRole('menuitem', { name: 'Copy Markdown' }))
    expect(await screen.findByText('Markdown copied.')).toBeVisible()
    expect(writeNativeClipboardText).toHaveBeenCalledWith('')
    expect(screen.queryByText('Could not copy Markdown. Try again.')).not.toBeInTheDocument()
    expect(screen.getByText('Select a Markdown file in the sidebar.')).toBeVisible()
  })

  it('opens independent numbered drafts from pasted text and lets readers remove them', async () => {
    Element.prototype.scrollIntoView = vi.fn()
    const user = userEvent.setup()
    render(<App />)
    expect(screen.getByText(/Paste Markdown with Ctrl\/Cmd\+V/)).toBeInTheDocument()

    expect(pasteText(document.body, '# First').defaultPrevented).toBe(true)
    expect(screen.getByRole('heading', { name: 'First' })).toBeInTheDocument()
    expect(within(screen.getByRole('list', { name: 'Files' })).queryByRole('listitem')).not.toBeInTheDocument()

    pasteText(document.body, '# Second')
    pasteText(document.body, '# Second')
    const drafts = within(screen.getByRole('list', { name: 'Draft' }))
    expect(drafts.getAllByRole('listitem')).toHaveLength(3)
    expect(drafts.getByRole('button', { name: 'Draft 3' })).toHaveAttribute('aria-current', 'true')

    await user.click(drafts.getByRole('button', { name: 'Draft 1' }))
    expect(screen.getByRole('heading', { name: 'First' })).toBeInTheDocument()
    await user.click(drafts.getByRole('button', { name: 'Options for Draft 2' }))
    expect(screen.queryByRole('menuitem', { name: 'Refresh file' })).not.toBeInTheDocument()
    await user.click(screen.getByRole('menuitem', { name: 'Remove draft' }))
    expect(drafts.queryByRole('button', { name: 'Draft 2' })).not.toBeInTheDocument()
    expect(screen.getByRole('heading', { name: 'First' })).toBeInTheDocument()

    await user.click(drafts.getByRole('button', { name: 'Options for Draft 1' }))
    await user.click(screen.getByRole('menuitem', { name: 'Remove draft' }))
    expect(screen.getByRole('button', { name: 'Open File' })).toBeInTheDocument()
    expect(drafts.getByRole('button', { name: 'Draft 3' })).toBeInTheDocument()

    pasteText(document.body, '# Fourth')
    expect(drafts.getByRole('button', { name: 'Draft 4' })).toHaveAttribute('aria-current', 'true')
    fireEvent.keyDown(window, { key: 'b', ctrlKey: true })
    expect(screen.getByRole('button', { name: 'Expand sidebar' })).toBeInTheDocument()
    expect(fireEvent.keyDown(window, { key: 'r', ctrlKey: true })).toBe(true)
  })

  it('renames an inactive draft with the keyboard and treats pasted titles as input', async () => {
    const user = userEvent.setup()
    const writeText = vi.spyOn(navigator.clipboard, 'writeText')
    render(<App />)
    const source = '# First\n\n```js\nconsole.log("café")\n```\n'
    pasteText(document.body, source)
    pasteText(document.body, '# Second')
    const drafts = within(screen.getByRole('list', { name: 'Draft' }))

    drafts.getByRole('button', { name: 'Options for Draft 1' }).focus()
    await user.keyboard('{Enter}')
    const rename = screen.getByRole('menuitem', { name: 'Rename draft' })
    await waitFor(() => expect(rename).toHaveFocus())
    await user.keyboard('{Enter}')
    const title = drafts.getByRole('textbox', { name: 'Draft title' })
    expect(title).toHaveFocus()
    expect(title.selectionStart).toBe(0)
    expect(title.selectionEnd).toBe('Draft 1'.length)

    await user.paste('  Revisión técnica  ')
    await user.keyboard('{Enter}')
    expect(drafts.getByRole('button', { name: 'Options for Revisión técnica' })).toHaveFocus()
    expect(drafts.getByRole('button', { name: 'Revisión técnica' })).toHaveAttribute('title', 'Revisión técnica')
    expect(drafts.getAllByRole('listitem')).toHaveLength(2)
    expect(drafts.getByRole('button', { name: 'Draft 2' })).toHaveAttribute('aria-current', 'true')
    expect(screen.getByRole('heading', { name: 'Second' })).toBeInTheDocument()

    const renamedOptions = drafts.getByRole('button', { name: 'Options for Revisión técnica' })
    await user.keyboard('{Enter}')
    await waitFor(() => expect(screen.getByRole('menuitem', { name: 'Rename draft' })).toHaveFocus())
    await user.keyboard('{ArrowDown}{Enter}')
    expect(await screen.findByText('Markdown copied.')).toBeVisible()
    expect(writeText).toHaveBeenCalledWith(source)
    expect(renamedOptions).toHaveFocus()
    expect(screen.getByRole('heading', { name: 'Second' })).toBeInTheDocument()

    await user.click(drafts.getByRole('button', { name: 'Revisión técnica' }))
    expect(screen.getByRole('heading', { name: 'First' })).toBeInTheDocument()
    const readerHeading = screen.getByRole('heading', { name: 'First' })
    await user.click(drafts.getByRole('button', { name: 'Options for Revisión técnica' }))
    await user.click(screen.getByRole('menuitem', { name: 'Rename draft' }))
    await user.keyboard('Draft 2')
    await user.click(drafts.getByRole('button', { name: 'Save' }))
    const renamedRows = drafts.getAllByRole('button', { name: 'Draft 2' })
    expect(renamedRows).toHaveLength(2)
    expect(renamedRows[0]).toHaveAttribute('aria-current', 'true')
    expect(screen.getByRole('heading', { name: 'First' })).toBe(readerHeading)

    pasteText(document.body, '# Third')
    expect(drafts.getByRole('button', { name: 'Draft 3' })).toHaveAttribute('aria-current', 'true')
  })

  it('discards unsaved titles when cancelling, editing another draft or collapsing the sidebar', async () => {
    const user = userEvent.setup()
    render(<App />)
    pasteText(document.body, '# First')
    pasteText(document.body, '# Second')
    const renameDraft = async (name) => {
      await user.click(screen.getByRole('button', { name: `Options for ${name}` }))
      await user.click(screen.getByRole('menuitem', { name: 'Rename draft' }))
      return screen.getByRole('textbox', { name: 'Draft title' })
    }

    const firstTitle = await renameDraft('Draft 1')
    await user.keyboard('   ')
    expect(screen.getByRole('button', { name: 'Save' })).toBeDisabled()
    await user.keyboard('{Enter}')
    expect(firstTitle).toHaveFocus()
    await user.keyboard('{Escape}')
    expect(screen.getByRole('button', { name: 'Options for Draft 1' })).toHaveFocus()
    expect(screen.getByRole('button', { name: 'Draft 1' })).toBeInTheDocument()

    await renameDraft('Draft 1')
    await user.keyboard('Discard first')
    const secondTitle = await renameDraft('Draft 2')
    expect(secondTitle).toHaveValue('Draft 2')
    expect(screen.getByRole('button', { name: 'Draft 1' })).toBeInTheDocument()
    await user.keyboard('Discard second')
    await user.click(screen.getByRole('button', { name: 'Cancel' }))
    expect(screen.getByRole('button', { name: 'Options for Draft 2' })).toHaveFocus()

    await renameDraft('Draft 2')
    await user.keyboard('Discard on collapse')
    await user.click(screen.getByRole('button', { name: 'Collapse sidebar' }))
    await user.click(screen.getByRole('button', { name: 'Expand sidebar' }))
    expect(screen.queryByRole('textbox', { name: 'Draft title' })).not.toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Draft 2' })).toHaveAttribute('aria-current', 'true')
  })

  it('accepts pastes while reading files and switches between the two sections', async () => {
    Element.prototype.scrollIntoView = vi.fn()
    const user = userEvent.setup()
    const writeText = vi.spyOn(navigator.clipboard, 'writeText')
      .mockRejectedValueOnce(new Error('Clipboard permission denied'))
    const { container } = render(<App />)
    await user.upload(container.querySelector('input[type="file"]'), new File(['# Open file'], 'file.md'))

    pasteText(screen.getByRole('heading', { name: 'Open file' }), '# Pasted draft')
    expect(screen.getByRole('heading', { name: 'Pasted draft' })).toBeInTheDocument()
    const files = within(screen.getByRole('list', { name: 'Files' }))
    await user.click(files.getByRole('button', { name: 'Options for file.md' }))
    expect(screen.queryByRole('menuitem', { name: 'Rename draft' })).not.toBeInTheDocument()
    await user.click(screen.getByRole('menuitem', { name: 'Copy Markdown' }))
    expect(await screen.findByText('Could not copy Markdown. Try again.')).toBeVisible()
    await user.click(files.getByRole('button', { name: 'Options for file.md' }))
    await user.click(screen.getByRole('menuitem', { name: 'Copy Markdown' }))
    expect(await screen.findByText('Markdown copied.')).toBeVisible()
    expect(writeText).toHaveBeenLastCalledWith('# Open file')
    expect(screen.getByRole('heading', { name: 'Pasted draft' })).toBeInTheDocument()
    await user.click(files.getByRole('button', { name: 'file.md' }))
    expect(screen.getByRole('heading', { name: 'Open file' })).toBeInTheDocument()
    const drafts = within(screen.getByRole('list', { name: 'Draft' }))
    await user.click(drafts.getByRole('button', { name: 'Draft 1' }))
    expect(screen.getByRole('heading', { name: 'Pasted draft' })).toBeInTheDocument()
  })

  it('leaves empty, non-text, editable and already handled pastes alone', () => {
    const { container } = render(<App />)
    expect(pasteText(document.body, '  \n\t').defaultPrevented).toBe(false)
    expect(pasteText(document.body).defaultPrevented).toBe(false)
    expect(fireEvent.paste(document.body)).toBe(true)

    const input = document.createElement('input')
    const editable = document.createElement('div')
    editable.setAttribute('contenteditable', 'true')
    const child = editable.appendChild(document.createElement('span'))
    container.append(input, editable)
    expect(pasteText(input, '# Input').defaultPrevented).toBe(false)
    expect(pasteText(child, '# Editable').defaultPrevented).toBe(false)

    const button = screen.getByRole('button', { name: 'Open File' })
    button.addEventListener('paste', (event) => event.preventDefault(), { once: true })
    expect(pasteText(button, '# Already handled').defaultPrevented).toBe(true)
    expect(screen.queryByRole('complementary')).not.toBeInTheDocument()
  })

  it('opens selected files and displays the selected document', async () => {
    Element.prototype.scrollIntoView = vi.fn()
    const user = userEvent.setup()
    const { container } = render(<App />)
    const input = container.querySelector('input[type="file"]')
    const first = new File(['# First document'], 'first.md', { lastModified: 1 })
    const second = new File(['# Second document'], 'second.md', { lastModified: 2 })

    await user.upload(input, [first, second])
    expect(await screen.findByRole('heading', { name: 'First document' })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'first.md' })).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'second.md' }))
    expect(screen.getByRole('heading', { name: 'Second document' })).toBeInTheDocument()
  })

  it('toggles the sidebar with Ctrl+B or Cmd+B and shares state with the button', async () => {
    Element.prototype.scrollIntoView = vi.fn()
    const user = userEvent.setup()
    const { container, unmount } = render(<App />)
    const emptyShortcut = createEvent.keyDown(window, { key: 'b', ctrlKey: true })
    fireEvent(window, emptyShortcut)
    expect(emptyShortcut.defaultPrevented).toBe(false)

    await user.upload(container.querySelector('input[type="file"]'), new File(['# Document'], 'doc.md'))
    const shortcut = createEvent.keyDown(window, { key: 'b', ctrlKey: true })
    fireEvent(window, shortcut)
    expect(shortcut.defaultPrevented).toBe(true)
    expect(screen.getByRole('button', { name: 'Expand sidebar' })).toHaveAttribute('aria-expanded', 'false')
    fireEvent.keyDown(window, { key: 'b', ctrlKey: true })
    await user.click(screen.getByRole('button', { name: 'Collapse sidebar' }))
    fireEvent.keyDown(window, { key: 'B', ctrlKey: true })
    expect(screen.getByRole('button', { name: 'Collapse sidebar' })).toHaveAttribute('aria-expanded', 'true')
    const metaShortcut = createEvent.keyDown(window, { key: 'b', metaKey: true })
    fireEvent(window, metaShortcut)
    expect(metaShortcut.defaultPrevented).toBe(true)
    expect(screen.getByRole('button', { name: 'Expand sidebar' })).toHaveAttribute('aria-expanded', 'false')
    fireEvent.keyDown(window, { key: 'b', metaKey: true })
    expect(screen.getByRole('button', { name: 'Collapse sidebar' })).toHaveAttribute('aria-expanded', 'true')

    unmount()
    const afterUnmount = createEvent.keyDown(window, { key: 'b', ctrlKey: true })
    fireEvent(window, afterUnmount)
    expect(afterUnmount.defaultPrevented).toBe(false)
  })

  it('ignores other keys, modifiers, repeats, handled events and editable targets', async () => {
    Element.prototype.scrollIntoView = vi.fn()
    const user = userEvent.setup()
    const { container } = render(<App />)
    await user.upload(container.querySelector('input[type="file"]'), new File(['# Document'], 'doc.md'))

    for (const options of [
      { ctrlKey: false }, { key: 'a' }, { altKey: true }, { shiftKey: true },
      { metaKey: true }, { repeat: true }, { isComposing: true }, // metaKey + ctrlKey together
    ]) {
      const event = createEvent.keyDown(window, { key: 'b', ctrlKey: true, ...options })
      fireEvent(window, event)
      expect(event.defaultPrevented).toBe(false)
    }
    const handled = createEvent.keyDown(window, { key: 'b', ctrlKey: true })
    handled.preventDefault()
    fireEvent(window, handled)

    for (const tag of ['input', 'textarea', 'select', 'div']) {
      const editable = document.createElement(tag)
      if (tag === 'div') editable.setAttribute('contenteditable', 'true')
      container.append(editable)
      const event = createEvent.keyDown(editable, { key: 'b', ctrlKey: true })
      fireEvent(editable, event)
      expect(event.defaultPrevented).toBe(false)
      editable.remove()
    }
    expect(screen.getByRole('button', { name: 'Collapse sidebar' })).toHaveAttribute('aria-expanded', 'true')
  })

  it('opens supported dropped files and ignores other files', async () => {
    Element.prototype.scrollIntoView = vi.fn()
    const { container } = render(<App />)
    const app = container.querySelector('.app')
    const markdown = new File(['# Dropped document'], 'dropped.md')
    const other = new File(['data'], 'photo.png')
    const dataTransfer = { types: ['Files'], files: [markdown, other], dropEffect: 'none' }

    fireEvent.dragEnter(app, { dataTransfer })
    expect(screen.getByText('Drop Markdown files to open')).toBeInTheDocument()
    fireEvent.dragOver(app, { dataTransfer })
    expect(dataTransfer.dropEffect).toBe('copy')
    fireEvent.drop(app, { dataTransfer })

    expect(await screen.findByRole('heading', { name: 'Dropped document' })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'dropped.md' })).toBeInTheDocument()
    expect(screen.queryByText('Drop Markdown files to open')).toBeNull()
    expect(screen.queryByRole('button', { name: 'photo.png' })).toBeNull()
  })

  it('closes the diagram viewer when switching between files with identical content', async () => {
    Element.prototype.scrollIntoView = vi.fn()
    vi.stubGlobal('matchMedia', vi.fn(() => ({ matches: false, addEventListener: vi.fn(), removeEventListener: vi.fn() })))
    vi.stubGlobal('ResizeObserver', class { observe() {} disconnect() {} })
    const user = userEvent.setup()
    const { container } = render(<App />)
    const content = '```mermaid\nflowchart LR\nA-->B\n```'
    await user.upload(container.querySelector('input[type="file"]'), [
      new File([content], 'one.md', { lastModified: 1 }),
      new File([content], 'two.md', { lastModified: 2 }),
    ])
    const second = await screen.findByRole('button', { name: 'two.md' })
    await user.click(await screen.findByRole('button', { name: 'Expand diagram' }))
    expect(screen.getByRole('dialog')).toBeInTheDocument()
    // Native file events or library state can change while the background is inert.
    fireEvent.click(second)
    expect(screen.queryByRole('dialog')).toBeNull()
    expect(await screen.findByRole('button', { name: 'Expand diagram' })).toBeInTheDocument()
  })

  it('refreshes the active native file with Ctrl+R or Cmd+R', async () => {
    Element.prototype.scrollIntoView = vi.fn()
    readFileFromPath.mockReset()
    readFileFromPath.mockResolvedValue({ path: '/notes.md', name: 'notes.md', content: '# Updated' })
    render(<App />)
    act(() => tauri.openFile({ path: '/notes.md', name: 'notes.md', content: '# Original' }))
    expect(screen.getByRole('heading', { name: 'Original' })).toBeInTheDocument()

    const shortcut = createEvent.keyDown(window, { key: 'r', ctrlKey: true })
    fireEvent(window, shortcut)
    expect(shortcut.defaultPrevented).toBe(true)
    expect(readFileFromPath).toHaveBeenCalledWith('/notes.md')
    expect(await screen.findByRole('heading', { name: 'Updated' })).toBeInTheDocument()

    readFileFromPath.mockResolvedValue({ path: '/notes.md', name: 'notes.md', content: '# Again' })
    fireEvent.keyDown(window, { key: 'r', metaKey: true })
    expect(await screen.findByRole('heading', { name: 'Again' })).toBeInTheDocument()
  })

  it.each(['ctrlKey', 'metaKey'])('allows browser reloads with %s+R without rereading browser files', async (modifier) => {
    Element.prototype.scrollIntoView = vi.fn()
    readFileFromPath.mockReset()
    const user = userEvent.setup()
    const { container } = render(<App />)
    const empty = createEvent.keyDown(window, { key: 'r', [modifier]: true })
    fireEvent(window, empty)
    expect(empty.defaultPrevented).toBe(false)

    await user.upload(container.querySelector('input[type="file"]'), new File(['# Document'], 'doc.md'))
    const shortcut = createEvent.keyDown(window, { key: 'r', [modifier]: true })
    fireEvent(window, shortcut)
    expect(shortcut.defaultPrevented).toBe(false)
    expect(readFileFromPath).not.toHaveBeenCalled()
    expect(screen.getByRole('heading', { name: 'Document' })).toBeInTheDocument()
  })

  it('opens files with the native dialog in Tauri so they can be refreshed', async () => {
    Element.prototype.scrollIntoView = vi.fn()
    window.__TAURI_INTERNALS__ = {}
    try {
      pickFilesFromDialog.mockResolvedValue([{ path: '/a.md', name: 'a.md', content: '# A' }])
      const user = userEvent.setup()
      const { container } = render(<App />)
      const inputClick = vi.spyOn(container.querySelector('input[type="file"]'), 'click')

      await user.click(screen.getByRole('button', { name: 'Open File' }))
      expect(await screen.findByRole('heading', { name: 'A' })).toBeInTheDocument()
      expect(inputClick).not.toHaveBeenCalled()

      await user.click(screen.getByRole('button', { name: 'Options for a.md' }))
      expect(screen.getByRole('menuitem', { name: 'Refresh file' })).toBeInTheDocument()
    } finally {
      delete window.__TAURI_INTERNALS__
    }
  })
})
