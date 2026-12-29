import { createHash } from 'node:crypto'

export const pageTag = (page) => '"' + createHash('sha256').update(page).digest('base64url') + '"'

// A reverse proxy that compresses the page may weaken the tag it forwards.
export function isFresh(header, tag) {
  if (!header) return false
  if (header.trim() === '*') return true
  return header.split(',').some((value) => value.trim().replace(/^W\//, '') === tag)
}
