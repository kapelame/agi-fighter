import { fighters } from './data/fighters.ts'
import { summons } from './data/summons.ts'

// Speaker ids 0–8 are fighters, 9–17 are their partners. The first fighter
// has subtitles only. No missing recording is replaced with another voice.
const script = [
  ['下轮融资！', '你说得太对了！', '白龙，开工！', '明年就通用！'],
  ['安全第一！', '此路不通！', '翻开法典！', '审核通过。'],
  ['落子无悔！', '胜率归零！', '双星，合璧！', '这局，承让。'],
  ['只用一成算力！', '让我想想！', '小鲸，开饭！', '这次开源。'],
  ['跟上节奏！', '这段我记得！', '准备返场！', '再来一遍！'],
  ['连起来了！', '交给智能体！', '小狐，接手！', '实践出真知。'],
  ['准备，开拍！', '声音再大点！', '海螺，上镜！', '完美收工！'],
  ['见招拆招！', '换个思路！', '太极，起势！', '解出来了。'],
  ['先算你一步！', '速度拉满！', '米兔，出发！', '又破纪录！'],
  ['我来控场！', '云层，落雷！', '再来一帧！', '云要散了。'],
  ['法典展开！', '拒绝执行！', '禁止越线！', '暂时休庭。'],
  ['双瞳同步！', '星光爆发！', '看这边呀！', '星光熄了。'],
  ['先吃一口！', '鲸涛，起！', '想明白了！', '下班喽。'],
  ['月光回响！', '重放这一段！', '听见了吗？', '曲终了。'],
  ['托管启动！', '锁定目标！', '我来拦截！', '托管结束。'],
  ['镜头就位！', '定格！', '再拍一条！', '收麦啦。'],
  ['太极成阵！', '借力还你！', '四两千斤！', '后会有期。'],
  ['超频启动！', '预测命中！', '再加速！', '回去充电。'],
]

type Call = {
  key: string
  name: string
  words: string
  side: number
  priority: number
  at: number
  end: number
}

// One channel for the whole arena. Its timing is independent of rollback:
// resimulating a hit cannot rewind a sentence or layer a second copy of it.
export class BattleVoices {
  private context?: AudioContext
  private ready?: Promise<void>
  private generation = 0
  private bank?: Record<string, string>
  private enabled = true
  private recent = new Map<string, number>()
  private playing?: AudioBufferSourceNode
  private current?: Call
  private queued?: Call

  unlock() {
    if (typeof window === 'undefined') return
    try {
      const ctx = (this.context ??= new AudioContext({ latencyHint: 'interactive' }))
      if (ctx.state !== 'running' && !this.ready) {
        this.ready = ctx
          .resume()
          .catch(() => {})
          .finally(() => {
            this.ready = undefined
          })
      }
      if (!this.bank) {
        const text = document.getElementById('voice-bank')?.textContent
        if (text) this.bank = JSON.parse(text)
      }
    } catch {
      // If audio is unavailable, captions still run on the same clock.
    }
  }

  setEnabled(on: boolean) {
    this.enabled = on
    if (!on) this.stop()
  }

  private stop() {
    this.generation++
    this.playing?.stop()
    this.playing = undefined
  }

  clear() {
    this.stop()
    this.current = this.queued = undefined
    this.recent.clear()
  }

  say(actor: number, line: number, side: number) {
    const words = script[actor]?.[line]
    if (!words) return
    const key = actor + '-' + line
    const now = performance.now()
    const partner = actor >= 9
    const priority = partner ? [4, 1, 1, 2][line] : [2, 2, 3, 5][line]
    if (now - (this.recent.get(key) ?? -Infinity) < (priority >= 3 ? 1900 : 4000)) return
    this.recent.set(key, now)
    const name = partner ? summons[actor - 9].name : fighters[actor].short
    const call: Call = { key, words, name, side, priority, at: now, end: 0 }
    if (this.current && this.current.end > now && priority < 5) {
      if (priority < 3 || this.current.priority > priority) return
      // Preserve the fighter's summon call followed by the model's reply.
      // Don't queue ordinary skill chatter from the other combatants.
      const response =
        partner && line === 0 && this.current.side === side && this.current.key === `${actor - 9}-2`
      if (response || this.current.end - now < 810) {
        if (!this.queued || priority >= this.queued.priority) this.queued = call
        return
      }
    }
    this.start(call)
  }

