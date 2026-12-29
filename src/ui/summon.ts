import type { Player } from '../engine/battle'

export function summonReady(p: Player) {
  return p.hp > 0 && p.meter >= 100 && !p.silence && !p.assist
}

export function summonSeconds(p: Player) {
  return (Math.ceil(p.assist / 6) / 10).toFixed(1)
}

export function summonHint(p: Player, idle: string) {
  if (p.hp <= 0) return '已退场'
  if (p.silence) return '沉默中'
  if (p.assist) return '生效 ' + summonSeconds(p) + 's'
  return idle
}

// Short tactical cues are also shown in the character preview.
export const summonTips = [
  ['吸能', '先把对手逼到墙边，再放暴雨。'],
  ['沉默', '等对手落地再出手，打断后近身追击。'],
  ['加速', '趁星爆封路，绕到对手身后。'],
  ['回复', '拉开距离再开饭，贴身时可用来反击。'],
  ['回放', '先打出连段，再把对手逼回原位。'],
  ['易伤', '对准同一条线，等标记亮起再接重击。'],
  ['定格', '把对手堵在取景框里，等末击破防。'],
  ['反弹', '迎着飞行道具开阵，留算力接必杀。'],
  ['超频', '沿同一条线投弹，命中后贴身快攻。'],
]
