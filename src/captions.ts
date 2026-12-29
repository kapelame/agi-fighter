import { fighters } from './data/fighters.ts'
import { summons } from './data/summons.ts'

// Fighter IDs 0–8, then their partners. Captions never access the audio engine.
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

// Display a single confirmed callout at a time, independent of rollback.
export class BattleCaptions {
  private recent = new Map<string, number>()
  private current?: Call
  private queued?: Call

  clear() {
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
    this.queued = undefined
    this.current = call
    call.at = performance.now()
    call.end = call.at + 1500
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
    for (let i = 0; i < 3; i++) ctx.fillRect(left + 11 + i * 6, -2, 4, 4)
    ctx.font = '21px Pixel,sans-serif'
    ctx.fillText(call.name, left + 33, 0, who)
    ctx.fillRect(split, -9, 2, 18)
    ctx.fillStyle = '#fffce8'
    ctx.font = '24px Pixel,sans-serif'
    ctx.fillText(call.words, split + 12, 0, left + width - split - 20)
    ctx.restore()
  }
}
