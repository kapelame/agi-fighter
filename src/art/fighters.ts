import { samplePose, strikeWeight, type Motion } from './choreography.ts'
import { drawPortrait, sprite, stamp } from './atlas'
import { drawDirectionalCut, drawFootwork } from './directional-fx.ts'
type Ctx = CanvasRenderingContext2D
const skin = [
  ['#984839', '#d57147', '#f79c64', '#ffc68a', '#ffdda6', '#fff4d2'],
  ['#843a36', '#bb5840', '#ea8651', '#ffb16b', '#ffd192', '#ffefc1'],
  ['#753438', '#b65239', '#d97845', '#f5a564', '#ffc380', '#ffe6ab'],
  ['#89403a', '#bc5b41', '#e88853', '#ffb675', '#ffce98', '#fff6d5'],
  ['#934350', '#c75f4e', '#ef885f', '#ffb880', '#ffd7a4', '#fff5da'],
  ['#8f3a38', '#be593e', '#ec7e4b', '#ffae64', '#ffcb84', '#ffeba9'],
  ['#91403f', '#c25a42', '#ec8653', '#ffb76c', '#ffd28c', '#ffefc0'],
  ['#984048', '#ce6550', '#f49063', '#ffba86', '#ffdaa4', '#fff1d6'],
  ['#ac4050', '#da665b', '#ff9380', '#ffc3a2', '#ffdfbc', '#fff6dc'],
  ['#904135', '#c8583c', '#f38a5e', '#ffb47f', '#ffdbb2', '#fff3db'],
  ['#8f3f42', '#c76653', '#ed8b70', '#ffb68a', '#ffdcbb', '#fff6de'],
  ['#8e422f', '#b95c3d', '#e0875d', '#ffad77', '#ffcd9e', '#ffedc9'],
  ['#8e4845', '#bd6751', '#e4886f', '#ffb68a', '#ffdfb0', '#fff0d8'],
]
const coats = [
  ['#182444', '#233971', '#36549a', '#507bc3', '#77afe2', '#beefff'],
  ['#161731', '#1a2450', '#293969', '#415787', '#648bcc', '#9dccff'],
  ['#111734', '#182956', '#273f75', '#3d5d9a', '#517dc2', '#99d0ff'],
  ['#22243a', '#393e59', '#55607e', '#808da9', '#a4b2ca', '#d8e2f1'],
  ['#19142b', '#22203c', '#2e3150', '#464c6c', '#676f96', '#bcbde9'],
  ['#12142a', '#191d31', '#272b40', '#3b4561', '#506986', '#86a8be'],
  ['#121329', '#1c1c39', '#272949', '#3a3a60', '#565475', '#9c9dbd'],
  ['#263865', '#415c99', '#6d95cd', '#99c2ed', '#c7eaff', '#f8ffff'],
  ['#6c3841', '#ae6350', '#d39668', '#fac58b', '#ffe0a9', '#fff4d6'],
  ['#090917', '#151523', '#222333', '#353747', '#565b70', '#69edff'],
  ['#0b0814', '#181625', '#272636', '#3d3f50', '#5a666f', '#69ff9b'],
  ['#151220', '#252232', '#393742', '#575565', '#797785', '#a498ff'],
  ['#42506c', '#7288aa', '#a2bbdc', '#cce0fd', '#eafaff', '#ffffff'],
]
const trousers = [
  ['#141c41', '#202e55', '#244980', '#3565a8', '#5087ca', '#7eb4de'],
  ['#14142e', '#1b2142', '#25305b', '#354172', '#506695', '#a5c4f8'],
  ['#151433', '#1c244c', '#243560', '#364f83', '#4f70b4', '#6da5de'],
  ['#1f213a', '#31334e', '#474d6b', '#68728d', '#9096b5', '#cbd3f6'],
  ['#111223', '#1d182f', '#26233e', '#34334e', '#4e5270', '#929ab6'],
  ['#12132c', '#1c1f38', '#2b2f48', '#3b425b', '#565f7f', '#929bb0'],
  ['#131229', '#1f1b35', '#292642', '#3b3655', '#565172', '#827c9f'],
  ['#141c34', '#1f2943', '#2d3d62', '#475b83', '#667da9', '#97b6d7'],
  ['#1e1629', '#332032', '#492f44', '#674457', '#a46664', '#e2896f'],
  ['#101328', '#182142', '#233360', '#364e83', '#5773a8', '#98b9f5'],
  ['#111a30', '#192752', '#274179', '#3d63a2', '#6a93bf', '#97d4df'],
  ['#3d2d2c', '#655041', '#907158', '#b69976', '#d5ba94', '#fde1b2'],
  ['#090e1c', '#11132b', '#252641', '#393958', '#575e7e', '#7b8eb1'],
]
const hairs = [
  ['#241329', '#402138', '#65303b', '#90473c', '#cb754f', '#f9ad72'],
  ['#1f1125', '#391c2d', '#502437', '#783737', '#a5583d', '#dc8150'],
  ...Array.from({ length: 7 }, () => ['#151328', '#1c1b36', '#2e304c', '#4b5070', '#64749b', '#aac4e8']),
  ['#14111c', '#241d28', '#352b36', '#534048', '#725755', '#9c7768'],
  ['#140c1b', '#201627', '#332738', '#493945', '#74505e', '#976d73'],
  ['#1b1222', '#2b1c27', '#422c35', '#5c4245', '#835a51', '#a67a67'],
  ['#0e1124', '#17172b', '#282b45', '#3a4264', '#64739c', '#99b3df'],
]
hairs[5] = ['#131227', '#1a1930', '#272946', '#434a65', '#687091', '#b1bddd']
hairs[8] = ['#1a1028', '#2b1a33', '#45263e', '#764357', '#a15f5d', '#ecac84']
export const fighterPalettes = coats.map((coat, i) => ({
  coat,
  trousers: trousers[i],
  skin: skin[i],
  hair: hairs[i],
}))

