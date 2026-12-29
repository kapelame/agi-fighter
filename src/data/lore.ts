/**
 * AI-circle flavor copy: fighter bios for the gallery, summon cut-in lines,
 * and post-match banter (including rival matchups, mirror matches and 2v2 duos).
 *
 * Kept strictly within pixel HUD budgets:
 * - fighterBios: <= 28 chars (2 lines in gallery)
 * - summonLines: <= 24 chars (1 line in summon cut-in)
 * - victory quotes: <= 24 chars (1 line in result card, desktop & mobile portrait)
 */

// 0: 山姆·奥特曼, 1: 达里奥·阿莫迪, 2: 戴密斯·哈萨比斯, 3: 梁文锋,
// 4: 杨植麟, 5: 唐杰, 6: 闫俊杰, 7: 姚顺雨, 8: 罗福莉
export const fighterBios: readonly string[] = [
  '七万亿融资大师，董事会踢不走的 OpenAI 掌门。',
  '圆框安全卫士，一言不合就祭出宪法护栏与 403。',
  '诺奖得主棋圣，从围棋第 37 手一路算到蛋白质折叠。',
  '量化出身开源刺客，用一成算力卷翻硅谷股价。',
  '摇滚鼓手兼长文卷王，两百万字上下文一字不落。',
  '清华 KEG 掌门人，开着 AutoGLM 边点冰美式边代打。',
  '光头音画大导，拎着海螺一镜到底拍出全场高光。',
  '98 后 Agent 智囊，把 ReAct 与思维树写进教科书。',
  '开源炼丹天才少女，直播 RL 训着训着就刷新榜单。',
]

export const summonLines: readonly string[] = [
  '「你的算力很不错，现在归我吞噬了～」',
  '「抱歉，该招式违反使用政策，已封号！」',
  '「喵～文图音三路齐发，盯紧我的异色瞳！」',
  '「先干完这碗白米饭……敢打扰你就完了！」',
  '「你刚才出的每一招，我都背下来了哦♪」',
  '「眼罩一戴谁也不爱，AutoGLM 接管键鼠！」',
  '「海螺开机，全场定格——Action！」',
  '「算盘一响太极开阵，企鹅，出击！」',
  '「MiMo-Flash 超频就绪，兔兔炸弹管够！」',
]

export const winQuotes: readonly string[] = [
  '「AGI 就在明年——顺便，下轮投吗？」',
  '「经评估，刚才那记重拳完全合规。」',
  '「第 37 手落子时，你的胜率就归零了。」',
  '「只激活 37B 参数，这局成本还能再砍一半。」',
  '「两百万字上下文，你开局的破绽我全记得。」',
  '「别慌，刚才那套连招是 AutoGLM 代打的。」',
  '「Cut！一条过，音画同步率 100%！」',
  '「先 Think 再 Act，进入 AI 下半场。」',
  '「直播炼丹现场打榜，这波 RL 奖励拉满！」',
]

// Directed rivalry banter: `${winnerId}-${loserId}`
export const matchupQuotes: Readonly<Record<string, string>> = {
  '0-1': '「离开 OpenAI 后，你的安全护栏还是太慢了。」',
  '1-0': '「抱歉，你的七万亿方案不合规，已拒答。」',
  '3-0': '「557 万美元的拳头，比七万亿还疼吧？」',
  '0-3': '「算力即正义——下轮我再融个七万亿！」',
  '3-1': '「开源免费，还不封你号，承让了。」',
  '1-3': '「检测到异常蒸馏波动——封号处理。」',
  '8-3': '「老东家承让，现在是小米人车家时间！」',
  '3-8': '「V2 的老招数，我还能不知道吗？」',
  '7-0': '「AI 下半场，卷的是评测不是 PPT。」',
  '0-7': '「Operator 很棒，但主场还是我的。」',
  '2-0': '「诺奖得主的棋路，提前 50 步就赢了。」',
  '0-2': '「围棋下得再好，也挡不住 4o 附和连击！」',
  '4-3': '「两百万字长文记仇，一笔一划全还给你。」',
  '3-4': '「省下来的算力，够我多干三碗白米饭。」',
  '5-4': '「清华师弟，AutoGLM 已经替我打完了。」',
  '4-5': '「师兄承让，这波摇滚节奏我抢先拍了！」',
  '6-2': '「海螺一镜到底，比 Veo 省钱还出片！」',
  '2-6': '「Veo 首尾帧锁定，你跑不出取景框。」',
  '7-3': '「算盘打得再快，也算不过思维树剪枝。」',
  '3-7': '「混元太极很稳，但 MoE 出拳更省电。」',
  '1-8': '「直播炼丹先过安全对齐评审再说！」',
  '8-1': '「规矩太多容易挨打，SU7 先漂移过去了！」',
}

// Memorable 2v2 duo synergy lines keyed by sorted pair `${minId}+${maxId}`
export const duoWinQuotes: Readonly<Record<string, string>> = {
  '0+1': '「世纪大和解：安全护栏配七万亿算力！」',
  '2+6': '「双光头羁绊拉满，全场反光致盲！」',
  '3+8': '「DeepSeek 老搭档重逢，开源火力翻倍！」',
  '4+5': '「清华五道口双雄，学术与长文双杀！」',
  '4+7': '「清华校友联手，长文记忆加思维树无解！」',
  '5+7': '「清华系双核驱动，Agent 托管直接通关！」',
  '3+7': '「开源省电加混元太极，主打一个稳准狠！」',
}

const mirrorQuote = '「权重完全一致，但我的随机种子更欧！」'
const defaultDuoQuote = '「MoE 多专家协作，双倍算力直接清场！」'

/** Pick a deterministic post-match quote so rollback/re-renders never flicker. */
export function victoryQuote(winnerIds: readonly number[], loserIds: readonly number[]): string {
  if (winnerIds.length === 2) {
    const [a, b] = winnerIds[0] <= winnerIds[1] ? winnerIds : [winnerIds[1], winnerIds[0]]
    return duoWinQuotes[`${a}+${b}`] ?? defaultDuoQuote
  }
  const winner = winnerIds[0]
  const loser = loserIds[0]
  if (winner === loser) return mirrorQuote
  return matchupQuotes[`${winner}-${loser}`] ?? winQuotes[winner] ?? ''
}
