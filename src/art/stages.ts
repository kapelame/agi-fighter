// Stages are painted at 512 × 288 on first use. Only light, crowd and particle
// passes run every frame. World coordinates are 2.5 times the sprite grid.
type C = CanvasRenderingContext2D
type Paint = string | CanvasGradient
type StageLoop = (t: number, p1: number, p2: number, combo: number) => void
const gridW = 512,
  gridH = 288
function buffer() {
  const layer = document.createElement('canvas')
  layer.width = gridW
  layer.height = gridH
  const c = layer.getContext('2d')!
  c.imageSmoothingEnabled = false
  return c
}

function tools(c: C, seed = 14) {
  const round = Math.round
  const rnd = () => (seed = (Math.imul(1664525, seed) + 1013904223) >>> 0) / 4294967296
  function rect(p: Paint, x: number, y: number, w: number, h: number) {
    c.fillStyle = p
    c.fillRect(round(x), round(y), round(x + w) - round(x), round(y + h) - round(y))
  }
  function line(p: Paint, x: number, y: number, x1: number, y1: number, w = 1) {
    let n = Math.max(Math.abs(x1 - x), Math.abs(y1 - y)) || 1
    const d = w >> 1
    for (let i = 0; i <= n; i++) rect(p, x + ((x1 - x) * i) / n - d, y + ((y1 - y) * i) / n - d, w, w)
  }
  // Integer scan conversion keeps diagonal silhouettes crisp without AA.
  function poly(p: Paint, ...v: number[]) {
    let low = 500,
      h = -500
    for (let i = 1; i < v.length; i += 2) {
      low = Math.min(low, v[i])
      h = Math.max(h, v[i])
    }
    for (let y = Math.ceil(low); y < h; y++) {
      const xs: number[] = []
      for (let i = 0; i < v.length; i += 2) {
        const j = (i + 2) % v.length,
          a = v[i + 1],
          b = v[j + 1]
        if (a > y != b > y) xs.push(v[i] + ((v[j] - v[i]) * (y - a)) / (b - a))
      }
      xs.sort((a, b) => a - b)
      for (let i = 1; i < xs.length; i += 2) rect(p, xs[i - 1], y, xs[i] - xs[i - 1], 1)
    }
  }
  function oval(p: Paint, x: number, y: number, r: number, ry = r, thick = 0) {
    for (let i = -Math.floor(ry); i <= ry; i++) {
      const s = round(r * Math.sqrt(1 - (i * i) / (ry * ry)))
      if (thick > 0 && Math.abs(i) < ry - thick) {
        const d = round((r - thick) * Math.sqrt(1 - (i * i) / ((ry - thick) * (ry - thick))))
        rect(p, x - s, y + i, s - d, 1)
        rect(p, x + d + 1, y + i, s - d, 1)
      } else rect(p, x - s, y + i, s * 2 + 1, 1)
    }
  }
  function grad(x: number, y: number, xx: number, yy: number, ...inks: string[]) {
    const g = c.createLinearGradient(x, y, xx, yy)
    inks.forEach((ink, i) => g.addColorStop(i / (inks.length - 1), ink))
    return g
  }
  function glow(p: string, x: number, y: number, r: number, ry = r) {
    c.save()
    c.translate(x, y)
    c.scale(r, ry)
    const g = c.createRadialGradient(0, 0, 0, 0, 0, 1)
    g.addColorStop(0, p)
    g.addColorStop(1, p.slice(0, 7) + '00')
    c.fillStyle = g
    c.fillRect(-1, -1, 2, 2)
    c.restore()
  }
  function text(str: string, col: string, x: number, y: number, size: number, font = 'monospace') {
    c.font = '900 ' + size + 'px ' + font
    c.textAlign = 'center'
    c.fillStyle = col
    c.fillText(str, round(x), round(y))
  }
  function spark(x: number, y: number, size: number, col = '#ffffff') {
    rect(col, x - size, y, 2 * size + 1, 1)
    rect(col, x, y - size, 1, size * 2 + 1)
    rect(col, x - 1, y - 1, 3, 3)
  }
  return { rect, line, poly, oval, grad, glow, text, spark, rnd }
}
function cluster(c: C, anim: C): StageLoop {
  const { rect, line, poly, oval, grad, glow, text, rnd } = tools(c, 11)
  const black = '#041023',
    shade = '#08203a',
    steel = '#144663',
    mid = '#1d6480',
    ice = '#94effe',
    aqua = '#2cf4e4',
    gold = '#ffb455'
  const lights: { x: number; y: number; w: number; index: number }[] = []
  rect(grad(0, 0, 0, 204, black, '#11577b', '#0b4e68', '#36a09e'), 0, 0, 512, 288)

  // Vault above the turbine room and hanging cable ladders
  for (const side of [-1, 1]) {
    const X = (n: number) => 256 + side * n
    for (let i = 0; i < 10; i++) {
      const x = X(i * 49 + 15)
      line(black, x, 0, 256, 130, 12)
      line(steel, x, 0, 256, 130, 6)
      line('#24657e', x, 0, 256, 130, 1)
    }
    for (const [a, b] of [
      [28, 45],
      [84, 92],
      [100, 114],
      [218, 242],
    ]) {
      poly(black, X(a - 4), 0, X(b + 4), 0, X((b + 4) * 0.32), 91, X((a - 4) * 0.32), 91)
      poly('#0fa7c3', X(a), 0, X(b), 0, X(b * 0.32), 91, X(a * 0.32), 91)
      poly(ice, X(a + 2), 0, X(b - 2), 0, X((b - 2) * 0.32), 91, X((a + 2) * 0.32), 91)
    }
    for (const y of [1, 26, 45, 60, 72]) {
      const h = (130 - y) * 0.08
      rect(black, 0, y, 512, h)
      rect(steel, 0, y, 512, h / 3)
      rect('#21668a', 0, y + h, 512, 1)
    }
    for (let i = 0; i < 6; i++) {
      const color = i < 2 ? '#bf7146' : '#112b48'
      let px = X(229),
        py = -10
      for (let j = 1; j <= 50; j++) {
        const x = X(229 - 3.83 * j),
          y = -10 + Math.sin(j * 0.04) * 80 + j * (i * 0.07 + 0.07)
        line(color, px, py, x, y, 2)
        line(black, px, py - 1, x, y - 1)
        px = x
        py = y
      }
    }
    glow('#42eeff65', X(37), 44, 50, 58)
  }

  // End wall of the aisle, a giant spinning cooling fan behind a safety bridge
  rect('#0e4463', 184, 78, 144, 100)
  for (let x = 190; x < 330; x += 4) rect('#113750', x, 84, 2, 76)
  for (let i = 0; i < 3; i++) {
    const r = 48 - i * 4
    oval([black, '#2a7690', '#073956'][i], 256, 121, r)
  }
  oval('#51e3e8', 256, 121, 37, 37, 2)
  oval('#071833', 256, 121, 34)
  for (let k = 0; k < 32; k++) {
    const a = (Math.PI * k) / 16
    rect(k % 4 ? steel : gold, 255 + Math.sin(a) * 42, 120 + Math.cos(a) * 42, 2, 2)
  }
  for (let k = -3; k <= 3; k++) {
    const x = 256 + k * 21
    if (Math.abs(k) > 1) {
      rect(black, x - 4, 79, 8, 95)
      rect(mid, x - 3, 80, 2, 90)
      rect('#30a5b1', x + 2, 79, 1, 91)
      for (let y = 90; y < 142; y += 20) rect(ice, x, y, 2, 14)
    }
  }

  // Service lane extending into the distance
  rect(grad(0, 145, 0, 210, '#163f57', '#33848b', '#144d61', '#113557'), 0, 149, 512, 60)
  for (let i = -10; i <= 10; i++) line('#0c3855', 256, 141, 256 + i * 41, 203)
  for (const y of [153, 155, 158, 162, 168, 177, 190]) {
    rect('#124665', 0, y, 512, 1)
    rect('#42babb', 0, y + 1, 512, 1)
  }
  const drawBridge = (d: C) => {
    const { rect, text } = tools(d)
    rect(black, 186, 139, 140, 9)
    rect('#338792', 186, 138, 140, 2)
    rect('#1a5e78', 186, 145, 140, 2)
    for (let x = 186; x < 327; x += 10) {
      rect(black, x, 130, 1, 10)
      rect('#418ba3', x - 1, 130, 1, 10)
      rect(gold, x + 3, 141, 3, 1)
    }
    rect(black, 186, 130, 140, 1)
    rect('#65ced2', 186, 129, 140, 1)
    rect(black, 232, 134, 48, 14)
    rect(mid, 232, 134, 48, 1)
    text('GPU–01', ice, 256, 144, 10)
  }
  drawBridge(c)
  glow('#32ffdd71', 256, 166, 64, 19)

  // Distinct left and right rack elevations. Each face has a small perspective bevel.
  for (const side of [-1, 1]) {
    const X = (u: number) => 256 + side * u
    for (const n of [43, 55, 72, 94, 123, 161, 211]) {
      const w = Math.round(n * 0.234),
        h = Math.round(26 + n * 0.57)
      const top = 126 - h * 0.84,
        bottom = 126 + h * 0.55,
        d = n + w
      const R = (p: Paint, x: number, y: number, width: number, height: number) =>
        rect(p, X(x), y, side * width, height)
      const thickness = Math.max(1, Math.floor(w * 0.07))
      poly(shade, X(n), top + 5, X(d), top - 10, X(d), bottom + 11, X(n), bottom)
      R(black, n, top, w, bottom - top)
      R(steel, n, top, thickness, bottom - top)
      R('#2c7c91', n, top, 1, bottom - top)
      R('#0c233d', n + 2, top, w - 5, bottom - top - 2)
      R('#12405d', n + w - 4, top, 2, bottom - top)
      R('#137286', n, top - 1, w, 1)
      const step = Math.ceil(w * 0.31)
      for (let y = bottom - 3 - step, j = 0; y > top + 4; y -= step, j++) {
        const p = n + thickness + 1
        R('#061125', p, y, w - 2 * thickness - 3, step - 1)
        R(j % 5 === 0 ? '#1c5268' : '#113049', p, y, w - 2 * thickness - 3, 1)
        if (w > 18) {
          for (let z = 1; z <= 3; z++) {
            R('#0e2d45', p + w * 0.14 * z, y + 2, w * 0.12 - 1, step - 4)
            R('#24516b', p + w * 0.14 * z, y + 2, w * 0.12 - 1, 1)
          }
          R('#1c4f61', p + w * 0.13, y + step - 4, w * 0.37, 1)
        }
        const l = Math.max(1, Math.round(w / 17)),
          num = w > 27 ? 3 : 1
        for (let k = 0; k < num; k++) {
          const u = n + w * 0.65 + (k - 1) * (l + 1)
          if (rnd() > 0.21) R(rnd() > 0.11 ? '#26ddad' : gold, u, y + 2, l, l === 3 ? 2 : 1)
          if (rnd() < 0.35) lights.push({ x: X(u), y: y + 2, w: l * side, index: Math.floor(rnd() * 24) })
        }
        if (j % 5 === 3) {
          R('#154561', p, y + step - 2, w - 2 * thickness - 3, 2)
          R('#4dffce', p, y + step - 2, w * 0.28, 1)
        }
      }
      const lamp = n + w * 0.13
      R('#066e80', lamp, top + 1, w * 0.64, 2)
      R(n === 123 ? gold : aqua, lamp, top + 1, w * 0.39, 1)
      R('#02575e', n + 1, bottom - 3, w - 3, 3)
      R(aqua, n + 1, bottom - 2, w - 3, 1)
      if (w >= 28) {
        R('#101f32', n - 4, top - 8, 6, bottom - top + 12)
        R('#345572', n - 3, top - 8, 1, bottom - top + 12)
        R('#47839a', n + 1, top - 8, 1, bottom - top + 12)
        R('#134f61', n - 2, top - 8, 2, bottom - top + 10)
        R('#19becb', n - 2, top + 5, 1, h * 0.55)
        for (let y = bottom - 3; y >= top - 6; y -= 43) {
          R(black, n - 5, y, 8, 5)
          R(steel, n - 5, y, 8, 2)
          R('#82b5c5', n - 4, y, 1, 1)
          R(gold, n - 2, y + 3, 3, 1)
        }
      }
      glow('#05fce63b', X(n + w * 0.5), bottom, w, 10)
      if (w >= 35) glow('#02cb9e22', X(n + w * 0.47), 107, w * 0.6, h * 0.7)
    }
  }

  // Floor-to-ceiling braided hoses and illuminated glass coolant reservoirs.
  for (const side of [-1, 1]) {
    const X = (n: number) => (side < 0 ? n : 512 - n)
    c.save()
    if (side > 0) {
      c.translate(512, 0)
      c.scale(-1, 1)
    }
    for (let i = 0; i < 4; i++) {
      const x = 41 + i * 5,
        y = 42 - i * 6
      const edge = i === 0 ? '#feb455' : i === 2 ? '#3a96a9' : '#195373'
      for (const [w, p] of [
        [5, black],
        [3, steel],
        [1, edge],
      ] as const) {
        line(p, x - 13, -1, x - 13, y - 16, w)
        line(p, x - 13, y - 16, x, y, w)
        line(p, x, y, x, y + 123, w)
        line(p, x, y + 123, x - 16, y + 139, w)
        line(p, x - 16, y + 139, x - 16, 197, w)
      }
    }
    rect(black, 4, 0, 27, 202)
    rect('#093958', 8, 0, 20, 201)
    rect('#2b6386', 10, 1, 3, 196)
    rect('#e18746', 15, 0, 3, 191)
    rect('#611f29', 18, 0, 1, 191)
    rect(mid, 24, 0, 1, 191)
    rect(black, 1, 61, 34, 104)
    rect('#055264', 4, 63, 28, 100)
    rect(grad(5, 0, 30, 0, '#0c334d', '#22aaa6', '#13ddbd', '#04737f', '#05314f'), 6, 70, 24, 84)
    for (let y = 79; y < 152; y += 3) rect('#236e87', 24, y, y % 5 === 0 ? 6 : 3, 1)
    rect('#9afde6', 9, 71, 2, 86)
    rect('#57fff8', 14, 71, 1, 86)
    rect('#154b61', 22, 70, 1, 85)
    glow('#12faca4c', 16, 110, 30, 84)
    for (const y of [41, 57, 151, 169]) {
      rect(black, 0, y, 36, 15)
      rect('#0e334f', 2, y + 2, 32, 10)
      rect('#336184', 3, y + 2, 29, 2)
      rect('#134267', 4, y + 5, 6, 7)
      rect('#538fa2', 4, y + 4, 2, 2)
      rect('#538fa2', 29, y + 4, 2, 2)
      for (let j = 0; j < 4; j++) line(j === 1 ? gold : '#a3693c', 10 + j * 4, y + 9, 12 + j * 4, y + 5, 2)
    }
    for (let j = 0; j < 4; j++) {
      const x = 67 + j * 3
      rect(black, x - 2, 12, 4, 39)
      rect('#236181', x, 11, 1, 39)
      line(black, x, 50, x + 18, 70, 3)
      line('#3a617d', x, 50, x + 18, 70)
    }
    c.restore()
    glow('#2786bc47', X(95), 36, 75, 52)
  }

  // Number plates, service callouts and power looms hang at different heights.
  for (const [x, y, n] of [
    [69, 71, 7],
    [395, 79, 6],
    [442, 65, 5],
  ]) {
    rect(black, x - 1, y - 1, 20, 11)
    rect('#195572', x, y, 18, 9)
    rect(mid, x + 1, y, 16, 1)
    rect('#39efe3', x + 2, y + 2, 2, 5)
    text('0' + n, '#9cece7', x + 11, y + 7, 8)
  }
  for (const [x, y] of [
    [39, 101],
    [469, 127],
  ]) {
    rect(black, x - 4, y - 4, 21, 21)
    rect('#36607b', x - 3, y - 3, 19, 19)
    rect('#15263c', x - 2, y - 2, 17, 17)
    poly(gold, x + 6, y, x + 13, y + 13, x - 1, y + 13)
    poly(
      black,
      x + 8,
      y + 4,
      x + 4,
      y + 4,
      x + 3,
      y + 8,
      x + 6,
      y + 8,
      x + 5,
      y + 12,
      x + 9,
      y + 7,
      x + 6,
      y + 7,
    )
    glow('#e6872942', x + 6, y + 6, 17)
  }
  for (const [x, y, w, h] of [
    [70, 31, 92, 29],
    [374, 27, 103, 23],
    [323, 29, 102, 31],
  ]) {
    for (const q of [0, 1, 2]) {
      const s = h + q * 4
      for (let j = 0; j < w; j++) {
        const u = y + Math.sin((Math.PI * j) / w) * s + q * 2.2
        rect(black, x + j, u, 1, 3)
        rect(q === 0 ? '#835633' : '#18536b', x + j, u, 1, 1)
      }
    }
  }
  for (const [x, y] of [
    [67, 28],
    [159, 27],
    [319, 27],
    [370, 25],
    [421, 24],
    [473, 25],
  ]) {
    rect(black, x, y - 5, 8, 13)
    rect('#25778c', x + 1, y - 4, 6, 6)
    rect('#447d91', x, y + 3, 8, 2)
    rect(gold, x + 2, y - 2, 4, 2)
  }
  // Heat haze softens the distant rack silhouettes.
  rect(grad(0, 56, 0, 193, '#007e9900', '#06303219', '#04102859'), 0, 56, 512, 139)
  glow('#50f7f435', 256, 125, 149, 101)
  for (const x of [107, 405]) {
    glow('#3afcdb22', x, 184, 153, 30)
  }

  const a = tools(anim)
  const motes = Array.from({ length: 56 }, () => [rnd() * 512, rnd() * 178, rnd() + 0.1])
  return (tick) => {
    const t = tick / 60
    // Blades are rasterized directly to avoid blurred transform edges.
    const point = (k: number, r: number) => [256 + Math.cos(k) * r, 121 + Math.sin(k) * r]
    for (let k = 0; k < 10; k++) {
      const p = k * Math.PI * 0.2 + t * 0.6
      a.poly(
        '#155176',
        ...point(p, 8),
        ...point(p + 0.08, 23),
        ...point(p + 0.25, 33),
        ...point(p + 0.64, 31),
        ...point(p + 0.44, 20),
        ...point(p + 0.26, 8),
      )
      const pt = point(p + 0.08, 23),
        pt2 = point(p + 0.25, 33)
      a.line('#2c8ba4', pt[0], pt[1], pt2[0], pt2[1])
    }
    a.oval('#1e8698', 256, 121, 14)
    a.oval('#082a4c', 256, 121, 12)
    a.oval('#42f8df', 256, 121, 8, 8, 2)
    a.oval('#188798', 256, 121, 4)
    a.glow('#47f9fc65', 256, 121, 22)
    drawBridge(anim)
    a.glow('#5adbff35', 256, 112, 107, 84)
    for (const l of lights) {
      if (Math.floor(tick / (3 + (l.index % 8)) + l.index * 9) % 9 > 5) continue
      a.rect(l.index % 7 ? '#69ffba' : '#ffc87f', l.x, l.y, l.w, 1)
    }
    for (let i = 0; i < 16; i++) {
      const x = 10 + ((i * 7) % 14)
      a.rect('#abffe99c', i % 2 ? x : 512 - x, 149 - ((t * 12 + i * 37) % 75), 1, 2)
    }
    for (const [x, y, s] of motes) {
      a.rect('#83eef26b', x + 8 * Math.cos(s * t), 192 - ((y + t * 6 * s) % 178), s + 0.4, 1)
    }
    for (const x of [70, 476]) {
      if (Math.sin(t * 3 + x) > 0) {
        a.rect('#ffc05d', x - 1, 25, 4, 1)
        a.glow('#ff8c30ab', x, 26, 13)
      }
    }
  }
}
// 五道口, after the last train. Coordinates are in the low resolution stage buffer.
function lab(c: C, tick: number, dynamic: boolean) {
  let seed = 15068
  const rnd = (k: number) => (((seed = (Math.imul(1664525, seed) + 1013904223) >>> 0) / 4294967296) * k) | 0
  type Paint = string | CanvasGradient
  const box = (x: number, y: number, w: number, h: number, p: Paint) => {
    c.fillStyle = p
    c.fillRect(Math.round(x), Math.round(y), Math.round(w), Math.round(h))
  }
  const line = (x: number, y: number, u: number, v: number, p: Paint, n = 1) => {
    const m = Math.max(Math.abs(x - u), Math.abs(y - v), 1)
    for (let i = 0; i <= m; i++) box(x + ((u - x) * i) / m, y + ((v - y) * i) / m, n, n, p)
  }
  const circle = (x: number, y: number, r: number, p: Paint) => {
    for (let j = -r; j <= r; j++) {
      const a = Math.round(Math.sqrt(r * r - j * j))
      box(x - a, y + j, a * 2 + 1, 1, p)
    }
  }
  const light = (x: number, y: number, r: number, tint: string, stretch = 1) => {
    c.save()
    c.translate(x, y)
    c.scale(stretch, 1)
    const g = c.createRadialGradient(0, 0, 0, 0, 0, r)
    g.addColorStop(0, tint)
    g.addColorStop(1, tint.slice(0, 7) + '00')
    box(-r, -r, 2 * r, 2 * r, g)
    c.restore()
  }
  const fade = (a: number, b: number, ...cs: string[]) => {
    const g = c.createLinearGradient(0, a, 0, b)
    cs.forEach((p, i) => g.addColorStop(i / (cs.length - 1), p))
    return g
  }
  const ink = '#100f2a',
    edge = '#262046',
    sky = '#71ecff',
    pink = '#ff62c9',
    amber = '#ffc28a'
  const beacons = [
    [169, 89],
    [385, 90],
    [222, 106],
    [311, 84],
    [281, 98],
  ]
  const windows = [
    [73, 176],
    [182, 249],
    [254, 323],
    [329, 402],
  ]
  if (dynamic) {
    const t = tick / 60
    for (const [a, b] of [
      [73, 158],
      [182, 197],
      [254, 256],
      [309, 323],
      [329, 398],
    ]) {
      // Commuter train beyond the desks.
      c.save()
      c.beginPath()
      c.rect(a, 115, b - a, 6)
      c.clip()
      for (let i = 0; i < 6; i++) {
        const x = 410 + i * 27 - ((t * 49) % 802)
        box(x, 116, 26, 4, '#50447f')
        box(x + 1, 115, 24, 1, '#a886d5')
        for (let j = 2; j < 24; j += 4) box(x + j, 117, 3, 2, '#ffe59f')
        box(x, 119, 26, 1, '#ef73c1')
        if (i === 0) box(x, 118, 2, 2, '#fff8c7')
      }
      c.restore()
    }
    for (const [x, y] of beacons)
      if (Math.sin(t * 3 + x) > 0.35) {
        light(x, y, 4, '#ff296fa8')
        box(x, y, 1, 1, '#ffbeb8')
      }
    for (let j = 0; j < 30; j++) {
      const y = 85 + rnd(90),
        x = 6 + rnd(8) * 4
      if (Math.sin(t * (2 + (j % 5)) + j) > 0.5) box(x, y, 2, 1, sky)
    }
    for (const x of [186, 314, 433])
      for (let q = 0; q < 8; q++) {
        const z = (t * 10 + q + 2 * x) % 10
        box(x + Math.sin(z * 0.6 + x + t), 149 - z, 2, 1, '#f8f1ff62')
      }
    if (t % 1 < 0.56) box(217, 142, 4, 1, sky)
    box(261, 123 + ((tick * 0.24) % 21), 43, 1, '#90d9ff28')
    for (let i = 0; i < 42; i++) {
      const x = 52 + rnd(413),
        y = ((t * 4 + rnd(130)) % 130) + 68
      if (Math.sin(t * 1.4 + x) > 0.38) box(x + Math.sin(t + y) * 2, y, 1, 1, '#fff4bb86')
    }
    if (Math.sin(t * 3) > 0.88) light(124, 90, 24, '#f81a7317', 2.4)
    // Sleeping cat's tail lifts in the pool of desk light.
    const h = Math.max(0, Math.sin(t * 1.8) - 0.43) * 7
    line(139, 155, 144, 155 - h, '#ee9e65', 2)
    box(144, 155 - h, 2, 2, '#ffe4ae')
    if (t % 4 > 1.6) {
      const y = 140 - ((t % 4) - 1.6) * 5
      box(116, y, 4, 1, '#e9bbee8c')
      line(116, y + 3, 119, y, '#e9bbee8c')
      box(116, y + 3, 4, 1, '#e9bbee8c')
    }
    return
  }
  // Sky and Beijing skyline.
  box(0, 0, 512, 288, fade(0, 200, '#161537', '#433461', '#241831'))
  box(71, 0, 334, 158, fade(20, 136, '#16215b', '#373387', '#7545b2', '#fd759d'))
  light(310, 108, 105, '#1b91ff73')
  for (let i = 0; i < 180; i++) {
    const x = 73 + rnd(330),
      y = 23 + rnd(79)
    box(x, y, 1, 1, rnd(3) ? '#aedcfc72' : '#ebd5fc')
    if (!rnd(22)) {
      box(x - 1, y, 3, 1, '#e6bffd')
      box(x, y - 1, 1, 3, '#ffe0fe')
    }
  }
  light(294, 84, 44, '#71caff77')
  circle(294, 84, 12, '#d8faff')
  circle(299, 80, 11, '#534c9d')
  for (let i = 0; i < 27; i++) {
    const x = 75 + rnd(280),
      y = 72 + rnd(38)
    box(x, y, 15 + rnd(35), 1, '#fea3ee40')
    box(x + 9, y - 2, 8 + rnd(16), 2, '#e8adff25')
  }
  for (let k = 0; k < 3; k++) {
    for (let x = 71; x < 402;) {
      const w = 4 + rnd(11) + k * 4,
        y = 91 + 8 * k + rnd(23)
      const f = ['#8753a7', '#503483', '#282668'][k]
      box(x, y, w, 157 - y, f)
      box(x + 2, y - 2, w / 2, 2, f)
      box(x, y, 1, 150 - y, '#ec94dd6b')
      if (rnd(3) == 0) box(x + 3, y - 7, 1, 6, f)
      const hue = ['#e897d4', '#75c2ff', '#ffaa81', '#7c6cde'][rnd(4)]
      for (let j = y + 3; j < 147; j += 3)
        for (let i = x + 2; i < x + w - 2; i += 3) if (!rnd(3)) box(i, j, 2, 1, hue)
      x += w + 1
    }
  }
  // CITIC Tower flared silhouette and CCTV's cantilever.
  for (let i = 0; i < 59; i++) {
    const w = Math.floor(6 + Math.pow((i - 19) / 12, 2) * 0.66)
    box(206 - w, 68 + i, w * 2, 1, '#33337c')
    box(206 - w, 68 + i, 1, 1, '#ef89e2')
    box(206 + w, 68 + i, 1, 1, '#77bffe')
    if (i % 3 === 1) box(208 - w, i + 68, w * 2 - 3, 1, '#6152a6')
  }
  box(200, 68, 12, 1, '#fcc4da')
  box(201, 70, 10, 1, pink)
  for (let j = 0; j < 34; j++) {
    const x = 344 - j * 0.23,
      y = 86 + j
    box(x, y, 10, 1, j % 3 ? '#393079' : '#65407c')
    box(x + 21 + j * 0.46, y - 7, 10, 1, j % 3 ? '#3e3178' : '#654897')
    box(x, y, 1, 1, '#ff76ad')
    box(x + 30 + j * 0.46, y - 7, 1, 1, '#87c0ff')
  }
  for (let j = 0; j < 8; j++) line(344, 86 + j, 373, 79 + j, '#383378')
  line(344, 86, 373, 79, '#ff92b9')
  line(345, 88, 373, 81, '#a7609f')
  for (const [x, y] of beacons) {
    box(x, y, 1, 27, '#413171')
    box(x, y, 1, 1, '#df539c')
  }
  for (let x = 75; x < 407; x += 14) {
    box(x, 122, 3, 36, '#1e2053')
    line(x, 130, x + 14, 121, '#23265c', 2)
  }
  box(71, 120, 337, 3, '#232559')
  box(71, 121, 337, 1, '#6482d7')
  box(71, 127, 337, 30, fade(127, 155, '#34276600', '#191940'))
  for (let i = 0; i < 140; i++) box(74 + rnd(330), 127 + rnd(17), 1 + rnd(3), 1, rnd(2) ? '#ae68ad' : '#7365bf')
  // Steel mullions.
  for (const x of [66, 176, 249, 323, 402]) {
    box(x, 12, 6, 147, ink)
    box(x, 23, 1, 132, '#654d96')
    box(x + 4, 30, 1, 129, '#302f69')
  }
  for (const y of [48, 145, 153]) {
    box(68, y, 340, 4, ink)
    box(68, y, 340, 1, '#5d4b8c')
  }
  for (const [x, b] of windows) {
    box(x, 52, b - x, 93, fade(52, 143, '#0796f00b', '#596bfc25'))
    for (const j of [0, 5, 6, 11]) line(x + 16 + j, 52, x + j, 94, '#c5daff13', j ? 1 : 3)
  }
  // Ceiling, lamps and wire loops.
  box(0, 0, 512, 30, fade(0, 30, '#130e2b', '#252046'))
  for (let i = 0; i < 510; i += 78) box(i, 0, 2, 30, '#110f28')
  for (let j = 0; j < 6; j++) {
    const x = -75 + j * 101,
      a = 100 + rnd(80),
      b = 9 + rnd(19)
    for (let i = 0; i < a; i++) box(x + i, 19 + Math.sin((i / a) * Math.PI) * b, 1, 2, ink)
  }
  box(0, 13, 512, 6, ink)
  box(0, 14, 512, 1, '#422958')
  for (const x of [29, 350]) {
    for (const u of [x + 9, x + 121]) box(u, 18, 2, 17, ink)
    box(x, 33, 132, 7, ink)
    box(x + 3, 34, 126, 2, '#534671')
    box(x + 5, 38, 122, 2, '#88a8ff')
    box(x + 9, 39, 114, 1, '#b9fbff')
    light(x + 66, 39, 31, '#6388ff69', 3)
  }
  // Hand-set neon shop sign, 五道口.
  c.save()
  c.translate(0, 19)
  for (const x of [91, 156]) box(x, 21, 2, 40, ink)
  box(80, 57, 89, 35, ink)
  box(81, 58, 87, 32, '#a42b76')
  box(82, 59, 85, 30, '#331343')
  light(123, 75, 45, '#ff056666', 2)
  const neon = (x: number, y: number, a: number, b: number) => {
    box(x - 1, y - 1, a + 2, b + 2, '#fb277d')
    box(x, y, a, b, '#ffe7dd')
  }
  neon(88, 64, 19, 2)
  neon(87, 83, 22, 2)
  neon(89, 72, 16, 2)
  neon(103, 73, 2, 10)
  for (let i = 0; i < 4; i++) neon(96 - i, 66 + i * 4, 2, 5)
  neon(113, 65, 3, 3)
  neon(112, 72, 4, 2)
  neon(115, 73, 2, 9)
  neon(112, 82, 3, 2)
  neon(117, 83, 19, 2)
  neon(120, 63, 2, 3)
  neon(130, 63, 2, 3)
  neon(118, 66, 17, 2)
  neon(125, 68, 2, 2)
  neon(120, 70, 2, 11)
  neon(132, 70, 2, 11)
  for (let j = 70; j <= 81; j += 3) neon(121, j, 12, j === 70 ? 2 : 1)
  neon(141, 65, 19, 2)
  neon(141, 82, 19, 2)
  neon(141, 67, 2, 16)
  neon(158, 67, 2, 16)
  light(124, 74, 22, '#ff487b40', 2.2)
  c.restore()
  // Wall whiteboard, four separate training runs, notes.
  c.save()
  c.translate(0, 13)
  box(398, 60, 109, 78, ink)
  box(400, 62, 105, 74, '#786898')
  box(402, 64, 101, 68, fade(64, 132, '#ada4dd', '#8681b4'))
  box(405, 134, 95, 1, '#b4c1ee')
  box(427, 132, 12, 2, ink)
  box(440, 132, 8, 2, '#aa416e')
  for (let i = 0; i < 5; i++) box(411, 88 + i * 8, 64, 1, '#747ab5')
  for (let i = 0; i < 9; i++) box(411 + i * 8, 80, 1, 41, '#747ab5')
  box(410, 79, 1, 43, edge)
  box(410, 121, 66, 1, edge)
  const letters = ['100100100100111', '111101101101111', '111100111001111', '111100111001111']
  letters.forEach((s, k) =>
    [...s].forEach((n, i) => {
      if (n === '1') box(410 + k * 8 + (i % 3) * 2, 68 + Math.floor(i / 3) * 2, 2, 2, edge)
    }),
  )
  for (let i = 0; i < 3; i++)
    for (let j = 0; j < 61; j++) {
      const yy = 114 - i * 5 - (31 - i * 6) * Math.exp(-j / (8 + i * 5))
      box(412 + j, yy + rnd(3), 1, 2, ['#b72a57', '#21569e', '#5a3e95'][i])
    }
  for (let i = 0; i < 5; i++) {
    const x = i === 4 ? 474 : 483 + rnd(6),
      y = i === 4 ? 72 : 70 + i * 15
    box(x + 1, y + 1, 10, 11, '#504376')
    box(x, y, 10, 11, ['#f982ad', '#ffc683', '#fbd590', '#80c7eb', '#96e1d4'][i])
    box(x + 2, y + 3, 7, 1, '#61356881')
    box(x + 2, y + 6, 4, 1, '#61356881')
  }
  c.restore()
  // Workspace cabinets.
  box(0, 162, 512, 35, fade(162, 197, '#0b0a1f', '#2c2244', '#121124'))
  for (let i = 0; i < 8; i++) {
    const x = 87 + rnd(330),
      a = 25 + rnd(45)
    for (let j = 0; j < a; j++) box(x + j, 164 + Math.sin((j / a) * Math.PI) * (10 + i), 1, 2, ink)
  }
  for (const x of [64, 113, 376, 450]) {
    box(x, 163, 46, 36, ink)
    box(x + 1, 166, 42, 31, '#332243')
    for (let j = 0; j < 3; j++) {
      box(x + 2, 167 + j * 10, 40, 9, '#231e3b')
      box(x + 3, 167 + j * 10, 38, 1, '#4b3254')
      box(x + 17, 169 + j * 10, 11, 2, ink)
    }
  }
  for (const x of [165, 221, 303, 369]) box(x, 164, 5, 34, ink)
  box(53, 158, 459, 9, ink)
  box(53, 158, 459, 5, '#734361')
  box(53, 158, 459, 1, '#f09886')
  box(68, 162, 416, 1, '#372343')
  // Rack.
  box(0, 64, 61, 138, ink)
  box(0, 66, 59, 132, '#352952')
  box(0, 67, 58, 2, '#54497c')
  for (let j = 0; j < 14; j++) {
    const y = j * 9 + 71
    box(1, y, 51, 8, ink)
    box(3, y + 1, 46, 1, '#48406a')
    for (let k = 0; k < 10; k++)
      box(6 + k * 4, y + 4, 2, 1, rnd(4) ? '#373758' : rnd(3) ? '#29b1c8' : '#e7508c')
    box(41, y + 4, 7, 2, j % 3 === 0 ? '#925788' : '#252341')
  }
  box(55, 73, 1, 119, '#fe529173')
  light(35, 108, 48, '#009bd328')
  // Monitors and live code.
  for (const [x, w, y] of [
    [197, 58, 115],
    [256, 53, 117],
    [385, 40, 126],
  ]) {
    box(x + w / 2 - 2, 147, 5, 11, '#382640')
    box(x + w / 2 - 8, 156, 17, 2, ink)
    box(x, y, w, 152 - y, ink)
    box(x + 2, y + 2, w - 4, 147 - y, fade(y, 147, '#161b43', '#163967'))
    box(x + 2, y + 2, w - 4, 3, '#47508e')
    box(x + 3, y + 3, 2, 1, pink)
    box(x + 6, y + 3, 2, 1, amber)
    box(x + w - 6, 150, 2, 1, sky)
    if (x === 256) {
      for (let i = 0; i < 40; i++) {
        const h = Math.floor(5 + Math.sin(i / 4) * 4) + rnd(4)
        box(x + 7 + i, 144 - h, 1, h, i % 3 === 0 ? '#4676bb' : '#40549c')
        box(x + 7 + i, 132 + Math.sin(i / 4) * 4 + rnd(2), 1, 2, '#ff77bf')
      }
    } else {
      for (let j = y + 7; j <= 146; j += 2) {
        let k = x + 5 + rnd(5)
        for (let i = 0; i < 5; i++) {
          const n = 2 + rnd(7)
          if (k + n < x + w - 3) box(k, j, n, 1, [sky, '#4b8fca', '#dc60ab', '#6f8ae8', amber][rnd(5)])
          k += n + 1
        }
      }
    }
    light(x + w / 2, 143, 30, '#2fa5ff38', 1.5)
  }
  // Articulated lamp, desk clutter, warm light.
  line(151, 155, 141, 132, ink, 3)
  line(141, 132, 161, 118, ink, 3)
  line(162, 118, 168, 122, ink, 3)
  box(145, 156, 16, 2, ink)
  circle(142, 133, 3, '#462348')
  circle(169, 125, 6, '#e95f57')
  box(160, 126, 18, 3, '#dd5351')
  box(161, 129, 16, 2, '#ffefaf')
  for (let i = 0; i < 27; i++) box(162 - i * 0.58, 131 + i, 14 + i * 1.16, 1, '#ffb54441')
  light(169, 143, 39, '#ff963f9d')
  for (const x of [93, 355, 481]) {
    for (let j = 0; j < 4; j++) {
      const u = x + rnd(4),
        y = 154 - j * 4
      box(u, y, 21, 4, ink)
      box(u + 1, y, 19, 3, ['#a14563', '#6b74be', '#ac845a', '#654f9d'][j])
      box(u + 3, y + 1, 8, 1, '#c0afe2')
    }
  }
  for (const x of [186, 314, 433]) {
    box(x - 4, 149, 9, 10, ink)
    box(x - 3, 149, 7, 9, '#e5b29d')
    box(x - 3, 152, 7, 4, '#9f4252')
    box(x - 4, 148, 9, 2, '#3f2648')
    box(x - 3, 147, 7, 1, '#734764')
    box(x, 153, 2, 2, '#ffcba2')
  }
  box(216, 156, 41, 2, ink)
  box(216, 155, 41, 1, '#4671a4')
  box(262, 156, 6, 2, ink)
  for (const x of [76, 462]) {
    for (let i = 0; i < 17; i++) {
      const u = x + rnd(29) - 14,
        y = 118 + rnd(27)
      line(x, 150, u, y, '#122433', 2)
      for (let j = 0; j < 7; j++)
        box(u + (j * (u - x)) / 15, y - j, 4 - Math.abs(3 - j), 2, ['#27506a', '#19635e', '#48a084'][i % 3])
    }
    box(x - 8, 145, 16, 13, '#703850')
    box(x - 10, 144, 20, 3, '#d07172')
    box(x - 7, 147, 3, 10, '#ae5a68')
  }
  // A sleeping ginger cat.
  circle(132, 153, 7, '#c47250')
  box(120, 151, 18, 7, '#cc795b')
  box(139, 155, 5, 3, '#f7aa67')
  box(117, 149, 11, 9, '#f3a566')
  box(117, 146, 3, 4, '#f3a566')
  box(125, 146, 3, 4, '#f3a566')
  box(118, 153, 3, 1, ink)
  box(124, 153, 3, 1, ink)
  box(120, 156, 5, 2, '#ffe5a0')
  box(130, 146, 2, 3, '#834156')
  box(134, 147, 2, 3, '#834156')
  box(130, 156, 12, 2, '#eba05a')
  // Swivel chair.
  box(332, 165, 5, 29, ink)
  box(318, 191, 33, 3, ink)
  for (const x of [320, 334, 349]) circle(x, 195, 3, ink)
  box(317, 172, 37, 5, ink)
  box(321, 143, 29, 28, ink)
  box(324, 140, 23, 7, ink)
  box(324, 144, 23, 23, '#2c2243')
  box(325, 142, 21, 2, '#47315c')
  box(321, 144, 1, 22, '#5661ab')
  box(317, 163, 3, 11, ink)
  box(350, 163, 3, 11, ink)
  box(328, 148, 13, 2, '#432e5b')
  box(327, 171, 16, 1, '#412f52')
  // Vignette for clear silhouettes.
  box(0, 0, 512, 288, fade(0, 288, '#0c0427af', '#09072b00', '#0a062322', '#07062547'))
}
// Global AGI Summit — broadcast ring, spectator stands and a live LED scoreboard.
function summit(c: C, anim: C, teams = false): StageLoop {
  const side = (s: number) => (teams ? (s < 0 ? '蓝' : '红') : s < 0 ? '1P' : '2P')
  const { rect, line, poly, oval, grad, glow, text, rnd } = tools(c, 2026)
  const bg = '#100d28',
    steel = '#332754',
    lavender = '#8972aa',
    pink = '#ff55ac',
    blue = '#2aefff'
  const beams: { x: number; y: number; cyan: boolean }[] = []
  const fans: { x: number; y: number; col: string; up: number; dir: number; ink: string }[] = []
  const cheer = [
    '又503了！',
    '号又被封了',
    '快退钱！',
    '实锤蒸馏！',
    '别画饼了',
    '接DeepSeek',
    '老黄血亏！',
    '高管全跑了',
    '明年砍项目',
    '国模一哥？',
  ]
  const sign = [side(-1), 'AGI', side(1), 'GPU']
  const led = ['#ffffff', '#ffe1a6', '#ff7ab8', '#20eeff', '#ae8bff']
  rect(grad(0, 0, 0, 193, '#070c25', '#281754', '#604592', '#fc6398'), 0, 0, 512, 198)
  glow('#8770ff70', 256, 98, 180, 115)
  for (let i = 0; i < 460; i++) {
    const x = rnd() * 512,
      y = rnd() * 155
    rect(i % 5 === 0 ? '#ffdbffa0' : '#a780fe80', x, y, 1, 1)
  }
  // Bowl-shaped rigging high above the audience
  for (let i = -9; i <= 9; i++) {
    line(bg, 256 + i * 34, 0, 256 + i * 22, 90, 8)
    line(steel, 257 + i * 34, 0, 257 + i * 22, 90, 4)
    line('#553e75', 260 + i * 34, 0, 260 + i * 22, 90)
  }
  const curve = (x: number) => Math.round(1 - ((x - 256) / 256) ** 2 * 40)
  for (const y of [29, 60, 85, 108]) {
    for (let x = 0; x < 512; x++) {
      const z = y + curve(x)
      rect(bg, x, z - 12, 1, 3)
      rect(bg, x, z, 1, 4)
      rect(lavender, x, z + 3, 1, 1)
      if (x % 17 === 0) {
        line(bg, x, z, x + 8, y - 10 + curve(x + 8), 2)
        line(steel, x + 8, y - 10 + curve(x + 8), x + 17, y + curve(x + 17), 2)
      }
      if (y === 85 && x % 37 === 6) {
        beams.push({ x, y: z + 4, cyan: x < 256 })
        rect(bg, x - 7, z + 4, 15, 8)
        rect('#423469', x - 5, z + 4, 11, 5)
        rect(lavender, x - 4, z + 10, 8, 2)
      }
    }
  }
  for (let x = 0; x < 512; x += 7) {
    const y = 62 + curve(x)
    rect('#502b66', x, y, 5, 5)
    rect('#ffbcef', x + 1, y + 1, 3, 2)
    glow('#fa74ff6e', x + 2, y + 2, 9)
  }

  // Two upper decks, articulated front-row crowd with lit wristbands
  for (let deck = 0; deck < 3; deck++) {
    const base = [123, 154, 180][deck]
    for (let x = 0; x < 512; x++) {
      const dz = curve(x) * [1, 0.71, 0.35][deck]
      rect(grad(0, base - 27, 0, base, '#37205f', '#101331'), x, base + dz - 16, 1, 45)
      rect('#434281', x, base + dz - 17, 1, 1)
      if (deck < 2) {
        rect(bg, x, base + dz + 4, 1, 9)
        const hue = x < 256 ? '#47deff' : '#ff52a6'
        rect(hue, x, base + dz + 5, 1, 2)
        rect(hue, x, base + dz + 10, 1, 1)
      }
    }
    for (let row = 0; row < 3; row++) {
      for (let x = 0; x < 512; x += 2 + Math.floor(rnd() * 3)) {
        const y = base + curve(x) * [1, 0.71, 0.35][deck] - 16 + row * 5 + rnd() * 3
        const ink = deck < 2 ? '#191535' : bg
        rect(ink, x, y, 3 + deck, 5)
        rect(ink, x + 1, y - 2, 2 + deck, 3)
        if (rnd() < 0.57) {
          const light = led[Math.floor(rnd() * led.length)]
          rect(light, x + 1, y - 2, 1, 1)
          if (deck < 2) rect(light, x - 1, y + 1, 1, 2)
          if (rnd() < 0.13) glow(light + '65', x + 1, y - 2, 6, 4)
        }
      }
    }
    if (deck < 2)
      for (let x = 0; x < 512; x += 8) {
        const y = base + curve(x) * [1, 0.71][deck] + 8
        line('#8e73ad', x, y, x + 4, y - 1)
      }
  }
  for (let x = 0; x < 512; x += 7 + Math.floor(rnd() * 5)) {
    const y = 179 + rnd() * 6
    const k = rnd() > 0.5 ? '#1a1034' : '#130d2b'
    fans.push({
      x,
      y,
      col: led[Math.floor(rnd() * led.length)],
      up: rnd() * 7,
      dir: rnd() > 0.5 ? 1 : -1,
      ink: k,
    })
  }
  for (const [k, x] of [48, 104, 464, 408].entries()) {
    const y = 164 - Math.round(rnd() * 6)
    rect(bg, x, y, 2, 24)
    rect(bg, x - 13, y - 2, 28, 16)
    rect(k < 2 ? '#2153a7' : '#9b3757', x - 12, y - 1, 26, 14)
    text(sign[k], '#fff6c2', x, y + 10, 11)
  }

  // Cantilevered speaker stacks and illuminated trusses on both sides
  for (const s of [-1, 1]) {
    c.save()
    if (s === 1) {
      c.translate(512, 0)
      c.scale(-1, 1)
    }
    const neon = s === -1 ? blue : pink
    for (const x of [11, 116]) {
      rect(bg, x - 5, 0, 4, 144)
      rect(bg, x + 4, 0, 4, 144)
      rect('#605285', x - 3, 0, 1, 144)
      rect('#605285', x + 7, 0, 1, 144)
      for (let j = 0; j < 140; j += 9) {
        line('#251b47', x - 2, j, x + 5, j + 9, 2)
        line('#5a4177', x - 2, j + 9, x + 5, j, 2)
      }
      rect(neon, x + 8, 70, 1, 54)
    }
    for (const [x, y, siz] of [
      [4, 92, 22],
      [101, 66, 18],
    ]) {
      for (let j = 0; j < 3; j++) {
        const Y = y + j * (siz + 1),
          r = siz >> 1
        rect(bg, x, Y, siz, siz)
        rect('#4f4265', x, Y, siz, 1)
        rect('#443a64', x + siz - 1, Y, 2, siz)
        oval('#473965', x + r, Y + r, r - 3)
        oval(bg, x + r, Y + r, r - 5)
        oval('#342f62', x + r, Y + r, 3)
        rect(neon, x + 1, Y + 2, 2, 1)
      }
    }
    glow(neon + '66', 19, 108, 40, 78)
    c.restore()
  }

  // Main screen and stacked beveled frame
  c.save()
  c.translate(0, 22)
  for (const [p, l, u, r, b] of [
    [bg, 124, 42, 388, 144],
    ['#665888', 126, 43, 386, 142],
    ['#211535', 129, 45, 383, 140],
    ['#43305c', 130, 47, 382, 138],
    [bg, 134, 49, 378, 137],
  ] as const) {
    poly(p, l, u + 10, l + 10, u, r - 10, u, r, u + 10, r, b - 11, r - 12, b, l + 12, b, l, b - 10)
  }
  for (const s of [-1, 1]) {
    c.save()
    if (s === 1) {
      c.translate(512, 0)
      c.scale(-1, 1)
    }
    const neon = s < 0 ? blue : pink
    rect(neon, 127, 57, 2, 62)
    line(neon, 127, 120, 140, 134, 2)
    line(neon, 128, 56, 137, 47, 2)
    for (let y = 63; y <= 113; y += 6) rect('#766699', 131, y, 2, 3)
    for (let x = 148; x < 231; x += 7) rect(neon, x, 45, 4, 2)
    glow(neon + '66', 128, 85, 13, 55)
    // Split-screen starbursts on the LED wall
    c.beginPath()
    c.rect(138, 53, 118, 68)
    c.clip()
    rect(
      grad(
        137,
        54,
        250,
        96,
        ...(s < 0 ? ['#091853', '#1460c5', '#502d90'] : ['#49113e', '#cf365e', '#67206b']),
      ),
      138,
      53,
      122,
      68,
    )
    for (let i = 0; i < 18; i++) {
      const z = 25 + i * 7
      poly(neon + '35', 254, 86, 138, z, 138, z + 2 + rnd() * 4)
    }
    for (let i = 0; i < 100; i++) {
      const x = 139 + rnd() * 100,
        y = 53 + rnd() * 66
      rect(neon + '88', x, y, 1 + rnd() * 12, 1)
    }
    for (let j = 0; j < 3; j++) {
      const x = 151 + j * 12
      poly(neon + '8a', x, 70, x + 7, 70, x, 79, x + 7, 88, x, 88, x - 7, 79)
    }
    c.restore()
    const x = s < 0 ? 207 : 305
    text(side(s), bg, x + 1, 93, 29)
    text(side(s), '#fefdf6', x, 91, 29)
  }
  poly('#170f35', 235, 53, 282, 53, 267, 121, 220, 121)
  line('#ffb538', 237, 53, 221, 121, 2)
  line('#f4b7ff', 283, 53, 267, 121, 2)
  glow('#fc834e85', 254, 85, 40)
  c.save()
  c.transform(1, 0, -0.18, 1, 15, 0)
  text('VS', bg, 258, 98, 31)
  text('VS', '#fc7c37', 256, 96, 31)
  text('VS', '#fff1a4', 256, 94, 31)
  c.restore()
  rect('#120d24', 141, 121, 230, 14)
  for (let y = 54; y < 121; y += 2) rect('#06082a2e', 138, y, 236, 1)
  for (let x = 139; x < 374; x += 3) rect('#1709371e', x, 53, 1, 68)
  // Overhead championship crown
  poly('#12122d', 183, 38, 329, 38, 318, 59, 194, 59)
  poly('#ed9c42', 187, 39, 325, 39, 316, 56, 196, 56)
  poly('#30204a', 190, 40, 322, 40, 315, 54, 197, 54)
  text('AGI  SUMMIT', '#fff2b2', 256, 51, 13)
  for (const x of [207, 305])
    poly('#ffbc48', x, 42, x + 2, 46, x + 6, 47, x + 2, 48, x, 52, x - 2, 48, x - 6, 47, x - 2, 46)
  c.restore()
  // Haze and low horizon lights
  glow('#cc70ff4a', 256, 166, 217, 49)
  const a = tools(anim)
  const flashes = Array.from({ length: 23 }, () => [rnd() * 496 + 7, rnd() * 33 + 145, rnd() * 130])
  const confetti = Array.from({ length: 60 }, () => [rnd() * 512, rnd() * 200, rnd() * 1.2 + 0.3])
  return (tick, p1, p2, combo) => {
    const t = tick / 60
    for (const b of beams) {
      if (b.x > 125 && b.x < 387) continue
      const x = b.x + 65 * Math.sin(t * 0.67 + b.x * 0.012) + (b.cyan ? 52 : -52)
      const color = b.cyan ? '#81deff' : '#ff9cea'
      a.poly(color + '20', b.x - 3, b.y + 5, b.x + 3, b.y + 5, x + 19, 191, x - 19, 191)
      a.poly(color + '22', b.x - 1, b.y + 5, b.x + 1, b.y + 5, x + 7, 191, x - 7, 191)
      a.glow(color + 'ba', b.x, b.y + 5, 24, 23)
      a.spark(b.x, b.y + 5, 4)
      a.glow(color + '50', x, 199, 34, 12)
    }
    for (const { x, y, col, up, dir, ink } of fans) {
      const dx = dir * (6 + Math.sin(t * 5 + up) * 2),
        dy = 4 + Math.cos(t * 4 + up) * 4
      const h = Math.round(y + Math.sin(t * 4 + up) * 1.5)
      const rim = x < 256 ? '#598deb' : '#df5798'
      a.line(ink, x + 2 * dir, h + 6, x + dx, h - dy, 2)
      a.line(col, x + dx, h - dy - 1, x + dx * 1.2, h - dy - 4, 1)
      a.oval(ink, x, h, 3, 4)
      a.rect(ink, x - 2, h + 2, 5, 4)
      a.rect(ink, x - 4, h + 5, 9, 191 - h - 5)
      a.line(rim, x - 2, h - 3, x + 1, h - 4)
      a.rect(rim, x - 4, h + 5, 2, 1)
    }
    for (const [x, y, off] of flashes) {
      if ((tick + off * 7) % 125 < 5) {
        a.glow('#fcefff96', x, y, 17)
        a.spark(x, y, 5)
      }
    }
    anim.save()
    anim.translate(0, 22)
    // Real-time bars use the same normalized HP data as the game HUD.
    for (let i = 0; i < 2; i++) {
      const v = Math.max(0, Math.min(1, i === 0 ? p1 : p2)),
        x = i === 0 ? 145 : 367,
        d = i === 0 ? 1 : -1
      const hue = v < 0.25 ? '#ff7057' : i === 0 ? '#63f9ff' : '#ffaa90'
      a.rect(bg, x, 100, d * 79, 10)
      a.rect(hue, x + 2 * d, 102, d * Math.ceil(v * 75), 6)
      a.rect('#fff9d8', x + 2 * d, 102, d * Math.ceil(v * 75), 1)
      for (let j = 1; j <= 14; j++) a.rect('#0e10395e', x + (j * 5 + 2) * d, 102, d, 6)
      a.text(Math.ceil(v * 100) + '%', hue, x + d * 39, 118, 9)
    }
    anim.save()
    anim.beginPath()
    anim.rect(142, 122, 229, 12)
    anim.clip()
    const left = Math.max(p1, 0),
      right = Math.max(p2, 0)
    cheer[0] =
      left === 0 || right === 0
        ? 'K.O. !'
        : left === 1 && right === 1
          ? '发布会画饼'
          : left < 0.25 || right < 0.25
            ? '丝血反杀？'
            : '纯纯降维打'
    cheer[3] = combo > 1 ? combo + ' 连击！' : '不服跑分！'
    cheer[5] = Math.abs(left - right) < 0.1 ? '刷榜打平！' : side(left > right ? -1 : 1) + ' 登顶！'
    cheer[8] = combo > 3 ? '血压200！' : '多谢馈赠！'
    for (let i = 0; i < cheer.length; i++) {
      const x = 402 - ((i * 79 + tick * 0.53) % (cheer.length * 79))
      if (x < 90) continue
      a.text(cheer[i], led[i % led.length], x, 131, 9)
    }
    anim.restore()
    a.rect('#fee3fc12', 138, 55 + ((tick * 0.26) % 65), 236, 2)
    if (combo > 1) {
      a.rect('#1a1033', 223, 137, 66, 14)
      a.text(combo + ' HITS !', '#ffe976', 256, 148, 11)
    }
    anim.restore()
    for (const [i, [x, y, k]] of confetti.entries()) {
      const u = x + Math.cos(t * k + x) * 11,
        v = (y + k * t * 17) % 188
      if (u > 124 && u < 388 && v > 58 && v < 168) continue
      a.rect(led[i % 5], u, v, 1 + Math.cos(t * 6 + k) * 1.2, 2)
    }
  }
}
// All three courts share the same playable surface in the 512 × 288 grid.
// The back and front bevels sit just beyond playable foot y=181.6–252.
// Their midpoint is a useful depth reference when lining up a projectile.
const back = 174,
  middle = 217,
  front = 260