// Atlas order: stance, step, leap, dash, jab, cross, shin kick, roundhouse,
// low block, recoil, cast, victory, second stance, guard, crouch, KO.
const postures = [1, 0.99, 0.79, 0.83, 0.99, 0.95, 0.98, 1, 0.725, 0.98, 0.95, 1.05, 0.994, 0.971, 0.739, 1]
const pivot = [0.5, 0.5, 0.49, 0.42, 0.395, 0.38, 0.295, 0.29, 0.46, 0.57, 0.425, 0.5, 0.5, 0.5, 0.46, 0.5]
const scales = [1, 1, 0.98, 0.99, 1, 1, 0.98, 0.99, 0.98, 1, 0.98, 1, 1]
// Calibrate the new poses against the standing head size. In particular a
// crouch, a diving shoulder and a flying kick do not fill a standing box.
const ratio = [
  [0.943, 0.98, 1, 0.87, 0.98, 0.98, 0.98, 0.98, 1.02, 0.98, 0.87, 0.96],
  [1, 0.98, 1, 0.87, 0.96, 0.96, 0.96, 0.96, 1, 0.99, 1, 1],
  [0.92, 0.99, 1, 0.87, 0.92, 0.94, 0.94, 0.95, 1, 0.85, 1, 0.76],
  [0.94, 0.98, 1, 0.89, 0.98, 0.98, 0.9, 0.96, 1, 0.75, 1, 0.8],
  [0.9, 0.99, 1, 0.88, 0.96, 0.95, 0.98, 0.97, 1, 0.95, 1.02, 0.92],
  [0.95, 0.97, 1, 0.91, 0.98, 0.95, 0.98, 0.99, 1, 0.98, 0.84, 0.86],
  [1, 0.98, 1, 0.9, 0.95, 0.95, 0.95, 0.96, 1.03, 1, 1, 0.96],
  [0.93, 0.99, 1, 0.91, 0.96, 0.93, 0.9, 0.93, 1.02, 1, 0.95, 0.96],
  [1, 0.99, 1, 0.87, 0.97, 0.94, 0.84, 0.95, 1.02, 0.69, 0.69, 0.78],
  [0.97, 0.99, 1, 0.9, 0.98, 0.97, 0.91, 0.97, 1.01, 0.76, 0.8, 1.05],
  [0.98, 0.99, 1, 0.87, 0.97, 0.96, 0.94, 0.99, 1, 0.75, 0.79, 1.05],
  [0.98, 1, 1, 0.88, 0.96, 0.98, 0.94, 0.97, 1, 0.76, 0.88, 1.04],
  [0.99, 1, 1, 0.87, 0.97, 0.96, 0.95, 0.98, 1, 0.73, 0.69, 0.83],
]
// Anchor at the planted leg instead of the bounding box centre.
const base = [0.5, 0.45, 0.5, 0.46, 0.5, 0.46, 0.405, 0.5, 0.39, 0.3, 0.5, 0.43]
const anchor: Record<number, number[]> = {
  22: [0.43, 0.43, 0.42, 0.45, 0.43, 0.42, 0.44, 0.45, 0.39, 0.45, 0.45, 0.42, 0.42],
  25: [0.26, 0.2, 0.3, 0.31, 0.32, 0.24, 0.29, 0.4, 0.35, 0.29, 0.32, 0.3, 0.33],
  26: [0.5, 0.45, 0.43, 0.49, 0.48, 0.48, 0.47, 0.5, 0.56, 0.49, 0.47, 0.49, 0.47],
  27: [0.43, 0.44, 0.44, 0.44, 0.47, 0.43, 0.46, 0.43, 0.4, 0.39, 0.41, 0.42, 0.37],
}

