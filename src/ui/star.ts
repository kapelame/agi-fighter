import { sprite } from '../art/atlas'

const repository = 'kapelame/agi-fighter'
const duration = 4000

// Two of the original victory cels frame a hand-pixelled, faceted star.
function art(canvas: HTMLCanvasElement) {
  const c = canvas.getContext('2d')!
  c.imageSmoothingEnabled = false
  const bar = (x: number, y: number, w: number, h: number, col: string) => {
    c.fillStyle = col
    c.fillRect(x, y, w, h)
  }
  const bg = c.createLinearGradient(0, 0, 960, 245)
  ;['#0642a4', '#1077d9', '#252472', '#211851', '#7e2461', '#d62f4c', '#fe732a'].forEach((color, i) =>
    bg.addColorStop(i / 6, color),
  )
  c.fillStyle = bg
  c.fillRect(0, 0, 960, 300)
  for (let i = 0; i < 32; i++) {
    c.save()
    c.translate(480, 140)
    c.rotate((Math.PI * i) / 16)
    c.fillStyle = i % 2 ? '#fffacd1a' : '#070e4429'
    c.beginPath()
    c.moveTo(0, 0)
    c.lineTo(550, -30)
    c.lineTo(550, 42)
    c.fill()
    c.restore()
  }
  for (let y = 0; y < 300; y += 8) bar(0, y, 960, 2, '#09073527')
  for (const side of [1, -1]) {
    c.save()
    c.translate(side === 1 ? 0 : 960, 0)
    c.scale(side, 1)
    const tint = side === 1 ? '#95fcff' : '#ffdf81'
    for (let i = 0; i < 37; i++) {
      const x = (173 * i) % 392
      const y = (91 * i) % 298
      bar(x, y, 5, 5, tint + 'b5')
      if (x < 145) bar(x - 164, y, 206, 4, tint + '88')
    }
    const cell = side === 1 ? sprite('s0', 2) : sprite('s2', 8)
    const h = side === 1 ? 502 : 516
    const w = Math.round((cell.width / cell.height) * h)
    c.drawImage(cell, 172 - Math.floor(w / 2), 8, w, h)
    c.restore()
  }
  const glow = c.createRadialGradient(480, 141, 8, 480, 141, 162)
  glow.addColorStop(0, '#ffffbc')
  glow.addColorStop(0.38, '#ffbb2588')
  glow.addColorStop(1, '#ff517b00')
  c.fillStyle = glow
  c.fillRect(300, 0, 360, 300)
  const sparkle = (x: number, y: number, r: number, col: string) => {
    bar(x - r, y - 3, r * 2, 6, col)
    bar(x - 3, y - r, 6, r * 2, col)
    bar(x - 7, y - 7, 14, 14, col)
    bar(x - 3, y - 3, 6, 6, '#fff')
  }
  sparkle(362, 63, 21, '#d9ffff')
  sparkle(608, 184, 15, '#fffeb5')
  sparkle(344, 208, 10, '#7bf8ff')
  sparkle(568, 44, 12, '#ffe582')
  // Each row stores the left half, mirrored about the final column.
  const rows = [
    '          KK',
    '          KW',
    '         KWW',
    '         KWL',
    '        KWLL',
    '        KWLL',
    '      KKWLLL',
    '  KKKKWWLLLL',
    'KKWWWWLLLLLL',
    'KWLLLLLLLLLL',
    ' KWLWWLLLLLL',
    '  KWLMLLLLLG',
    '   KWWMLLGGO',
    '    KWMGGOOO',
    '    KGGOOOGG',
    '    KGOOGGGG',
    '   KGOOGGGGG',
    '   KOGGGGGGO',
    '   KGGGGGOOK',
    '  KGGGGOOKK ',
    '  KGGGOKK   ',
    '  KGOKK     ',
    '  KKK       ',
  ]
  const colors: Record<string, string> = {
    K: '#281239',
    W: '#ffffef',
    L: '#fff493',
    M: '#ffd126',
    G: '#ffb521',
    O: '#ee630c',
  }
  for (const shadow of [true, false])
    for (const dir of [1, -1]) {
      rows.forEach((row, j) =>
        [...row].forEach((key, i) => {
          if (key === ' ') return
          const shade = dir < 0 && key === 'L' ? 'M' : key
          bar(
            476 + dir * (i - 11) * 8,
            41 + j * 8 + (shadow ? 10 : 0),
            8,
            8,
            shadow ? '#581337' : colors[shade],
          )
        }),
      )
    }
  sparkle(420, 122, 19, '#fffffc')
  const floor = c.createLinearGradient(0, 225, 0, 300)
  floor.addColorStop(0, '#0b0e3100')
  floor.addColorStop(1, '#0b0e31')
  c.fillStyle = floor
  c.fillRect(0, 225, 960, 75)
}

