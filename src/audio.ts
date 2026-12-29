import { finishAction, finishImpact, finishStamp } from './engine/finish'

// Local arcade sound chip. Render a mono cartridge once per cue, then reuse the
// buffer. Timing here is in seconds and is independent of game hitstop.
const RATE = 24000
const TAU = 2 * Math.PI
type Wave = 'tri' | 'pulse' | 'sine' | 'saw' | 'noise'
const finisher = /^finish\d+$/

function synthesize(ctx: AudioContext, cue: string): AudioBuffer | undefined {
  const mix = new Float32Array((finisher.test(cue) ? 5 : 2) * RATE)
  let end = 0
  let seed = 0x5fab
  const noise = () => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0
    return seed / 2147483648 - 1
  }

  // Exponential pitch sweeps. Noise uses the frequency sweep to change
  // sample-and-hold rate, in the style of a vintage console noise channel.
  function layer(
    wave: Wave,
    at: number,
    span: number,
    from: number,
    to: number,
    gain: number,
    attack = 0.002,
    taper = 2,
  ) {
    const start = Math.round(at * RATE),
      count = Math.round(span * RATE)
    const step = Math.pow(to / from, 1 / count)
    let phase = 0,
      speed = from / RATE,
      n = noise(),
      last = 0
    for (let i = 0; i < count; i++) {
      phase += speed
      speed *= step
      if (phase >= 1) {
        phase--
        n = noise()
      }
      const env = Math.min(1, i / (attack * RATE)) * Math.pow(1 - i / count, taper)
      let v: number
      switch (wave) {
        case 'sine':
          v = Math.sin(phase * TAU)
          break
        case 'pulse':
          v = phase < 0.375 ? 1 : -0.6
          break
        case 'saw':
          v = 2 * phase - 1
          break
        case 'tri':
          v = 1 - 4 * Math.abs(phase - 0.5)
          break
        case 'noise':
          v = n
          break
      }
      // Gentle two-sample low-pass, taking the edge off the wave transitions.
      mix[start + i] += gain * env * (0.58 * v + 0.42 * last)
      last = v
    }
    end = Math.max(end, start + count)
  }
  function echo(delay: number, level: number, repeats: number) {
    const n = Math.round(delay * RATE)
    for (let i = end - 1; i >= 0; i--) {
      for (let j = 1; j <= repeats; j++) mix[i + n * j] += mix[i] * level ** j
    }
    end += n * repeats
  }

  // Render the entire sting as one clip. Rollback only needs to deduplicate
  // the opening hit, and muting the bus also stops the delayed impacts.
  function finish() {
    const action = finishAction / 60
    const impact = finishImpact / 60
    const stamp = finishStamp / 60
    const windup = impact - action
    const at = (fraction: number) => action + fraction * windup
    const frame = (offset: number) => action + offset / 60

    // The first hit pitches down into slow motion. Air rushes back in
    // just before the partner appears, then each cast follows its own arc.
    layer('noise', 0, 0.09, 16000, 3600, 0.38, 0.001)
    layer('sine', 0, 0.28, 176, 40, 0.51)
    layer('tri', 0.08, action - 0.08, 123, 35, 0.25, 0.11, 1.35)
    layer('noise', 0.2, action - 0.2, 270, 8100, 0.31, action - 0.29, 0.34)
    layer('sine', action - 0.48, 0.48, 54, 205, 0.22, 0.38, 0.39)
    layer('noise', action, 0.23, 11200, 420, 0.29)
    layer('tri', action, 0.32, 231, 62, 0.31)
    switch (cue) {
      case 'finish0': // GPT: coins spinning up inside a charged beam
        for (const t of [0.08, 0.29, 0.46, 0.6, 0.71, 0.8, 0.87, 0.92])
          layer('sine', at(t), 0.14, 2740, 2320, 0.11)
        layer('tri', at(0.13), windup * 0.87, 82, 1370, 0.28, windup * 0.57, 0.45)
        layer('pulse', impact, 0.49, 1520, 49, 0.22)
        break
      case 'finish1': // Claude: ratcheting lock, then a heavy rubber seal
        for (const t of [0.11, 0.16, 0.36, 0.41, 0.58, 0.63]) {
          layer('noise', at(t), 0.053, 12000, 750, 0.31)
          layer('tri', at(t), 0.079, 620, 184, 0.19)
        }
        layer('noise', at(0.64), windup * 0.36, 1030, 8900, 0.36, windup * 0.27, 0.45)
        layer('tri', impact + 0.026, 0.225, 274, 43, 0.36)
        break
      case 'finish2': // Gemini: opposing sweeps meet, two starbursts
        layer('sine', action, windup, 255, 1360, 0.2, windup * 0.58, 0.8)
        layer('sine', action, windup, 2080, 614, 0.16, windup * 0.58, 0.8)
        for (const t of [impact - 0.09, impact + 0.11])
          for (const hz of [750, 1573, 2617]) layer('tri', t, 0.35, hz, hz * 1.44, 0.11)
        break
      case 'finish3': // DeepSeek: breaching whale and a broken wave
        layer('sine', action, windup, 67, 293, 0.27, windup * 0.36, 0.8)
        layer('noise', at(0.22), windup * 0.78 + 0.6, 620, 10500, 0.42, windup * 0.78, 0.7)
        for (let i = 0; i < 12; i++)
          layer('sine', impact + 0.046 * i, 0.074, 560 + noise() * 370, 1820, 0.1)
        break
      case 'finish4': // Kimi: successive crescent cuts
        for (const t of [0.14, 0.45, 0.7, 0.87, 1]) {
          layer('noise', at(t) - 0.09, 0.27, 970, 13600, 0.33, 0.09, 1.2)
          layer('tri', at(t), 0.175, 1870, 200, 0.18)
        }
        break
      case 'finish5': // GLM: mouse click, drag, digital crumble
        for (const t of [at(0.14), at(0.2), impact - 0.034]) {
          layer('noise', t, 0.029, 12400, 3270, 0.34)
          layer('pulse', t, 0.028, 940, 481, 0.19)
        }
        layer('pulse', at(0.23), windup * 0.75, 321, 1720, 0.13, windup * 0.32, 0.65)
        for (let i = 0; i < 12; i++)
          layer('noise', impact + i * 0.031, 0.034, 7400 / (i + 1), 240, 0.32)
        break
      case 'finish6': // MiniMax: film sprockets and shutter blades
        for (let t = at(0.09); t < impact - 0.12; t += 0.044)
          layer('noise', t, 0.032, 4100, 1800, 0.24)
        for (const t of [impact - 0.08, impact, impact + 0.12]) {
          layer('noise', t, 0.078, 15600, 730, 0.48)
          layer('tri', t, 0.055, 947, 221, 0.25)
        }
        break
      case 'finish7': // Hunyuan: spreading ice fractures, falling shards
        for (let i = 0; i < 34; i++) {
          const t = at(0.08) + i * 0.053 + noise() * 0.017
          const hz = 2130 + noise() * 1430
          layer('noise', t, 0.038, 13500, 1200, 0.24)
          layer('sine', t, t < impact ? 0.088 : 0.26, hz, hz * 0.89, 0.11)
        }
        break
      case 'finish8': // MiMo: electric drive winding up, skid, pass-by
        layer('saw', action, windup, 82, 569, 0.32, windup * 0.63, 0.46)
        layer('sine', at(0.25), windup * 0.75, 298, 1580, 0.17, windup * 0.31, 0.63)
        layer('noise', at(0.68), windup * 0.32 + 0.36, 9300, 1460, 0.28, windup * 0.19, 1)
        layer('saw', impact, 0.61, 468, 54, 0.32)
        break
      case 'finish9': // Doubao: snap to frame, fast swipe, then the next clip clicks in.
        for (const t of [at(0.21), at(0.66), impact + 0.44]) {
          layer('noise', t, 0.047, 13400, 920, 0.21)
          layer('sine', t, 0.074, 1087, 235, 0.28)
        }
        layer('tri', at(0.8), windup * 0.2, 184, 912, 0.18, 0.14, 0.55)
        layer('noise', impact, 0.49, 420, 12900, 0.4, 0.19, 0.6)
        break
      case 'finish10': // Ani: three short key strikes, then the two strokes of the X.
        layer('noise', frame(12), 0.12, 850, 12600, 0.27, 0.046, 1.3)
        for (const t of [23, 36, 49]) {
          layer('noise', frame(t), 0.047, 13200, 1040, 0.32)
          layer('pulse', frame(t), 0.11, 773, 148, 0.15)
          layer('tri', frame(t + 1), 0.19, 307, 1770, 0.23, 0.013, 1.4)
        }
        layer('saw', frame(68), 0.32, 126, 1290, 0.18, 0.22, 0.55)
        layer('noise', frame(68), 0.39, 680, 14800, 0.41, 0.28, 0.52)
        layer('tri', impact, 0.37, 1890, 83, 0.23)
        break
      case 'finish11': // Jolly: box snaps shut, two detuned carriers converge and drop.
        for (const t of [10, 20]) {
          layer('noise', frame(t), 0.065, 12800, 570, 0.29)
          layer('sine', frame(t), 0.115, 1620, 1220, 0.19)
        }
        for (const hz of [189, 222])
          layer('sine', frame(24), 40 / 60, hz, 806, 0.19, 0.53, 0.45)
        layer('sine', frame(64), 23 / 60, 806, 58, 0.35, 0.012, 0.67)
        layer('noise', frame(64), 0.43, 11300, 530, 0.34, 0.22, 0.67)
        for (const hz of [702, 1678, 2784])
          layer('sine', impact, 0.46, hz, hz * 0.74, 0.105, 0.002, 2.4)
        break
      case 'finish12': // G1: servo catches, side kick, joint retraction, aerial spin, landing.
        for (const t of [15, 105]) {
          layer('noise', frame(t), 0.082, 8100, 390, 0.34)
          layer('tri', frame(t), 0.19, 218, 47, 0.4)
        }
        layer('saw', frame(19), 0.16, 119, 612, 0.16, 0.075, 0.54)
        layer('noise', frame(29), 0.17, 15200, 1260, 0.37)
        layer('sine', frame(29), 0.18, 236, 46, 0.36)
        layer('saw', frame(44), 0.12, 560, 133, 0.15)
        for (const t of [51, 65, 79]) {
          layer('noise', frame(t), 0.27, 1620, 10200, 0.33, 0.113, 0.9)
          layer('tri', frame(t), 0.21, 466, 97, 0.17, 0.075, 1.2)
        }
        for (const hz of [446, 1503, 2130])
          layer('sine', impact, 0.28, hz, hz * 0.91, 0.1, 0.001, 2.3)
        break
    }
    layer('noise', impact, 0.46, 16900, 370, 0.45)
    layer('sine', impact, 0.65, 144, 33, 0.6)
    layer('noise', stamp - 0.31, 0.31, 840, 12000, 0.32, 0.25, 0.48)
    layer('noise', stamp, 0.13, 12200, 1180, 0.38)
    layer('tri', stamp, 0.49, 170, 37, 0.34)
    for (const hz of [459, 1094, 1831])
      layer('sine', stamp, 0.92, hz, hz * 0.974, 0.087, 0.001, 2.9)
  }

  switch (cue) {
    case 'select':
      layer('pulse', 0, 0.057, 760, 1060, 0.17)
      layer('tri', 0, 0.073, 350, 540, 0.18)
      break
    case 'confirm':
      layer('pulse', 0, 0.105, 410, 885, 0.21, 0.002, 1)
      layer('tri', 0.056, 0.16, 970, 1370, 0.23)
      break
    case 'back':
      layer('pulse', 0, 0.145, 705, 285, 0.18)
      layer('tri', 0.03, 0.16, 760, 375, 0.15)
      break
    case 'pause':
      layer('tri', 0, 0.14, 621, 547, 0.31)
      layer('pulse', 0.004, 0.095, 922, 835, 0.1)
      echo(0.083, 0.45, 2)
      break
    case 'error':
      layer('pulse', 0, 0.15, 148, 90, 0.28)
      layer('saw', 0.012, 0.15, 161, 102, 0.22)
      break
    case 'jump':
      layer('tri', 0, 0.192, 177, 850, 0.33, 0.005, 1.1)
      layer('noise', 0, 0.098, 4200, 2200, 0.11)
      break
    // A swing begins on the first animation frame. Reserve the actual crack
    // and deep impact for the separate collision cues, so misses read clearly.
    case 'jab':
      layer('noise', 0, 0.065, 12000, 2400, 0.32, 0.009, 1.45)
      layer('tri', 0.006, 0.066, 465, 165, 0.13, 0.005, 1.75)
      break
    case 'cross':
      layer('noise', 0, 0.074, 4300, 1200, 0.21, 0.006)
      layer('noise', 0.028, 0.133, 7400, 560, 0.37, 0.034, 1.2)
      layer('tri', 0.032, 0.124, 290, 71, 0.23, 0.027, 1.5)
      break
    case 'lowkick':
      layer('noise', 0, 0.045, 3600, 680, 0.22, 0.003)
      layer('noise', 0.019, 0.071, 13000, 3100, 0.32, 0.007, 1.6)
      layer('saw', 0.023, 0.061, 328, 115, 0.13, 0.003, 2.2)
      break
    case 'highkick':
      // Two intersecting sweeps trace the rising and passing foot.
      layer('noise', 0, 0.14, 890, 11700, 0.25, 0.042, 1.1)
      layer('noise', 0.071, 0.132, 10400, 950, 0.31, 0.028, 1.45)
      layer('sine', 0.041, 0.154, 560, 136, 0.16, 0.046, 1.65)
      break
    case 'air':
      layer('noise', 0, 0.082, 1640, 7600, 0.24, 0.012, 1.35)
      layer('noise', 0.033, 0.079, 6150, 840, 0.19, 0.016)
      break
    case 'land':
      // Stagger the sole and heel by a frame, with a little floor grit.
      layer('noise', 0, 0.053, 8100, 820, 0.21, 0.002, 1.8)
      layer('sine', 0.003, 0.106, 163, 58, 0.29, 0.003, 1.75)
      layer('noise', 0.018, 0.089, 3300, 750, 0.19, 0.003)
      layer('tri', 0.018, 0.093, 199, 83, 0.1, 0.003)
      break
    case 'swing':
    case 'dash':
      layer('noise', 0, 0.152, 9800, 800, 0.32, 0.038, 1.45)
      layer('saw', 0.02, 0.12, 430, 66, 0.18, 0.018)
      if (cue === 'dash') layer('tri', 0.043, 0.21, 239, 43, 0.31)
      break
    case 'hit':
    case 'heavy':
    case 'break': {
      const heavy = cue !== 'hit'
      layer('noise', 0, 0.052, 19000, 5100, 0.59, 0.001)
      layer('pulse', 0.001, 0.083, 630, 87, 0.32, 0.001)
      layer('tri', 0.002, heavy ? 0.246 : 0.135, heavy ? 203 : 242, 43, 0.7, 0.002, 1.8)
      layer('noise', 0.01, heavy ? 0.265 : 0.136, 5430, 360, 0.34)
      if (heavy) {
        layer('sine', 0.029, 0.334, 107, 39, 0.52)
        layer('noise', 0.047, 0.153, 11400, 1300, 0.26)
      }
      if (cue === 'break') {
        for (let i = 0; i < 5; i++)
          layer('pulse', 0.026 + i * 0.035, 0.18, 2130 - i * 210, 804 - i * 93, 0.135)
      }
      break
    }
    case 'block':
    case 'perfect':
      layer('noise', 0, 0.094, 15700, 2300, 0.44)
      layer('tri', 0, 0.108, 310, 113, 0.36)
      for (const ratio of [1, 1.44, 2.63])
        layer('sine', 0.003, 0.21, 825 * ratio, 760 * ratio, 0.175, 0.001, 3)
      if (cue === 'perfect') {
        layer('pulse', 0.015, 0.145, 885, 1675, 0.2)
        layer('tri', 0.084, 0.285, 1660, 1800, 0.19)
        echo(0.074, 0.26, 2)
      }
      break
    case 'special':
      layer('pulse', 0, 0.2, 234, 1092, 0.26, 0.005, 1.5)
      layer('noise', 0, 0.37, 12300, 1240, 0.45, 0.067)
      layer('saw', 0.057, 0.28, 810, 98, 0.26)
      layer('tri', 0.061, 0.39, 258, 42, 0.55)
      break
    case 'ready':
      layer('tri', 0, 0.304, 490, 1620, 0.35, 0.015, 1)
      layer('pulse', 0.075, 0.175, 795, 1660, 0.13)
      echo(0.095, 0.37, 2)
      break
    case 'heal':
      for (let i = 0; i < 4; i++) layer('sine', 0.044 * i, 0.28, 356 + noise() * 130, 1900, 0.24, 0.028)
      echo(0.081, 0.25, 2)
      break
    case 'win':
      layer('sine', 0, 0.39, 152, 54, 0.52)
      layer('noise', 0, 0.52, 13200, 1210, 0.45)
      layer('tri', 0.042, 0.393, 201, 1200, 0.32, 0.018, 1)
      for (let i = 0; i < 14; i++) layer('pulse', 0.2 + i * 0.042, 0.21, 1110 + 680 * noise(), 1950, 0.12)
      echo(0.137, 0.35, 3)
      break
    case 'summon':
      layer('noise', 0, 0.345, 650, 15700, 0.52, 0.176, 0.8)
      layer('pulse', 0, 0.344, 94, 1090, 0.24, 0.04, 1)
      layer('tri', 0.036, 0.363, 115, 1870, 0.27, 0.035, 1)
      layer('sine', 0.266, 0.633, 158, 37, 0.68, 0.005, 2)
      layer('noise', 0.27, 0.512, 18200, 455, 0.58)
      layer('saw', 0.271, 0.436, 915, 87, 0.23)
      for (let i = 0; i < 8; i++) layer('tri', 0.3 + i * 0.044, 0.245, 900 + noise() * 380, 2160, 0.175)
      echo(0.106, 0.25, 2)
      break
    case 'round':
    case 'fight':
      layer('pulse', 0, 0.235, cue === 'fight' ? 620 : 340, 92, 0.3)
      layer('tri', 0, 0.32, 195, 38, 0.56)
      layer('noise', 0, 0.244, 9500, 1000, 0.4)
      if (cue === 'fight') layer('saw', 0.03, 0.225, 176, 980, 0.24)
      echo(0.074, 0.27, 2)
      break
    case 'ko':
      layer('noise', 0, 0.105, 16200, 5900, 0.4, 0.005, 1.2)
      layer('sine', 0.003, 0.401, 178, 29, 0.71, 0.002, 1.6)
      layer('noise', 0.017, 0.323, 6400, 360, 0.34)
      layer('tri', 0.388, 0.724, 119, 34, 0.4)
      layer('noise', 0.388, 0.512, 11500, 652, 0.22)
      echo(0.118, 0.3, 3)
      break
    default:
      if (!finisher.test(cue)) return
      finish()
  }
  const buffer = ctx.createBuffer(1, end, RATE)
  const output = buffer.getChannelData(0)
  for (let i = 0; i < end; i++) output[i] = Math.tanh(mix[i] * 1.35)
  return buffer
}