function deck(c: C, id: number) {
  const { rect, poly, grad, line, oval, glow, rnd } = tools(c, 353 + id)
  const rack = id === 0,
    lab = id === 1,
    ring = id === 2
  const dark = rack ? '#071729' : lab ? '#161127' : '#150f2c'
  const edge = rack ? '#3c8490' : lab ? '#936d90' : '#ac86d0'
  const stripe = rack ? '#ce9850' : lab ? '#c4a2b7' : '#efbb7c'
  const tint = (x: number) =>
    rack ? '#3bffe3' : lab ? (x < 256 ? '#ff6490' : '#94c6ff') : x < 256 ? '#47e6ff' : '#ff55ac'

  // A low barrier separates the playfield from desks, racks or spectators.
  rect(grad(0, back - 30, 0, back, '#07052000', '#07052251'), 0, back - 30, 512, 30)
  rect(dark, 0, back - 3, 512, 3)
  rect(edge, 0, back - 3, 512, 1)
  rect(
    rack
      ? grad(0, back, 0, front, '#22546b', '#1c4860', '#183d56', '#102b46', '#0b1f36')
      : lab
        ? grad(0, back, 0, front, '#221933', '#493456', '#49304c', '#343152', '#241c38')
        : grad(0, back, 0, front, '#332457', '#41316b', '#49326b', '#34234f', '#221b41'),
    0,
    back,
    512,
    front - back,
  )
  const depthX = (step: number, y: number) => 256 + step * (46 + (y - back) * 0.47)
  const rows = [back, 186, 200, middle, 237, front]
  for (let j = 0; j < rows.length - 1; j++) {
    for (let i = -6; i < 6; i++) {
      const a = rows[j],
        b = rows[j + 1]
      poly(
        rnd() < 0.5 ? '#0809270d' : '#c8eaff07',
        depthX(i, a),
        a,
        depthX(i + 1, a),
        a,
        depthX(i + 1, b),
        b,
        depthX(i, b),
        b,
      )
    }
  }
  if (ring) {
    // Deep sapphire and plum canvas halves, inset rings and a stamped star.
    rect(
      grad(0, 0, 512, 0, '#236fbfa0', '#2674bf4a', '#251b5a14', '#ce275852', '#bd255777'),
      0,
      back,
      512,
      front - back,
    )
    oval('#1e143da9', 256, middle, 220, 40)
    oval('#d8a56a', 256, middle, 220, 40, 1)
    oval('#81658f', 256, middle, 213, 38, 1)
    oval(grad(65, middle, 446, middle, '#254173', '#3e356e', '#4d3468', '#60284a'), 256, middle, 205, 36)
    for (let j = 0; j < 32; j++) {
      const a = (j * Math.PI) / 16
      const X = (x: number) => 256 + x * Math.cos(a),
        Y = (y: number) => middle + y * Math.sin(a)
      line('#291e51', X(142), Y(25), X(206), Y(36))
      line(j % 2 ? '#715889' : '#af8c83', X(j % 2 ? 195 : 183), Y(j % 2 ? 34 : 32), X(205), Y(36))
    }
    oval('#91749f', 256, middle, 140, 25, 1)
    oval('#574274', 256, middle, 129, 23, 1)
    oval('#241c47', 256, middle, 106, 19)
    oval('#c4976e', 256, middle, 103, 18, 1)
    oval('#463161', 256, middle, 94, 16)
    for (const lift of [0, 2]) {
      const z = middle - lift
      poly(
        lift ? '#b18a73' : '#68405c',
        185,
        z,
        238,
        z - 3,
        266,
        z - 12,
        275,
        z - 3,
        326,
        z,
        272,
        z + 3,
        246,
        z + 12,
        237,
        z + 3,
      )
      poly(lift ? '#d5ac7e' : '#59355c', 185, z, 238, z - 3, 266, z - 12, 256, z)
      poly(lift ? '#78536e' : '#452e5c', 326, z, 272, z + 3, 246, z + 12, 256, z)
    }
  } else {
    // Metal plates and polished tiles use the same vanishing point.
    for (let i = -6; i <= 6; i++) {
      line(dark + '9e', depthX(i, back), back, depthX(i, front), front)
      line(edge + '77', depthX(i, back) + 1, back, depthX(i, front) + 1, front)
    }
    for (const y of rows.slice(1, -1)) {
      rect(dark + 'ad', 0, y, 512, 1)
      rect(edge + '66', 0, y + 1, 512, 1)
      if (rack)
        for (let i = -5; i <= 5; i++) {
          const x = depthX(i + 0.5, y)
          rect('#091c33', x - 7, y - 1, 14, 3)
          rect('#33718b', x - 5, y, 10, 1)
          for (const dx of [-4, 4]) rect('#4e8e9c', x + dx, y, 1, 1)
        }
    }
    if (rack) {
      // The spars around the inspection pits carry amber anti-slip treads.
      for (const d of [-1, 1]) {
        const X = (y: number, i = 0) => 256 + d * (176 + (y - back) * 0.8 + i * (1 + (y - back) * 0.005))
        poly('#071b31', X(back), back, X(back, 24), back, X(front, 24), front, X(front), front)
        for (const dx of [0, 24]) line('#2d6981', X(back, dx), back, X(front, dx), front)
        for (let i = 0; i < 11; i++) {
          const y = back + 3 + i * 5 + i * i * 0.24,
            h = 3 + i * 0.16
          poly('#ac7948', X(y, 4), y, X(y, 18), y, X(y + h, 20), y + h, X(y + h, 6), y + h)
        }
        for (let i = 0; i < 4; i++) {
          const x = 256 + d * (82 + i * 11)
          poly('#5492a6', x, middle + 2, x + d * 5, middle - 2, x + d * 9, middle - 2, x + d * 4, middle + 2)
        }
      }
      // Chip and bus symbol inlaid into the central floor plate.
      for (const d of [-1, 1]) {
        for (const v of [-1, 1]) {
          for (let j = 0; j < 4; j++) rect('#327087', 256 + d * (7 + 10 * j), middle + v * 9, d * 5, v * 2)
          for (let j = 0; j < 3; j++) rect('#327087', 256 + d * 47, middle + v * (1 + 2 * j), d * 10, 1)
        }
      }
      rect('#398391', 209, middle - 8, 95, 17)
      rect('#113451', 212, middle - 7, 89, 15)
      rect('#235365', 217, middle - 5, 79, 11)
      // Four mirrored die clusters flank the chip's cooling channels.
      for (const d of [-1, 1]) {
        for (let j = 0; j < 4; j++) {
          const x = 256 + d * (5 + j * 8)
          rect('#408197', x, middle - 4, d * 6, 4)
          rect('#356e83', x, middle + 1, d * 6, 4)
          rect('#4f95a0', x, middle - 4, d * 6, 1)
          rect('#458796', x, middle + 1, d * 6, 1)
        }
      }
      rect('#6bacb4', 255, middle - 4, 3, 9)
    } else {
      // A taped-off training square doubles as the moonlit lab's test area.
      for (const d of [-1, 1]) {
        for (const v of [-1, 1]) {
          const y = v < 0 ? 181 : 252
          const x = 256 + d * (v < 0 ? 160 : 217)
          rect('#c6a0ab99', x, y, -d * 29, 1)
          line('#c6a0ab99', x, y, x - d * v * 6, y - v * 8, 2)
          rect('#c6a0ab55', x - d * 33, y, -d * 10, 1)
        }
        for (let i = 0; i < 10; i++) rect('#cfafbe64', 256 + d * (95 + i * 11), middle, d * 6, 1)
      }
      // The circular calibration grid mirrors the moon outside.
      oval('#252048aa', 256, middle, 82, 16)
      oval('#b0a2dc83', 256, middle, 82, 16, 1)
      oval('#7a669195', 256, middle, 72, 14, 1)
      oval('#c18da27f', 255, middle, 40, 10)
      oval('#322340', 268, middle - 2, 37, 8)
      poly(
        '#d8acc1a1',
        267,
        middle - 6,
        273,
        middle - 3,
        295,
        middle - 2,
        275,
        middle,
        271,
        middle + 5,
        266,
        middle,
        249,
        middle - 1,
        264,
        middle - 3,
      )
    }
  }
  // Soft reflections are baked once. Their stretched glints run away
  // from the vanishing point and break up again near the front lip.
  c.save()
  c.beginPath()
  c.rect(0, back, 512, front - back)
  c.clip()
  const lamps = rack ? [13, 112, 256, 400, 499] : lab ? [35, 119, 175, 280, 450] : [12, 109, 186, 326, 403, 500]
  for (const [i, x] of lamps.entries()) {
    const hue = lab ? ['#23bdec', '#ff2469', '#ff872b', '#4698ff', '#9166ff'][i] : tint(x)
    glow(hue + (lab ? '4e' : '3a'), x, back + 9, lab ? 80 : 48, 66)
    for (let k = 0; k < 64; k++) {
      const y = rnd() ** 1.9 * 74
      rect(
        hue + (lab ? '24' : '19'),
        x + ((x - 256) * y) / 368 + rnd() * 44 - rnd() * 44,
        back + y,
        3 + rnd() * 15,
        1,
      )
    }
  }
  for (let i = 0; i < 214; i++)
    rect(i % 3 ? '#17123011' : '#d7fbff0e', rnd() * 512, back + rnd() * 86, 3 + rnd() * 19, 1)
  rect(
    grad(0, back, 0, front, dark + '6b', dark + '00', dark + '00', dark + '15', dark + '60'),
    0,
    back,
    512,
    front - back,
  )
  c.restore()
  // Inlaid border marks readable at the upper, middle and lower foot rows.
  for (const side of [-1, 1]) {
    const X = (n: number) => (side < 0 ? n : 512 - n)
    const hue = tint(X(0))
    if (lab) {
      for (const x of [6, 92, 185]) {
        rect(hue + '80', X(x), back - 2, -side * 48, 1)
      }
    } else {
      const n = rack ? 4 : 8
      for (let j = 0; j < n; j++) {
        const x = X((j * 256) / n + 128 / n)
        const w = rack ? 20 : 13
        rect(dark, x - w - 2, back - 6, 2 * w + 4, 6)
        rect(edge, x - w - 1, back - 6, 2 * w + 2, 1)
        rect(hue, x - w, back - 4, 2 * w, 2)
        rect('#efffff', x - w + 3, back - 4, 2 * w - 6, 1)
        glow(hue + '35', x, back - 2, 24, 12)
      }
    }
    for (let i = 0; i <= 8; i++) {
      const y = 182 + i * 8.75,
        emphasis = i % 4 === 0
      rect(emphasis ? hue : '#cec9ec77', X(1), y, -side * (emphasis ? 13 : 6), emphasis ? 2 : 1)
      if (emphasis) {
        rect(hue + '70', X(16), y, -side * 4, 1)
        glow(hue + '55', X(3), y, 19, 9)
      }
    }
    // Close side plinths run below all active sprites.
    rect(dark, X(0), front, -256 * side, 28)
    rect(edge, X(0), front, -256 * side, 1)
    rect(hue + 'ad', X(0), front + 1, -256 * side, 1)
    if (lab) {
      // Walnut trim and a row of brass fixings at the front of the lab.
      rect('#563044', X(0), front + 3, -256 * side, 8)
      for (let j = 0; j < 80; j++)
        rect(
          j % 2 ? '#ce735325' : '#29132755',
          X(rnd() * 240),
          front + 3 + rnd() * 7,
          -side * (4 + rnd() * 17),
          1,
        )
      for (let i = 0; i < 4; i++) {
        const x = X(21 + 64 * i)
        rect('#2b1631', x - 6, front + 3, 12, 12)
        rect('#82516a', x - 5, front + 3, 10, 10)
        rect('#d78c72', x - 5, front + 3, 10, 1)
        oval('#392441', x, front + 8, 3)
        rect('#d28e73', x - 1, front + 7, 3, 1)
      }
    } else
      for (let i = 0; i < 4; i++) {
        const x = i * 64
        poly(edge + '42', X(x), front + 4, X(x + 60), front + 4, X(x + 52), front + 13, X(x + 8), front + 13)
        rect(dark, X(x + 6), front + 5, -side * 48, 4)
        rect(hue + '72', X(x + 10), front + 6, -side * 40, 1)
        for (let j = 0; j < 9; j++)
          line(edge + '5a', X(x + 9 + j * 5), front + 17, X(x + 12 + j * 5), front + 14, 2)
      }
    glow(hue + '38', X(40), front + 3, 42, 8)
    for (const x of [2, 236]) {
      poly(stripe + '88', X(x), front - 4, X(x + 13), front - 4, X(x + 16), front - 2, X(x + 3), front - 2)
    }
  }
}