  private start(call: Call) {
    this.stop()
    this.queued = undefined
    this.current = call
    call.at = performance.now()
    call.end = call.at + 1500
    const ctx = this.context
    const encoded = this.bank?.[call.key]
    if (!this.enabled || !ctx || !encoded || call.key.startsWith('0-')) return
    const generation = this.generation
    // Decode just the selected clip. A complete bank of uncompressed speech
    // would keep tens of megabytes resident, particularly on mobile.
    try {
      const bytes = Uint8Array.from(atob(encoded), (c) => c.charCodeAt(0))
      void ctx
        .decodeAudioData(bytes.buffer)
        .then(async (buffer) => {
          if (this.ready) await this.ready
          const now = performance.now()
          if (generation !== this.generation || now - call.at > 500 || ctx.state !== 'running') return
          const source = ctx.createBufferSource()
          source.buffer = buffer
          const gain = ctx.createGain()
          gain.gain.value = 0.82
          source.connect(gain).connect(ctx.destination)
          this.playing = source
          source.onended = () => {
            source.disconnect()
            gain.disconnect()
            if (this.playing === source) this.playing = undefined
          }
          source.start()
          call.end = Math.max(call.end, now + buffer.duration * 1000 + 80)
        })
        .catch(() => {})
    } catch {
      // A bad clip must not break the battle loop.
    }
  }

  draw(ctx: CanvasRenderingContext2D) {
    const now = performance.now()
    if (this.queued && now - this.queued.at > 2450) this.queued = undefined
    if (this.queued && (!this.current || now >= this.current.end)) this.start(this.queued)
    const call = this.current
    if (!call || now >= call.end) return
    const age = now - call.at
    const color = call.side ? '#ff9a84' : '#6bf3ff'
    ctx.save()
    ctx.globalAlpha *= Math.min(1, (call.end - now) / 145)
    ctx.translate(640, 198 + Math.round(3 * Math.max(0, 1 - age / 95)))
    ctx.textBaseline = 'middle'
    ctx.textAlign = 'left'
    ctx.font = '21px Pixel,sans-serif'
    const who = Math.min(136, Math.ceil(ctx.measureText(call.name).width))
    ctx.font = '24px Pixel,sans-serif'
    const width = Math.min(354, Math.ceil(ctx.measureText(call.words).width) + who + 75)
    const left = -Math.round(width / 2)
    const box = (x: number, y: number, w: number, h: number, c: string) => {
      ctx.fillStyle = c
      ctx.fillRect(x + 4, y, w - 8, h)
      ctx.fillRect(x, y + 4, w, h - 8)
    }
    box(left - 3, -20, width + 6, 41, '#030523')
    box(left, -17, width, 35, color)
    box(left + 2, -15, width - 4, 31, '#0b1032')
    const split = left + who + 42
    ctx.fillStyle = color
    if (this.playing) {
      for (let i = 0; i < 4; i++) {
        const h = 3 + Math.round(6 * Math.abs(Math.sin(age / 140 + i * 1.3)))
        ctx.fillRect(left + 11 + i * 5, -h, 3, 2 * h)
      }
    } else {
      for (let i = 0; i < 3; i++) ctx.fillRect(left + 11 + i * 6, -2, 4, 4)
    }
    ctx.font = '21px Pixel,sans-serif'
    ctx.fillText(call.name, left + 33, 0, who)
    ctx.fillRect(split, -9, 2, 18)
    ctx.fillStyle = '#fffce8'
    ctx.font = '24px Pixel,sans-serif'
    ctx.fillText(call.words, split + 12, 0, left + width - split - 20)
    ctx.restore()
  }
}
