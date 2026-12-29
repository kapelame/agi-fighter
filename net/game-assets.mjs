// Shared by the web build and the kpae.ai receiver. Verify actual layers,
// so a missing fighter never passes just because another image was added.
const rosterSize = 13
const layers = (prefix, end, start = 0) => Array.from({ length: end - start }, (_, i) => prefix + (start + i))
// The first ten fighters share four extra-pose sheets. Subsequent fighters
// use individual sheets, while arrival poses still share three rows.
export const atlasNames = [
  ...layers('f', rosterSize), ...layers('m', rosterSize), ...layers('r', rosterSize),
  ...layers('s', 5), ...layers('e', 4), ...layers('e', rosterSize, 10),
  ...layers('pair', rosterSize, 9), 'cuts', 'victory',
]
const requiredImages = ['keyart', ...atlasNames.map(name => name + '-atlas')]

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
