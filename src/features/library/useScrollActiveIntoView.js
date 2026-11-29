import { useEffect, useRef } from 'react'

export function useScrollActiveIntoView(activeId, isSidebarCollapsed) {
  const ref = useRef(null)

  useEffect(() => {
    if (!isSidebarCollapsed) ref.current?.scrollIntoView?.({ block: 'nearest' })
  }, [activeId, isSidebarCollapsed])

  return ref
}
