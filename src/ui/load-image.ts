// The web build streams its art as separate files. One dropped request must
// not leave the player on the loading screen forever.
export async function loadImage(img: Pick<HTMLImageElement, 'src' | 'decode'>) {
  for (let attempt = 1; ; attempt++) {
    try {
      return await img.decode()
    } catch (err) {
      // Inline art in the offline build has no network resource to refresh.
      if (attempt === 4 || !/^https?:/i.test(img.src)) throw err
      await new Promise((resolve) => setTimeout(resolve, 500 * attempt))
      // A corrupt HTTP 200 can be cached as immutable even across reloads.
      const url = new URL(img.src)
      url.searchParams.set('_agi_retry', Date.now() + '-' + attempt)
      img.src = url.href
    }
  }
}

// The browser still downloads all <img> sources in parallel. Limit simultaneous
// decode requests so the offline edition doesn't pin every full-size bitmap
// (over 300 MiB) until the same paint and reject valid sheets with EncodingError.
export async function loadAtlasImages(images: Iterable<Pick<HTMLImageElement, 'src' | 'decode'>>) {
  const queue = images[Symbol.iterator]()
  const worker = async () => {
    for (let next = queue.next(); !next.done; next = queue.next()) await loadImage(next.value)
  }
  await Promise.all(Array.from({ length: 4 }, worker))
}
