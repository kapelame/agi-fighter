import { Link } from './link'
const root = document.createElement('dialog')
root.id = 'arena'
root.setAttribute('aria-label', '联机对战')
document.body.append(root)
const hosted = 'https://agi-fighter-arcade.kape.chatgpt.site/'
const byId = (id: string) => document.getElementById(id)!
const codePattern = /^[A-HJ-NP-Z2-9]{8}$/
const readCode = (s: string) => s.trim().toUpperCase().split(/#(?:ROOM|TEAM)=/).pop()!.replace(/[\s-]/g, '')
export class Lobby {
  private link?: Link
  private back = () => {}

  get open() {
    return root.open
  }
  constructor(
    private hooks: {
      home: () => void
      squad: (invite?: string) => void
      connected: (link: Link) => void
      data: (s: string) => void
      play: (s: string) => void
    },
  ) {
    root.oncancel = (e) => {
      e.preventDefault()
      this.back()
    }
    window.addEventListener('pagehide', () => this.drop())
  }
  invite() {
    if (!/^#room=/i.test(location.hash)) return false
    const code = readCode(location.hash)
    if (!codePattern.test(code)) return false
    this.entry('', code)
    return true
  }
  private dialog(title: string, tag: string, body: string, back: () => void) {
    this.back = back
    root.innerHTML =
      '<section><header><div><span class="bars"><i></i><i></i><i></i></span>' +
      tag +
      '</div><button type="button" id="close-room" aria-label="关闭">×</button></header><h2>' +
      title +
      '</h2>' +
      body +
      '</section>'
    byId('close-room').onclick = back
    if (!root.open) root.showModal()
  }
  private drop() {
    this.link?.close()
    this.link = undefined
  }
  private home() {
    this.drop()
    root.close()
    if (location.hash.startsWith('#room='))
      history.replaceState(null, '', location.pathname + location.search)
    this.hooks.home()
  }
  entry(message = '', invite = '') {
    this.drop()
    this.hooks.home()
    const back = () => this.home()
    if (location.protocol === 'file:') {
      this.dialog(
        '联机对战',
        'ONLINE',
        '<p>联机房间需要通过游戏网页打开。单机模式仍可离线使用。</p><a class="go" href="' +
          hosted +
          '">打开联机版</a><button class="plain" id="offline">返回标题</button>',
        back,
      )
      byId('offline').onclick = back
      return
    }
    this.dialog(
      '联机对战',
      'ONLINE VS',
      `
    <div role="status" id="arena-msg"></div>
    <div class="match-modes">
      <button id="open-squad" class="go" type="button"><b>2V2</b><span>创建组队房间<small>2–4 人 · 电脑补位</small></span></button>
      <button id="create-room" type="button"><b>1V1</b><span>创建单挑房间<small>2 人 · 好友对决</small></span></button>
    </div>
    <div class="or">或加入好友房间</div>
    <form><input placeholder="8 位房间码" aria-label="房间码" id="join-code" autocomplete="off" autocorrect="off" autocapitalize="characters" spellcheck="false" maxlength="220"><button type="submit" id="join-room">加入房间</button></form>
    <p>输入房间码或粘贴邀请链接即可加入。直连时玩家可能看到彼此的网络地址，请仅邀请信任的好友。</p>
  `,
      back,
    )
    const input = byId('join-code') as HTMLInputElement
    const msg = byId('arena-msg')
    msg.textContent = message
    if (invite) {
      input.value = invite
      msg.classList.add('good')
      msg.textContent = '收到好友邀请，确认加入即可选人。'
      root.querySelector('.match-modes')!.remove()
      root.querySelector('.or')!.remove()
      byId('join-room').classList.add('go')
      byId('join-room').focus()
    } else byId('open-squad').focus()
    const team = (code = '') => {
      this.home()
      this.hooks.play('confirm')
      this.hooks.squad(code)
    }
    if (!invite) byId('open-squad').onclick = () => team()
    input.oninput = () => {
      input.value = readCode(input.value).slice(0, 8)
    }
    root.querySelector('form')!.onsubmit = (e) => {
      e.preventDefault()
      const code = readCode(input.value)
      if (!codePattern.test(code)) {
        msg.classList.remove('good')
        msg.textContent = '请输入正确的 8 位房间码'
        input.focus()
        return
      }
      if (code[0] === 'T' && invite !== code) team(code)
      else void this.connect(code)
    }
    if (!invite) byId('create-room').onclick = () => void this.connect()
  }
  private async connect(code?: string) {
    this.hooks.play('confirm')
    this.dialog(code ? '正在加入房间' : '正在创建房间', 'CONNECTING', '<p>正在连接对战服务器…</p>', () =>
      this.entry(),
    )
    const link = new Link(
      (s) => {
        if (this.link !== link) return
        if (root.open && byId('room-code')) root.close()
        this.hooks.data(s)
      },
      (msg) => {
        if (this.link === link) this.entry(msg)
      },
    )
    this.link = link
    try {
      await link.connect(code)
    } catch (e) {
      if (this.link === link) this.entry((e as Error).message)
      return
    }
    if (this.link !== link) return
    if (code) {
      root.close()
      this.hooks.connected(link)
      return
    }
    // The host starts sending its selection before the guest connects, so
    // neither peer needs a separate out-of-band ready signal.
    this.hooks.connected(link)
    this.dialog(
      '等待好友加入',
      'ROOM  /  1P',
      `
    <div class="ticket"><label>房间码</label><strong id="room-code"></strong></div>
    <button id="copy-link" class="go">复制邀请链接</button>
    <input aria-label="邀请链接" id="room-url" readonly hidden>
    <div role="status" id="copy-msg">将链接或房间码发给好友，保持本页打开。</div>
    <button class="plain" id="leave-room">解散房间</button>
  `,
      () => this.entry(),
    )
    byId('room-code').textContent = link.code
    const field = byId('room-url') as HTMLInputElement
    field.value = location.origin + location.pathname + '?v=9#room=' + link.code
    const copied = byId('copy-msg')
    byId('copy-link').onclick = async () => {
      try {
        await navigator.clipboard.writeText(field.value)
        copied.textContent = '邀请链接已复制，好友加入后将自动进入选人。'
        copied.classList.add('good')
      } catch {
        field.hidden = false
        field.select()
        copied.textContent = '请复制上方链接，或分享房间码。'
      }
    }
    byId('leave-room').onclick = () => this.entry()
    byId('copy-link').focus()
  }
  leave() {
    const close = () => root.close()
    this.dialog(
      '离开对战？',
      'ONLINE VS',
      '<p>打开菜单时对局仍在进行。离开后房间将关闭，双方都会退出本局。</p><button id="resume-room" class="go">继续对战</button><button class="plain" id="leave-room">离开房间</button>',
      close,
    )
    byId('leave-room').onclick = () => this.home()
    byId('resume-room').onclick = close
    byId('resume-room').focus()
  }
  finish() {
    if (byId('resume-room')) root.close()
  }
  exit() {
    this.home()
  }
}
