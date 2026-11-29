import { fireEvent, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'
import Sidebar from './Sidebar.jsx'

const documents = [
  { id: 1, kind: 'file', name: 'one.md', content: 'one' },
  { id: 2, kind: 'file', name: 'two.md', content: 'two' },
]

describe('Sidebar', () => {
  it('describes the Draft heading and opens and dismisses its tooltip with the keyboard', async () => {
    const user = userEvent.setup()
    render(<Sidebar documents={[]} isCollapsed={false} />)
    const help = screen.getByRole('button', { name: 'Draft' })
    expect(screen.getByRole('heading', { name: 'Draft' })).toContainElement(help)
    expect(help).toHaveAccessibleDescription(
      'Copy Markdown, then paste it here with Ctrl+V or Cmd+V. Each paste opens a new draft.',
    )
    expect(screen.queryByRole('tooltip')).not.toBeInTheDocument()

    await user.tab()
    await user.tab()
    expect(help).toHaveFocus()
    expect(screen.getByRole('tooltip')).toBeVisible()

    await user.keyboard('{Escape}')
    expect(screen.queryByRole('tooltip')).not.toBeInTheDocument()
    expect(help).toHaveFocus()
  })

  it('keeps the tooltip open when hovered and closes it on outside touch or sidebar collapse', async () => {
    const user = userEvent.setup()
    const { rerender } = render(<Sidebar documents={documents} isCollapsed={false} />)
    const help = screen.getByRole('button', { name: 'Draft' })
    await user.hover(help)
    const tooltip = screen.getByRole('tooltip')
    fireEvent.pointerOut(help, { pointerType: 'mouse', relatedTarget: tooltip })
    expect(tooltip).toBeVisible()
    fireEvent.pointerOut(tooltip, { pointerType: 'mouse', relatedTarget: document.body })
    expect(tooltip).not.toBeVisible()

    await user.pointer({ keys: '[TouchA]', target: help })
    expect(tooltip).toBeVisible()
    await user.pointer({ keys: '[TouchA]', target: document.body })
    expect(tooltip).not.toBeVisible()

    await user.pointer({ keys: '[TouchA]', target: help })
    expect(tooltip).toBeVisible()
    rerender(<Sidebar documents={documents} isCollapsed />)
    expect(screen.queryByRole('tooltip')).not.toBeInTheDocument()
  })

  it('renders files, marks the active item and toggles collapse', () => {
    const onToggleCollapse = vi.fn()
    const { container, rerender } = render(
      <Sidebar documents={documents} activeId={2} activeItemRef={null} isCollapsed={false}
        onAdd={vi.fn()} onSelect={vi.fn()} onRemove={vi.fn()}
        onToggleCollapse={onToggleCollapse} />,
    )

    expect(screen.getByRole('button', { name: 'one.md' })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'two.md' })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'two.md' }).closest('li')).toHaveClass('file-item--active')
    expect(screen.getByRole('button', { name: 'Collapse sidebar' })).toHaveAttribute('aria-keyshortcuts', 'Control+b Meta+b')
    expect(screen.getByRole('button', { name: 'Collapse sidebar' })).toHaveAttribute('title', 'Collapse sidebar (Ctrl/Cmd+B)')
    fireEvent.click(screen.getByRole('button', { name: 'Collapse sidebar' }))
    expect(onToggleCollapse).toHaveBeenCalledOnce()

    rerender(
      <Sidebar documents={documents} activeId={2} activeItemRef={null} isCollapsed={true}
        onAdd={vi.fn()} onSelect={vi.fn()} onRemove={vi.fn()}
        onToggleCollapse={onToggleCollapse} />,
    )
    expect(container.querySelector('#sidebar-content')).toHaveAttribute('hidden')
    expect(screen.getByRole('button', { name: 'Expand sidebar' })).toHaveAttribute('aria-expanded', 'false')
  })

  it('offers installation only when an install action is available', () => {
    const onInstall = vi.fn()
    const props = {
      documents, activeId: 1, activeItemRef: null, isCollapsed: false,
      onAdd: vi.fn(), onSelect: vi.fn(), onRemove: vi.fn(), onToggleCollapse: vi.fn(),
    }
    const { rerender } = render(<Sidebar {...props} />)
    expect(screen.queryByRole('button', { name: 'Install app' })).not.toBeInTheDocument()

    rerender(<Sidebar {...props} onInstall={onInstall} />)
    fireEvent.click(screen.getByRole('button', { name: 'Install app' }))
    expect(onInstall).toHaveBeenCalledOnce()
  })
})