const stages = new Map<number, { bg: C; overlay: C; run: StageLoop }>()
export function drawStage(
  c: CanvasRenderingContext2D,
  id: number,
  tick: number,
  hp1 = 1,
  hp2 = 1,
  combo = 0,
  teams = false,
): void {
  const scene = teams && id === 2 ? 3 : id
  let stage = stages.get(scene)
  if (!stage) {
    const bg = buffer(),
      overlay = buffer()
    // Translate the original scenery instead of squeezing pixels or
    // filtering the LED display. The animated pass shares the same crop.
    const rise = id === 1 ? 26 : id === 2 ? 23 : 22
    bg.save()
    bg.translate(0, -rise)
    overlay.beginPath()
    overlay.rect(0, 0, gridW, back - 3)
    overlay.clip()
    overlay.translate(0, -rise)
    let run: StageLoop
    if (id === 1) {
      lab(bg, 0, false)
      run = (t: number) => lab(overlay, t, true)
    } else {
      run = id === 2 ? summit(bg, overlay, teams) : cluster(bg, overlay)
    }
    bg.restore()
    deck(bg, id)
    stage = { bg, overlay, run }
    stages.set(scene, stage)
  }
  const { bg, overlay, run } = stage
  overlay.clearRect(0, 0, gridW, gridH)
  run(tick, hp1, hp2, combo)
  c.save()
  c.imageSmoothingEnabled = false
  c.drawImage(bg.canvas, 0, 0, 1280, 720)
  c.drawImage(overlay.canvas, 0, 0, 1280, 720)
  c.restore()
}
