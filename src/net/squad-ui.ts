import { drawFace } from '../art/fighters'
import { fighters } from '../data/fighters'
import { stages } from '../ui/select'
import { hostedGame, inviteUrl } from './rules'

type Hooks = {
  create: () => void
  join: (code: string, side?: number) => void
  exit: () => void
  pick: (id: number) => void
  slot: (id: number) => void
  move: (seat: number) => void
  respond: (accept: boolean) => void
  cancel: () => void
  stage: (id: number) => void
  start: () => void
  play: (cue: string) => void
}
type Room = {
  code: string
  seat: number
  host: boolean
  slots: { human: boolean; host: boolean; pick: number; ready: boolean }[]
  incoming?: number
  outgoing?: number
  target: number
  stage: number
  canStart: boolean
  busy: boolean
  message: string
}

const seats = ['蓝队 1P', '红队 2P', '蓝队 3P', '红队 4P']
const id = (key: string) => document.getElementById('team-' + key) as HTMLButtonElement
const readCode = (s: string) => s.trim().toUpperCase().split('#TEAM=').pop()!.replace(/[\s-]/g, '')
function portrait(canvas: HTMLCanvasElement, fighter: number, facing = 1) {
  const k = fighter + '/' + facing
  if (canvas.dataset.fighter === k) return
  canvas.dataset.fighter = k
  canvas.width = canvas.height = 96
  const ctx = canvas.getContext('2d')!
  drawFace(ctx, fighter, 0, 0, 96, facing)
}
function label(el: Element, text: string) {
  if (el.textContent !== text) el.textContent = text
}

export class SquadUI {
  private root = document.createElement('dialog')
  private cancel = () => this.hooks.exit()

  constructor(private hooks: Hooks) {
    this.root.id = 'squad'
    this.root.setAttribute('aria-labelledby', 'team-heading')
    this.root.oncancel = (e) => {
      e.preventDefault()
      this.cancel()
    }
    document.body.append(this.root)
  }

  get open() {
    return this.root.open
  }
  close() {
    this.root.close()
    this.root.className = ''
  }

  private screen(view: string, heading: string, html: string, cancel = this.hooks.exit) {
    this.cancel = cancel
    this.root.className = view
    this.root.innerHTML = `<section>
      <header><b>2V2</b><h2 id="team-heading">${heading}</h2>
      <button id="team-close" type="button" aria-label="关闭">×</button></header>
      ${html}</section>`
    id('close').onclick = cancel
    if (!this.open) this.root.showModal()
    this.root.scrollTop = 0
  }

  entry(message: string, invite: string) {
    if (location.protocol === 'file:') {
      this.screen('team-entry', '联机组队', `
        <p>离线包支持人机对战和训练。和朋友联网约战，请打开网页版。</p>
        <a class="team-go" href="${hostedGame}">打开联机版</a>`)
      return
    }
    this.screen('team-entry', '联机组队', `
      <div class="team-banner" aria-hidden="true"><canvas></canvas><canvas></canvas>
        <strong>VS</strong><canvas></canvas><canvas></canvas></div>
      <div class="team-sub">2 至 4 人联机 · 空位由电脑补齐</div>
      <button id="team-create" class="${invite ? '' : 'team-go'}">创建组队房间</button>
      <div class="team-divider">加入好友的房间</div>
      <form>
        <input placeholder="8 位组队码" id="team-code" aria-label="组队码" maxlength="220" autocomplete="off"
          autocapitalize="characters" autocorrect="off" spellcheck="false">
        <select id="team-side" aria-label="选择队伍及座位">
          <option value="">自动选座</option>
          ${seats.map((name, i) => `<option value="${i}">${name}</option>`).join('')}
        </select>
        <button type="submit" id="team-join" class="${invite ? 'team-go' : ''}">加入房间</button>
      </form>
      <div id="team-msg" role="status"></div>
      <p>同色为队友。入房后可直接入座或与好友换位。直连时玩家可能看到彼此的网络地址，请仅邀请信任的好友。</p>`)
    this.root.querySelectorAll('canvas').forEach((el, i) => portrait(el, [3, 0, 1, 8][i], i < 2 ? 1 : -1))
    const input = this.root.querySelector<HTMLInputElement>('#team-code')!
    const side = this.root.querySelector<HTMLSelectElement>('#team-side')!
    const notice = id('msg')
    notice.textContent = message
    if (invite) {
      input.value = readCode(invite)
      if (!message) {
        notice.className = 'team-ok'
        notice.textContent = '已填好组队码，选座后即可加入。'
      }
    }
    input.oninput = () => {
      input.value = readCode(input.value).slice(0, 8)
      notice.textContent = ''
    }
    this.root.querySelector('form')!.onsubmit = (e) => {
      e.preventDefault()
      const code = readCode(input.value)
      if (!/^T[A-HJ-NP-Z2-9]{7}$/.test(code)) {
        notice.className = ''
        notice.textContent = '请输入以 T 开头的 8 位组队码'
        input.focus()
        return
      }
      this.hooks.join(code, side.value === '' ? undefined : Number(side.value))
    }
    id('create').onclick = () => this.hooks.create()
    id(invite ? 'join' : 'create').focus({ preventScroll: true })
  }

