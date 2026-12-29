// Only the trusted main branch receives the signing key. The private key
// stays on the runner. Upload immutable assets before switching the page.
import { createPrivateKey, sign, createHash } from 'node:crypto'
import { readFileSync, readdirSync } from 'node:fs'
import { setTimeout as sleep } from 'node:timers/promises'

const origin = 'https://kpae.ai/agi-fighter/'
const { GITHUB_RUN_NUMBER: run, GITHUB_SHA: sha, AGI_GAME_SIGNING_KEY } = process.env
if (!/^[0-9a-f]{40}$/.test(sha) || !/^\d+$/.test(run) ||
    process.env.GITHUB_REF !== 'refs/heads/main' || process.env.GITHUB_REPOSITORY !== 'kapelame/agi-fighter')
  throw Error('Only production builds of main may publish')
const key = createPrivateKey({ key: Buffer.from(AGI_GAME_SIGNING_KEY, 'base64'), format: 'der', type: 'pkcs8' })

async function upload(file) {
  const data = readFileSync('dist/web/' + file)
  const hash = createHash('sha256').update(data).digest('hex')
  const url = origin + 'api/publish/' + file
  for (let attempt = 0; attempt < 4; attempt++) {
    const time = String(Date.now())
    const payload = [file, run, sha, time, hash].join('\n')
    const signature = sign('sha256', Buffer.from(payload), { key, dsaEncoding: 'ieee-p1363' })
    const result = await fetch(url, {
      method: 'POST', redirect: 'error', signal: AbortSignal.timeout(45000),
      headers: {
        'content-type': 'application/octet-stream', 'x-game-time': time, 'x-game-sha': sha,
        'x-game-run': run, 'x-game-signature': signature.toString('base64'), 'x-game-digest': hash,
      },
      body: data,
    }).catch(() => null)
    if (result?.ok) return
    if (result && result.status < 500 && result.status !== 429)
      throw Error('Rejected ' + file + ' (' + result.status + ')')
    if (attempt === 3) throw Error('Upload failed for ' + file + ' (' + (result?.status ?? 'network') + ')')
    await sleep(1000 * (attempt + 1))
  }
}
const queue = readdirSync('dist/web/media')
console.log('Publishing', queue.length, 'game assets')
await Promise.all(Array.from({ length: 4 }, async () => {
  while (queue.length) await upload('media/' + queue.pop())
}))
await upload('index.html')
for (let i = 0; i < 10; i++) {
  const current = await fetch(origin, { method: 'HEAD', cache: 'no-store', signal: AbortSignal.timeout(12000) }).catch(() => null)
  if (current?.headers.get('x-agi-revision') === sha) {
    console.log('Live at', origin, sha)
    process.exit(0)
  }
  await sleep(2000)
}
throw Error('Published revision did not match the game URL')