const cooldown: Record<string, number> = {
  select: 0.04,
  swing: 0.06,
  jab: 0.047,
  cross: 0.063,
  lowkick: 0.055,
  highkick: 0.075,
  air: 0.08,
  land: 0.085,
  hit: 0.036,
  heavy: 0.054,
  jump: 0.06,
  block: 0.045,
  heal: 0.13,
  ready: 0.17,
  special: 0.08,
  ko: 0.7,
}

const movementCues = new Set(['swing', 'jab', 'cross', 'lowkick', 'highkick', 'air', 'land'])

const sfxPreference = 'agi-fighter:sfx'

export class ArcadeAudio {
  private context?: AudioContext
  private bus?: GainNode
  private clips = new Map<string, AudioBuffer>()
  private active = new Set<AudioBufferSourceNode>()
  private recent = new Map<string, number>()
  private on = true

  constructor() {
    try {
      this.on = localStorage.getItem(sfxPreference) !== 'off'
    } catch {
      // Storage may be blocked in an embedded or offline session.
    }
  }

  get enabled() {
    return this.on
  }
  set enabled(enabled: boolean) {
    if (this.on === enabled) return
    this.on = enabled
    try {
      localStorage.setItem(sfxPreference, enabled ? 'on' : 'off')
    } catch {
      // Keep the current session's setting even when storage is unavailable.
    }
    if (!enabled && this.context) {
      const t = this.context.currentTime
      this.bus?.gain.setTargetAtTime(0, t, 0.003)
      for (const src of this.active) src.stop(t + 0.02)
      this.recent.clear()
    } else if (this.context) {
      this.bus?.gain.setTargetAtTime(0.52, this.context.currentTime, 0.003)
    }
  }