const css = `
#star-card {
  position:fixed; inset:0; margin:auto; padding:0; width:min(93vw,143dvh,660px);
  max-width:none; max-height:none; font:normal min(3.1vw,4.76dvh,22px)/1 Pixel,sans-serif;
  text-align:center; color:#fff; background:#0b0e31;
  border:3px solid #d7e8ff;outline:4px solid #090421;
  box-shadow:0 0 0 6px #6785ff,0 12px 0 5px #0d164b,0 8px 60px #4e66fa69;
}
#star-card::backdrop {background:#04031bdf}
#star-card * {touch-action:manipulation}
#star-card .burst {position:relative}
#star-card canvas {width:100%;height:auto;aspect-ratio:16/5;display:block;image-rendering:pixelated}
#star-card .flash {
  position:absolute;inset:0;pointer-events:none;
  background:radial-gradient(ellipse 12% 40% at 50% 47%,#fff8ad64 0%,transparent 100%);
  animation:starlight 1.5s steps(12) infinite alternate;
}
@keyframes starlight {from{opacity:0}to{opacity:1}}
#star-card .label {
  position:absolute;left:0;right:0;bottom:.18em;letter-spacing:.05em;
  font:.7em Arcade,sans-serif;color:#9aecff;text-shadow:0 3px #040320;
}
#star-card h1 {
  font:normal 1.85em/1.1 Pixel,sans-serif; margin:.37em 0 0;
  text-shadow:.04em 0 currentColor, 0 .09em #3d4090;
}
#star-card h1 b {font-weight:normal;color:#ffe16a;text-shadow:.04em 0 currentColor,0 .09em #a64521}
#star-card p {margin:.55em 0 .84em;color:#b8c8f4; font-size:1em}
#star-card footer{display:flex;margin:0 5% 1.15em;gap:.62em}
#star-card a,#star-card button {
  display:flex;justify-content:center;align-items:center;position:relative;
  gap:.38em;font:normal 1.06em/1 Pixel,sans-serif;
  height:max(44px,2.56em);white-space:nowrap;cursor:pointer; text-decoration:none;
  border:2px solid #fff9bb; border-radius:4px; background:linear-gradient(#fff17b,#ffba16);
  box-shadow:inset 0 3px #fff6bb,inset 0 -4px #f27c0b,0 4px #04021a;
  color:#20143d;text-shadow:.03em 0 currentColor;
}
#star-card a {flex:1.3}
#star-card button {
  flex:1; color:#fff;border-color:#77d9ff;
  background:linear-gradient(#1c568a,#132d62);
  box-shadow:inset 0 3px #4875c4,inset 0 -4px #0c1b4d,0 4px #04021a;
}
#star-card button span {color:#95faff;min-width:1.4em;font-size:.9em}
#star-card svg {width:.84em;height:.84em}
#star-card :is(button,a):hover {filter:brightness(1.14)}
#star-card :is(button,a):focus-visible {outline:2px dashed #fff;outline-offset:4px}
#star-card :is(button,a):active {transform:translateY(2px)}
#star-card .timer {height:4px;background:#233166}
#star-card .timer div {height:100%;background:#55eaff;transform-origin:left}
@media (max-height:314px) {
  #star-card {width:min(92vw,132dvh);font-size:min(3.2vw,4.25dvh)}
}
@media (max-width:500px) and (min-height:450px), (max-width:370px) and (min-height:340px){
  #star-card {width:91vw;font-size:clamp(15px,4.6vw,21px)}
  #star-card footer {flex-direction:column;gap:.75em}
  #star-card a,#star-card button {flex:none;height:max(48px,2.7em)}
  #star-card h1 {font-size:min(1.52em,8vw);margin-top:.58em}
  #star-card .label {font-size:.62em}
}
@media (prefers-reduced-motion:reduce) {#star-card .flash {animation:none}}
`

export function showStarCard(onClose: () => void): void {
  const box = document.createElement('dialog')
  if (typeof box.showModal !== 'function') {
    onClose()
    return
  }
  box.id = 'star-card'
  box.setAttribute('aria-labelledby', 'star-title')
  box.innerHTML = `<style>${css}</style>
    <div class="burst" aria-hidden="true">
      <canvas width="960" height="300"></canvas><div class="flash"></div>
      <div class="label">GITHUB STAR</div>
    </div>
    <h1 id="star-title">给 AGI 格斗<b>点颗星！</b></h1>
    <p>${repository}</p>
    <footer>
      <a id="star-github" href="https://github.com/${repository}" target="_blank" rel="noopener noreferrer">
        去 GitHub 点 Star
        <svg aria-hidden="true" viewBox="0 0 12 12"><path fill="currentColor" d="M2 0H12V10H10V4H8V6H6V8H4V10H2V12H0V10H2V8H4V6H6V4H8V2H2Z"/></svg>
      </a>
      <button id="star-skip" autofocus>直接开玩 <span aria-hidden="true">4s</span></button>
    </footer>
    <div class="timer" aria-hidden="true"><div></div></div>`
  const skip = box.querySelector('button')!
  const link = box.querySelector('a')!
  const counter = box.querySelector('span')!
  const fill = box.querySelector<HTMLElement>('.timer div')!
  art(box.querySelector('canvas')!)
  document.body.append(box)
  box.showModal()
  const end = performance.now() + duration
  let frame = 0
  function finish() {
    if (!box.isConnected) return
    cancelAnimationFrame(frame)
    window.removeEventListener('keydown', key, true)
    window.removeEventListener('hashchange', finish)
    box.close()
    box.remove()
    onClose()
  }
  function key(event: KeyboardEvent) {
    if (event.altKey || event.ctrlKey || event.metaKey) return
    if (event.key === 'Enter' && document.activeElement === link) {
      event.stopImmediatePropagation()
      return
    }
    if (event.key === ' ' || event.key === 'Enter' || event.key === 'Escape') {
      event.preventDefault()
      event.stopImmediatePropagation()
      finish()
    }
  }
  function tick() {
    const left = end - performance.now()
    if (left <= 0) {
      finish()
      return
    }
    const text = Math.ceil(left / 1000) + 's'
    if (counter.textContent !== text) counter.textContent = text
    fill.style.transform = 'scaleX(' + left / duration + ')'
    frame = requestAnimationFrame(tick)
  }
  skip.onclick = finish
  link.onclick = () => setTimeout(finish, 0)
  box.oncancel = finish
  window.addEventListener('keydown', key, true)
  window.addEventListener('hashchange', finish)
  tick()
}
