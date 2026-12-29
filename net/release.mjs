// A narrow receiver for the public game client. Only the verification key
// lives on the host. Room handlers, portfolio files and DB are never updated here.
const gameIndex = 'agi-fighter/index.html'
const mediaPath = /^media\/[a-f0-9]{64}\.webp$/
const base64Bytes = (value) => Uint8Array.from(atob(value), (c) => c.charCodeAt(0))
const releaseText = new TextEncoder()

async function verifyRelease(request, publicKey, file) {
  const fields = ['run', 'sha', 'time', 'digest', 'signature'].map(k => request.headers.get('x-game-' + k) || '')
  const [run, sha, time, digest, signature] = fields
  if (!/^[1-9]\d{0,13}$/.test(run) || !/^[a-f0-9]{40}$/.test(sha) || !/^\d{13}$/.test(time) ||
      Math.abs(Date.now() - Number(time)) > 300000 || !/^[a-f0-9]{64}$/.test(digest) ||
      !/^[A-Za-z0-9+/]{86}==$/.test(signature)) return
  if (file !== 'index.html' && file !== 'media/' + digest + '.webp') return
  const key = await crypto.subtle.importKey('spki', base64Bytes(publicKey), {
    name: 'ECDSA', namedCurve: 'P-256',
  }, false, ['verify'])
  const message = releaseText.encode([file, run, sha, time, digest].join('\n'))
  if (await crypto.subtle.verify({ name: 'ECDSA', hash: 'SHA-256' }, key, base64Bytes(signature), message))
    return { sha, run, digest }
}

export async function publishGame(request, env, file) {
  if (request.method !== 'POST' || (file !== 'index.html' && !mediaPath.test(file)))
    return new Response(null, { status: 404 })
  const bucket = env.BUCKET
  if (!bucket || !env.AGI_GAME_VERIFY_KEY) return new Response(null, { status: 503 })
  const info = await verifyRelease(request, env.AGI_GAME_VERIFY_KEY, file)
  if (!info) return new Response(null, { status: 403 })
  const complete = () => new Response(null, { status: 204 })
  const target = 'agi-fighter/' + file
  const previous = await bucket.head(target)
  if (file !== 'index.html' && previous) return complete()
  if (previous && Number(previous.customMetadata.run) > Number(info.run))
    return new Response(null, { status: 409 })
  const size = Number(request.headers.get('content-length'))
  if (size <= 0 || size > 4 * 1024 * 1024) return new Response(null, { status: 413 })
  const bytes = await request.arrayBuffer()
  const digest = new Uint8Array(await crypto.subtle.digest('SHA-256', bytes))
  if (Array.from(digest, n => n.toString(16).padStart(2, '0')).join('') !== info.digest)
    return new Response(null, { status: 400 })
  if (file === 'index.html') {
    // No player may see the new page until all its content-addressed images
    // exist. An older job cannot replace a newer successful release.
    const html = new TextDecoder().decode(bytes)
    const names = [...html.matchAll(/src="\.\/(media\/[a-f0-9]{64}\.webp)"/g)].map(m => m[1])
    if (names.length < 35 || !html.includes('id="cab"')) return new Response(null, { status: 422 })
    for (let i = 0; i < names.length; i += 5) {
      const images = await Promise.all(names.slice(i, i + 5).map(name => bucket.head('agi-fighter/' + name)))
      if (images.some(img => !img)) return new Response(null, { status: 422 })
    }
  }
  const saved = await bucket.put(target, bytes, {
    customMetadata: info,
    onlyIf: previous ? { etagMatches: previous.etag } : { etagDoesNotMatch: '*' },
  })
  return saved ? complete() : new Response(null, { status: 409 })
}

export async function gameClient(request, env, fallback) {
  const head = request.method === 'HEAD'
  const headers = new Headers({
    'content-type': 'text/html; charset=utf-8',
    'cache-control': 'no-store',
    'referrer-policy': 'no-referrer',
    'permissions-policy': 'microphone=(), camera=(), geolocation=()',
    'x-content-type-options': 'nosniff',
  })
  let live
  if (env.BUCKET) {
    try {
      live = await (head ? env.BUCKET.head(gameIndex) : env.BUCKET.get(gameIndex))
    } catch { /* Keep the packaged game playable during a storage outage. */ }
  }
  headers.set('x-agi-revision', live?.customMetadata?.sha || 'bundled')
  return new Response(head ? null : live?.body ?? fallback, { headers })
}

export async function gameMedia(request, env, name) {
  if (!mediaPath.test(name) || !env.BUCKET) return null
  const head = request.method === 'HEAD'
  const object = await (head ? env.BUCKET.head('agi-fighter/' + name) : env.BUCKET.get('agi-fighter/' + name))
  if (!object) return new Response(null, { status: 404 })
  return new Response(head ? null : object.body, { headers: {
    'content-type': 'image/webp', 'cache-control': 'public, max-age=31536000, immutable',
    'x-content-type-options': 'nosniff', etag: object.httpEtag,
  } })
}
