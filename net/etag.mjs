import { createHash } from 'node:crypto'

export const pageTag = (page) => '"' + createHash('sha256').update(page).digest('base64url') + '"'

// A reverse proxy that compresses the page may weaken the tag it forwards.
export function isFresh(header, tag) {
  if (!header) return false
  return header.split(',').some((value) => ['*', tag].includes(value.trim().replace(/^W\//, '')))
}
