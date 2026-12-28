import { build } from 'esbuild'
import { readdirSync, readFileSync, writeFileSync, existsSync, mkdirSync, cpSync } from 'node:fs'
import { createServer } from 'node:http'
import { fileURLToPath } from 'node:url'
process.chdir(fileURLToPath(new URL('.', import.meta.url)))

async function compile() {
  const js = await build({
    entryPoints: ['src/main.ts'],
    bundle: true,
    minify: true,
    write: false,
    target: 'es2022',
    format: 'iife',
    legalComments: 'none',
  })
  const page = readFileSync('src/page.html', 'utf8')
    .replace(
      '__DATA(title.png)__',
      existsSync('assets/title.webp') ? '__DATA(title.webp)__' : '__DATA(title.png)__',
    )
    .replace('/* MOBILE */', () => readFileSync('src/ui/mobile.css', 'utf8'))
    .replace('</style>', () => readFileSync('src/net/lobby.css', 'utf8') + '</style>')
    .replaceAll(
      /__DATA\(([^)]+)\)__/g,
      (_, f) =>
        'data:' +
        (f.endsWith('.png') ? 'image/png' : f.endsWith('.webp') ? 'image/webp' : 'font/woff2') +
        ';base64,' +
        readFileSync('assets/' + f, 'base64'),
    )
    .replace('<!-- LICENSES -->', () =>
      ['fusion', 'press-start']
        .map(
          (font) =>
            '<script type="text/plain" id="license-' +
            font +
            '">' +
            readFileSync('assets/fonts/LICENSE-' + font + '.txt', 'utf8') +
            '</script>',
        )
        .join('\n'),
    )
    .replace('<!-- ATLAS -->', () =>
      [
        ...Array.from({ length: 9 }, (_, i) => 'f' + i),
        ...Array.from({ length: 9 }, (_, i) => 'm' + i),
        ...Array.from({ length: 9 }, (_, i) => 'r' + i),
        's0',
        's1',
        's2',
        'e0',
        'e1',
        'e2',
        'cuts',
      ]
        .map(
          (name) =>
            '<img id="' +
            name +
            '-atlas" alt="" hidden src="data:image/webp;base64,' +
            readFileSync('assets/atlases/' + name + '.webp', 'base64') +
            '">',
        )
        .join(''),
    )
    .replace('<!-- ATLAS-SOUND -->', () => {
      const voiceBank = Object.fromEntries(
        readdirSync('assets/voices')
          .filter((name) => /^\d+-[0-3]\.mp3$/.test(name))
          .sort()
          .map((name) => [name.slice(0, -4), readFileSync('assets/voices/' + name, 'base64')]),
      )
      return '<script id="voice-bank" type="application/json">' + JSON.stringify(voiceBank) + '</script>'
    })
    .replace('/*__GAME__*/', () => js.outputFiles[0].text.replaceAll('</script', '<\\/script'))
  writeFileSync('index.html', page)
  return page
}
const packed = await compile()
if (existsSync('.openai/hosting.json')) {
  mkdirSync('dist/server', { recursive: true })
  mkdirSync('dist/.openai', { recursive: true })
  cpSync('.openai/hosting.json', 'dist/.openai/hosting.json')
  cpSync('drizzle', 'dist/.openai/drizzle', { recursive: true })
  const js = await build({
    entryPoints: ['net/worker.mjs'],
    platform: 'browser',
    target: 'es2022',
    format: 'esm',
    write: false,
    bundle: true,
  })
  const source = js.outputFiles[0].text
  if (!source.includes('"__PACKED_GAME__"')) throw new Error('Missing game marker')
  writeFileSync(
    'dist/server/index.js',
    source.replace('"__PACKED_GAME__"', () => JSON.stringify(packed)),
  )
}
console.log('AGI FIGHTER  /  index.html built')
if (process.argv.includes('--serve')) {
  const port = Number(process.env.PORT) || 5173
  const { handle } = await import('./net/server.mjs')
  const { openDB } = await import('./net/local.mjs')
  const db = openDB()
  createServer(async (req, res) => {
    if (req.url.split('?')[0] === '/api/room') {
      try {
        const parts = []
        let size = 0
        for await (const chunk of req) {
          size += chunk.length
          if (size > 90 * 1024) {
            res.writeHead(413)
            res.end()
            return
          }
          parts.push(chunk)
        }
        const request = new Request('http://' + req.headers.host + '/api/room', {
          method: req.method,
          headers: req.headers,
          body: req.method === 'POST' ? Buffer.concat(parts) : undefined,
        })
        const response = await handle(request, db)
        res.writeHead(response.status, Object.fromEntries(response.headers))
        res.end(await response.text())
      } catch {
        res.writeHead(400)
        res.end()
      }
      return
    }
    if (!['/', '/index.html'].includes(req.url.split('?')[0])) {
      res.writeHead(404)
      res.end()
      return
    }
    try {
      const html = await compile()
      res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store' })
      res.end(html)
    } catch (err) {
      res.writeHead(500)
      res.end(String(err))
    }
  }).listen(port, '127.0.0.1', () =>
    console.log('AGI FIGHTER  /  http://127.0.0.1:' + port + '  /  Refresh to rebuild'),
  )
}