// Match the bent knee from the low guard with the attacking limb. These
// masks follow the trouser seam, in the same 248-unit space as the tracks.
// The outer foot stays planted, without compressing the head or torso.
const lowPunch = [
  [-120, -34, -39, -40, -25, -65, 14, -69, 25, -78, 42, -78, 49, -73, 56, -64, 85, -62, 85, 0, -120, 0],
  [-100, -240, 220, -240, 220, -59, 12, -54, -51, -46, -100, -44],
]
const kneeSlide = [
  [-50, -28, -28, -56, 4, -56, 18, 0, -120, 0, -120, -28],
  [-100, -240, 220, -240, 220, 0, 37, 0, 33, -25, 27, -39, 17, -50, 8, -56, -100, -40],
]
function maskedCel(c: Ctx, mask: number[], cell: HTMLCanvasElement, y: number, h: number, foot: number) {
  c.save()
  c.beginPath()
  for (let i = 0; i < mask.length; i += 2) c.lineTo(mask[i], mask[i + 1])
  c.closePath()
  c.clip()
  stamp(c, cell, 0, y, h, foot)
  c.restore()
}

// The two rushing cels have outstretched arms. For the opposite half
// of the gait pitch the passing and planting torsos about the belt,
// keeping the leg position and the crop's original pixel proportions.
function strideCel(c: Ctx, cell: HTMLCanvasElement, h: number, foot: number, tilt: number) {
  if (!tilt) return stamp(c, cell, 0, 0, h, foot)
  c.save()
  c.beginPath()
  c.moveTo(-120, -62)
  c.lineTo(-38, -62)
  c.lineTo(-22, -78)
  c.lineTo(-12, -112)
  c.lineTo(120, -112)
  c.lineTo(120, 6)
  c.lineTo(-120, 6)
  c.closePath()
  c.clip()
  stamp(c, cell, 0, 0, h, foot)
  c.restore()
  c.translate(-9, -105)
  c.rotate(tilt)
  c.translate(5, 105)
  c.beginPath()
  c.rect(-120, -266, 240, 171)
  c.clip()
  stamp(c, cell, 0, 0, h, foot)
}

// Dust drifts from the previous footprint, including the depth component
// of a diagonal run. Sample the same stride clock as the foot plants.
function tread(c: Ctx, motion: Motion, frame: number, color: string) {
  const keys = motion.held
  const z = Number(!!keys?.has('south')) - Number(!!keys?.has('north'))
  const x = z && !(keys?.has('left') || keys?.has('right')) ? 0 : 1
  const stride = motion.stride ?? frame * 9
  const phase = (stride % 72) / 72
  const step = x && z ? 0.72 : 1
  c.save()
  const alpha = c.globalAlpha
  for (let i = 0; i < 6; i++) {
    const t = (phase + 1 - i * 0.103) % 1
    const travel = t * step * 100
    const dx = -x * (34 + travel) + (z ? (i % 2 ? 1 : -1) * (28 + t * 25) : 0)
    const dy = -5 - z * 0.62 * travel - (6 + 7 * (i % 4)) * (1 - (1 - t) ** 2)
    c.globalAlpha = alpha * 0.88 * (1 - t * t)
    c.fillStyle = i % 3 ? color : '#fffbe0'
    const size = 2 + 2 * Math.round((1 - t) * 2)
    c.fillRect(Math.round(dx), Math.round(dy), size * (x ? 2 : 1), size)
  }
  if (x) {
    for (let i = 0; i < 3; i++) {
      const t = (phase + i / 3) % 1
      c.globalAlpha = alpha * 0.59 * Math.sin(Math.PI * t)
      c.fillStyle = i === 1 ? '#fffde7' : color
      c.fillRect(-Math.round(61 + 68 * t), -116 + i * 16, 31 + i * 11, 3)
    }
  }
  c.restore()
}

