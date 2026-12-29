// One canonical directory URL keeps relative room requests in the same mount.
export function gameMount(prefix = '') {
  if (prefix === '/') prefix = ''
  if (!/^(?:\/[a-zA-Z0-9_-]+)*\/?$/.test(prefix)) throw new Error('Invalid BASE_PATH')
  const base = prefix.replace(/\/$/, '')
  return (url) => {
    const path = url.split('?')[0]
    if (base && path === base) return { redirect: base + '/' + url.slice(path.length) }
    if (path === base + '/' || path === base + '/index.html') return { page: true }
    if (path === base + '/api/room') return { room: true }
    return {}
  }
}