  unlock() {
    if (typeof window === 'undefined') return
    try {
      if (!this.context) {
        const ctx = new AudioContext({ latencyHint: 'interactive' })
        const bus = ctx.createGain()
        bus.gain.value = this.on ? 0.52 : 0
        const limiter = ctx.createDynamicsCompressor()
        limiter.threshold.value = -7
        limiter.knee.value = 5
        limiter.ratio.value = 12
        limiter.attack.value = 0.002
        limiter.release.value = 0.1
        bus.connect(limiter).connect(ctx.destination)
        this.context = ctx
        this.bus = bus
      }
      if (this.context.state !== 'running') void this.context.resume().catch(() => {})
    } catch {
      /* Unsupported or disabled audio must never block play. */
    }
  }

  play(name: string) {
    const ctx = this.context
    if (!this.on || !ctx || !this.bus || ctx.state === 'closed') return
    const now = ctx.currentTime
    const delay = finisher.test(name) ? cooldown.ko : cooldown[name] ?? 0.033
    if (now - (this.recent.get(name) ?? -1) < delay) return
    if (this.active.size >= 12 && (movementCues.has(name) || name === 'hit')) return
    const clip = this.clips.get(name) || synthesize(ctx, name)
    if (!clip) return
    this.clips.set(name, clip)
    this.recent.set(name, now)
    const src = ctx.createBufferSource()
    src.buffer = clip
    if (movementCues.has(name) || ['hit', 'heavy', 'block'].includes(name))
      src.playbackRate.value = 0.958 + Math.random() * 0.089
    src.connect(this.bus)
    this.active.add(src)
    src.onended = () => {
      src.disconnect()
      this.active.delete(src)
    }
    src.start()
  }
}
