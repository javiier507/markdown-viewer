import { useState } from 'react'
import DocumentListItem from './DocumentListItem.jsx'

export default function DocumentList({
  documents, labelledBy, activeId, activeItemRef, onSelect, onRemove, onRefresh, onRename, onCopyMarkdown,
}) {
  const [editingId, setEditingId] = useState(null)

  return (
    <ul className="file-list" aria-labelledby={labelledBy}>
      {documents.map((document) => {
        const isActive = document.id === activeId
        return (
          <DocumentListItem
            key={document.id}
            document={document}
            isActive={isActive}
            itemRef={isActive ? activeItemRef : null}
            onSelect={onSelect}
            onRemove={onRemove}
            onRefresh={onRefresh}
            isEditing={editingId === document.id}
            onEditChange={onRename && setEditingId}
            onRename={onRename}
            onCopyMarkdown={onCopyMarkdown}
          />
        )
      })}
    </ul>
  )
}
