import { handle } from './server.mjs'

// The site build injects the compiled game here. No source images, local
// database, development routes, or host credentials are shipped in the page.
const page = '__PACKED_GAME__'
export default {
  async fetch(request, env) {
    const path = new URL(request.url).pathname
    if (path === '/api/room') return handle(request, env.DB)
    if (path !== '/' && path !== '/index.html') return new Response('Not found', { status: 404 })
    if (request.method !== 'GET' && request.method !== 'HEAD') return new Response(null, { status: 405 })
    return new Response(request.method === 'HEAD' ? null : page, {
      headers: {
        'content-type': 'text/html; charset=utf-8',
        'cache-control': 'private, no-cache',
        'referrer-policy': 'no-referrer',
        'permissions-policy': 'microphone=(), camera=(), geolocation=()',
        'x-content-type-options': 'nosniff',
      },
    })
  },
}
