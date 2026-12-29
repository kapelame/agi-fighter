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