  connecting(join: boolean) {
    this.screen('team-entry', join ? '正在加入房间' : '正在创建房间', '<p role="status">正在连接对战服务器…</p>')
  }

  private buildRoom(code: string) {
    this.screen('team-room', '组队房间', `
      <div class="team-invite"><span>组队码</span><strong id="team-ticket"></strong>
        <button id="team-copy">复制邀请链接</button></div>
      <input id="team-url" aria-label="组队邀请链接" readonly hidden>
      <div class="team-lineup">
        <b>蓝队</b><b>红队</b>
        ${seats.map((_, i) => `<div class="team-seat">
          <button id="team-slot${i}" class="team-slot">
            <canvas></canvas><span><small></small><strong></strong></span><em></em>
          </button>
          <button id="team-move${i}" class="team-move"></button>
        </div>`).join('')}
      </div>
      <div class="team-divider" id="team-target"></div>
      <div class="team-fighters" style="--roster:${fighters.length}">
        ${fighters.map((f, i) => `<button id="team-pick${i}" title="${f.name}"><canvas></canvas>${f.short}</button>`).join('')}
      </div>
      <div class="team-stages" aria-label="由房主选择舞台">
        ${stages.map((s, i) => `<button id="team-stage${i}" title="${s}"><span>${s}</span>
          <span>${['硅谷中心', '五道口实验室', 'AGI 竞技场'][i]}</span></button>`).join('')}
      </div>
      <footer>
        <span role="status" id="team-status"></span>
        <button id="team-accept" class="team-go" hidden>同意</button>
        <button id="team-reject" hidden>拒绝</button>
        <button id="team-cancel" hidden>撤回</button>
        <button id="team-start" class="team-go"></button>
      </footer>`)
    const ticket = id('ticket')
    ticket.textContent = code
    const field = this.root.querySelector<HTMLInputElement>('#team-url')!
    field.value = inviteUrl('team', code)
    const copy = id('copy')
    copy.onclick = async () => {
      try {
        await navigator.clipboard.writeText(field.value)
        copy.textContent = '已复制链接'
        setTimeout(() => { copy.textContent = '复制邀请链接' }, 2000)
      } catch {
        field.hidden = false
        field.select()
        copy.textContent = '请手动复制'
      }
    }
    seats.forEach((_, i) => {
      id('slot' + i).onclick = () => this.hooks.slot(i)
      id('move' + i).onclick = () => this.hooks.move(i)
    })
    id('accept').onclick = () => this.hooks.respond(true)
    id('reject').onclick = () => this.hooks.respond(false)
    id('cancel').onclick = () => this.hooks.cancel()
    fighters.forEach((_, i) => {
      const btn = id('pick' + i)
      portrait(btn.querySelector('canvas')!, i)
      btn.onclick = () => this.hooks.pick(i)
    })
    stages.forEach((_, i) => {
      id('stage' + i).onclick = () => this.hooks.stage(i)
    })
    id('start').onclick = () => this.hooks.start()
  }

