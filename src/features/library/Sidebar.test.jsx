import { fireEvent, render, screen } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import Sidebar from './Sidebar.jsx'

const documents = [
  { id: 1, kind: 'file', name: 'one.md', content: 'one' },
  { id: 2, kind: 'file', name: 'two.md', content: 'two' },
]

describe('Sidebar', () => {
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
