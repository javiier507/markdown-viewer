export async function resolveLocalImages(documentPath, sources) {
  const { convertFileSrc, invoke } = await import('@tauri-apps/api/core')
  const paths = await invoke('resolve_local_images', { documentPath, sources })
  return paths.map((path, index) => {
    if (!path) return null
    const fragment = sources[index].match(/#.*$/s)?.[0] ?? ''
    return convertFileSrc(path) + fragment
  })
}