  room(state: Room) {
    const { code, seat, target, slots, stage, busy, canStart, message } = state
    const first = !this.open || !this.root.classList.contains('team-room') || id('ticket').textContent !== code
    if (first) this.buildRoom(code)
    const { host, incoming, outgoing } = state
    const pending = incoming !== undefined || outgoing !== undefined
    id('copy').disabled = busy
    const ready = !host && slots[seat].ready
    const count = slots.filter((s) => s.human).length
    slots.forEach((s, i) => {
      const slot = id('slot' + i)
      const self = i === seat
      const move = id('move' + i)
      move.hidden = self
      move.disabled = busy || pending || self
      move.classList.toggle('team-swap', s.human)
      move.setAttribute('aria-label', s.human ? '申请与' + seats[i] + '换位' : '入座' + seats[i])
      label(move, s.human ? '换位' : '入座')
      slot.classList.toggle('team-self', self)
      slot.disabled = busy || !(self || (host && !s.human))
      slot.setAttribute('aria-pressed', String(i === target))
      portrait(slot.querySelector('canvas')!, s.pick, i % 2 ? -1 : 1)
      label(slot.querySelector('small')!, (i + 1) + 'P' + (self ? ' · 我' : ''))
      label(slot.querySelector('strong')!, fighters[s.pick].short)
      const badge = slot.querySelector('em')!
      label(badge, !s.human ? '电脑' : s.host ? '房主' : s.ready ? '就绪' : '选人')
      badge.classList.toggle('team-ok', s.human && (s.host || s.ready))
    })
    label(id('target'), target === seat ? '选择我的格斗家' : '选择 ' + seats[target] + ' 电脑格斗家')
    fighters.forEach((_, i) => {
      const btn = id('pick' + i)
      btn.disabled = busy || ready
      btn.setAttribute('aria-pressed', String(i === slots[target].pick))
    })
    stages.forEach((_, i) => {
      const btn = id('stage' + i)
      btn.disabled = busy || !host
      btn.setAttribute('aria-pressed', String(i === stage))
    })
    const start = id('start')
    start.hidden = pending
    start.disabled = busy || pending || (host && !canStart)
    id('accept').hidden = id('reject').hidden = incoming === undefined
    id('cancel').hidden = outgoing === undefined
    id('accept').disabled = id('reject').disabled = id('cancel').disabled = busy
    label(start, busy ? '连接中…' : host ? '开始对战' : ready ? '取消准备' : '准备就绪')
    const hint = host
      ? count < 2 ? '等好友，点电脑换人' : canStart ? '全部就绪，可以开战' : '等待其他玩家准备'
      : ready ? '已就绪，等待房主开局' : '选人后点击准备'
    const status = id('status')
    status.classList.toggle('team-request', pending)
    label(status, incoming !== undefined ? seats[incoming] + ' 想和你换位'
      : outgoing !== undefined ? '等待 ' + seats[outgoing] + ' 同意换位'
      : message || count + '/4 人 · ' + hint)
    if (first) id(host ? 'copy' : 'pick' + slots[seat].pick).focus({ preventScroll: true })
  }

  leave() {
    const resume = () => this.close()
    this.screen('team-entry', '离开组队对战？', `
      <p>对局仍在进行。离开会解散房间，所有玩家都会退出本局。</p>
      <button class="team-go" id="team-resume">继续对战</button>
      <button id="team-leave">离开房间</button>`, resume)
    id('resume').onclick = resume
    id('leave').onclick = this.hooks.exit
    id('resume').focus()
  }
}
