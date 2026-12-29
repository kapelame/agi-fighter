// Times are on the battle clock (60 Hz). Zero cooldown means once per round.
// A goal is shown only for fighters who build up a counter before activation.
export const passives = [
  { name: '下一轮融资', desc: '生命降至 35% 时刷新四招，回 120 生命和 30 算力', cooldown: 0, goal: 0 },
  { name: '合规复审', desc: '精准格挡后 3 秒内，下次非破防伤害减 40%', cooldown: 360, goal: 0 },
  { name: '弃子争先', desc: '普攻被挡后 3 秒内，下次普攻命中多打 15 点', cooldown: 360, goal: 0 },
  { name: '极致降本', desc: '放招后算力不超过 5，3 秒内普攻命中返 12 算力', cooldown: 300, goal: 0 },
  { name: '长文续写', desc: '3 秒内打中三种不同普攻，第三种多打 25 点', cooldown: 300, goal: 3 },
  { name: '举一反三', desc: '2 秒内连吃同一人的同种普攻，第二击减伤 35%', cooldown: 300, goal: 0 },
  { name: 'AB 混音', desc: '2 秒内拳接腿或腿接拳，命中后回 36 生命', cooldown: 300, goal: 0 },
  { name: '反思重试', desc: '脱身时清除破甲和封能，回 30 生命', cooldown: 360, goal: 0 },
  { name: '动能回收', desc: '快跑或冲刺累计半秒，3 秒内重击命中多打 32 点', cooldown: 300, goal: 30 },
  { name: '完播奖励', desc: '2 秒内本人命中三次，四招冷却各减 1.25 秒', cooldown: 300, goal: 3 },
  { name: '自动合并', desc: '普攻命中后 2 秒内，自己用技能打中返 10 算力', cooldown: 300, goal: 0 },
  { name: '高价收购', desc: '普攻打中算力至少 60 的对手，偷取 8 算力', cooldown: 360, goal: 0 },
  { name: '动态平衡', desc: '被带击飞效果的招式打中，该次伤害减少 30%', cooldown: 300, goal: 0 },
] as const

// Kimi keeps three seconds of context. Other chains get two.
export const passiveWindowFrames = (id: number) => id === 4 ? 180 : 120
