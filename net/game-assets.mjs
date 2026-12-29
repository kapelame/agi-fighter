// Shared by the web build and the kpae.ai receiver. Verify actual layers,
// so a missing fighter never passes just because another image was added.
const layers = (prefix, count) => Array.from({ length: count }, (_, i) => prefix + i + '-atlas')
const requiredImages = [
  'keyart', 'cuts-atlas', 'victory-atlas', 'pair9-atlas',
  ...layers('f', 10), ...layers('m', 10), ...layers('r', 10), ...layers('s', 4), ...layers('e', 4),
]

export function gameMediaFiles(html) {
  const ids = new Set()
  const files = new Set()
  for (const [tag] of html.matchAll(/<img\b[^>]*>/g)) {
    const id = /\sid="([^"]+)"/.exec(tag)?.[1]
    const file = /\ssrc="\.\/(media\/[a-f0-9]{64}\.webp)"/.exec(tag)?.[1]
    if (!id || !file || ids.has(id)) return null
    ids.add(id)
    files.add(file)
  }
  return requiredImages.every((id) => ids.has(id)) ? [...files] : null
}