export function drawFighter(
  c: Ctx,
  id: number,
  x: number,
  y: number,
  height: number,
  dir: number,
  pose: string,
  frame: number,
  phase = 0.45,
  shift = 0,
  motion?: Motion,
) {
  const { cel: k, dx, dy, tilt } = samplePose(id, pose, frame, phase, motion)
  const cell =
    k < 12
      ? sprite('f' + id, k)
      : k < 16
        ? id >= 10
          ? sprite('e' + id, k - 12)
          : sprite('e' + Math.floor(id / 3), (id % 3) * 4 + k - 12)
        : sprite('m' + id, k - 16)
  const h0 = height * scales[id]
  const h = h0 * (k < 16 ? postures[k] : ratio[id][k - 16])
  const foot = k < 16 ? pivot[k] : (anchor[k]?.[id] ?? base[k - 16])
  c.save()
  c.translate(Math.round(x), Math.round(y))
  c.scale(dir < 0 ? -1 : 1, 1)
  c.imageSmoothingEnabled = false
  // Anticipation, weight transfer and follow-through are timed to the hitbox.
  if (k === 15) {
    const w = Math.round(h0 * 1.09),
      h = Math.round((w * cell.height) / cell.width)
    const mid = Math.max(w * 0.5 + 8, Math.min(1272 - w * 0.5, x + shift)) - shift
    c.drawImage(cell, Math.round((mid - x) * dir - w / 2), -h, w, h)
    c.restore()
    return
  } else if (pose === 'ko') {
    const u = Math.max(0, Math.min(1, (phase - 0.1) / 0.85)),
      a = u * u * (3 - 2 * u) * Math.PI * 0.46
    c.translate(Math.round(0.5 * h * Math.sin(a)), -Math.round(0.43 * h * Math.sin(a)))
    c.rotate(-a)
  } else if (pose === 'idle' && !motion?.landing) {
    // Small shift of weight about the planted foot.
    c.rotate(dx * 0.004)
  } else if (pose === 'jump') {
    c.rotate((phase - 0.5) * 0.19)
  } else if (pose === 'hit' && !motion?.grounded) {
    c.rotate(-Math.min(0.19, frame * 0.018))
  }
  const unit = height / 248
  if (motion?.attack?.pose === pose) c.translate(Math.round(strikeWeight(motion, unit)), 0)
  if (pose === 'walk' && motion?.sprinting) {
    c.scale(unit, unit)
    tread(c, motion, frame, coats[id][5])
    c.translate(Math.round(dx), Math.round(dy))
    strideCel(c, cell, h / unit, foot, tilt)
  } else if (motion?.skill?.technique === 'flipKick' && motion.attack?.pose === pose && tilt) {
    // Rotate about the hips while the engine moves the whole fighter.
    // Mirroring the parent transform also reverses the somersault.
    const hips = Math.round(h * 0.43)
    c.translate(Math.round(dx * unit), Math.round(dy * unit) - hips)
    c.rotate(tilt)
    stamp(c, cell, 0, hips, h, foot)
  } else if (motion?.directional && motion.attack?.pose === pose) {
    c.scale(unit, unit)
    drawFootwork(c, id, motion.directional, motion.moveAge)
    c.save()
    // Rock onto the leading foot on a downward punch. Kicks rotate
    // around the support leg, independent of which way the fighter faces.
    const { direction, key, lowProfile } = motion.directional
    const slide = k === 6 && (direction === 'forward' || (direction === 'south' && key === 'hk'))
    const mask = lowProfile && k === 4 ? lowPunch : slide ? kneeSlide : undefined
    if (mask) {
      c.translate(dx, dy)
      c.rotate(tilt)
      maskedCel(c, mask[0], sprite('f' + id, 8), 0, 248 * postures[8] * scales[id], pivot[8])
      maskedCel(c, mask[1], cell, k === 4 ? 57 : 54, h / unit, foot)
    } else {
      const leg = k === 5 || k === 22 ? 74 : 0
      c.translate(dx + leg, dy)
      c.rotate(tilt)
      stamp(c, cell, -leg, 0, h / unit, foot)
    }
    c.restore()
    // Let the outer stroke reach the hitbox in the wider team view.
    if (unit < 1) c.scale(1 + (1 / unit - 1) * 0.55, 1)
    drawDirectionalCut(c, id, motion.directional, motion.moveAge, dy)
  } else stamp(c, cell, dx * unit, dy * unit, h, foot)
  c.restore()
}

// Downsample each card once so glasses and thin outlines survive at HUD size.
// Mirror the finished thumbnail for the other team, not a second atlas crop.
const faces = new Map<string, HTMLCanvasElement>()
export function drawFace(c: Ctx, id: number, x: number, y: number, size: number, dir = 1) {
  const key = id + '/' + size
  let face = faces.get(key)
  if (!face) {
    face = document.createElement('canvas')
    face.width = face.height = size
    const ctx = face.getContext('2d')!
    ctx.imageSmoothingQuality = 'high'
    drawPortrait(ctx, id, 0, 0, size)
    faces.set(key, face)
  }
  c.save()
  c.translate(Math.round(x + (dir < 0 ? size : 0)), Math.round(y))
  if (dir < 0) c.scale(-1, 1)
  c.drawImage(face, 0, 0)
  c.restore()
}
