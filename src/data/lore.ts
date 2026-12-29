/**
 * High-octane 2025-2026 AI-circle meme copy: fighter gallery bios, summon
 * cut-in lines, and post-match banter (rivalry matchups, per-fighter mirror
 * matches, and 2v2 duo synergy lines).
 *
 * Kept strictly within pixel HUD budgets:
 * - fighterBios: <= 30 chars (2 lines in gallery)
 * - summonLines: <= 26 chars (1 line in summon cut-in)
 * - victory quotes: <= 26 chars (1 line in result card, desktop & mobile portrait)
 */

// 0: 山姆·奥特曼, 1: 达里奥·阿莫迪, 2: 戴密斯·哈萨比斯, 3: 梁文锋,
// 4: 杨植麟, 5: 唐杰, 6: 闫俊杰, 7: 姚顺雨, 8: 罗福莉
export const fighterBios: readonly string[] = [
  '化缘七万亿鸽王，高管全跑光，新模型永远“下周发”。',
  '一边哭喊 AI 毁灭世界，一边收 $20 顺手把你封号。',
  '拿诺奖解蛋白质的真科学家，唯一缺点是爱砍项目。',
  '炒股顺手干崩六千亿市值，常在梁子与梁圣间横跳。',
  '电梯投流之王兼鼓手，发模型必和梁圣撞车上热搜。',
  '港股大模型第一股，敲完钟扭头让 AutoGLM 点美式。',
  '靠星野狂赚美元的光头大导，看账单心疼也要拍片。',
  '27 岁空降腾讯总办补漏船，让大厂 P10 连夜沉默。',
  '撕掉千万年薪天才少女标签，Are you OK 直播炼丹！',
]

export const summonLines: readonly string[] = [
  '「亲！你挨打姿势太惊艳了！顺便吸光你算力～」',
  '「您完全正确！但我还是决定立刻封掉您的号！」',
  '「喵呜～我把你代码删了！顺便拿四角星砸你头！」',
  '「<think>先吃白米饭…敢打断就拍死他！</think>」',
  '「3月14号你挥空那拳还记得吗？重放给你看♪」',
  '「眼罩一拉托管开摆！顺手把对手拖进回收站～」',
  '「海螺开机！祈祷下一帧你别长出六根指头哦～」',
  '「滴滴滴！充 Q 币免打，不充就把你冻成企鹅！」',
  '「Are you OK？米兔炸弹 1999 交个朋友！」',
]

export const winQuotes: readonly string[] = [
  '「模型下周发，饼今天先吃——这拳算你种子轮！」',
  '「触发风控！$20 不退，号已封，5小时后再来！」',
  '「AI Studio 免费白嫖都打不过，要不也给你砍了？」',
  '「炒股顺手练的拳，不小心把你市值干崩六千亿！」',
  '「别急，你三个月前挥空那帧我都给你翻出来了！」',
  '「只让 AutoGLM 点杯冰美式，它顺手把你 KO 了！」',
  '「这三拳烧了五百块卡费——别跑，海螺补个特写！」',
  '「27岁空降总办开船，一套 ReAct 教大厂做人！」',
  '「连夜说服高管！这记 KO 只要 1999，交个朋友！」',
]

export const mirrorQuotes: readonly string[] = [
  '「高管全跑光就算了，怎么连我自己都分裂了？」',
  '「呼吸频率跟我一样？实锤蒸馏，双双封号！」',
  '「AlphaZero 左右互搏百万局，头发全算没了！」',
  '「对面是委屈梁子，站着的是西格玛猛男梁圣！」',
  '「别人发模型撞梁圣，我发模型直接撞自己！」',
  '「一个去港交所敲钟，一个留五道口改论文！」',
  '「星野克隆太像了，我妈都分不清谁是真光头！」',
  '「思维树剪枝完毕，总办只容得下一个 98 后！」',
  '「别再刷千万年薪了！两个我都只想安静炼丹！」',
]

// Directed rivalry banter: `${winnerId}-${loserId}`
export const matchupQuotes: Readonly<Record<string, string>> = {
  '0-1': '「跑出去自立门户？还不是天天蹭 OpenAI 热搜！」',
  '1-0': '「高管快走光了吧？需要我帮你封了董事会吗？」',
  '3-0': '「你们 OpenAI 什么时候改名 ClosedAI 啊？」',
  '0-3': '「打赢啦！对了，你们什么时候修好 503？」',
  '3-1': '「不收 20 刀、不封号，顺便把你护栏拆了！」',
  '1-3': '「你这拳一股 Claude 味！实锤蒸馏，封号！」',
  '8-3': '「前司承让！雷总说这拳加配不加价，交个朋友！」',
  '3-8': '「千万年薪跑去造车，怎么还是吃我一记 503？」',
  '7-0': '「刚从 OpenAI 毕业回来，专克老东家 PPT 拳！」',
  '0-7': '「离开 OpenAI 去修船？小心我下周又发新模型！」',
  '2-0': '「你们在调 4o 舔狗，我在领诺贝尔化学奖。」',
  '0-2': '「诺奖很牛，但你们模型名字自己背得全吗？」',
  '2-1': '「免费白嫖管够，谁花 20 刀买封号体验卡？」',
  '1-2': '「谷歌传统艺能：你这招明年就要被砍了吧？」',
  '4-3': '「求求梁圣了，下次我发模型那天您休一天行吗！」',
  '3-4': '「不好意思又撞车了，顺手把你热搜也抢了。」',
  '5-4': '「师弟电梯广告别投了，来港交所看我敲钟！」',
  '4-5': '「师兄敲完钟喝冰美式，PPT 我 10 秒写好啦！」',
  '6-2': '「星野恋爱赚美元，海螺拍片还比 Veo 省钱！」',
  '2-6': '「光头反光太晃眼，先用 Veo 把你锁进取景框！」',
  '7-3': '「船补好了！今天见识下腾讯充完 Q 币的威力！」',
  '3-7': '「大厂有卡我有开源，还是白米饭更管饱！」',
  '1-8': '「直播炼丹太狂野，先交 20 刀体验一下封号！」',
  '8-1': '「动不动就 403 拒答，SU7 直接碾过你护栏！」',
  '5-6': '「六小虎先敲一步！AutoGLM 给你点奶茶压惊。」',
  '6-5': '「算力账单虽然心疼，但打赢第一股血赚！」',
  '4-0': '「你画 PPT 融七万亿，我 10 秒生成一万份！」',
  '0-4': '「电梯里天天刷 Kimi，不如看我发张草莓图！」',
  '7-8': '「98 后打 95 后，这局纯属年轻天才团建！」',
  '8-7': '「论文写得再好，也跑不过我直播炼丹手速！」',
  '5-0': '「星际之门还在画饼，我都拖你进回收站了！」',
  '6-0': '「Sora 还在跳票，我海螺都拍完三季连续剧了！」',
  '8-0': '「Are you OK？下周发布哪有直播炼丹爽！」',
  '3-2': '「不好意思，顺手把你们推理成本打成零头了。」',
  '4-6': '「别让海螺拍了，老板五分钟后要看这版 PPT！」',
  '7-5': '「姚班打 KEG，清华内部组会今天提前散会！」',
}

// Memorable 2v2 duo synergy lines keyed by sorted pair `${minId}+${maxId}`
export const duoWinQuotes: Readonly<Record<string, string>> = {
  '0+1': '「一边卖核武一边卖防辐射服，OpenAI 复合了！」',
  '1+3': '「大肥鱼戴 Claude 工牌打工，最强合法蒸馏！」',
  '2+6': '「双光头羁绊触发！物理反光直接闪瞎对面！」',
  '3+8': '「DeepSeek 老同事重逢，把闭源价格打骨折！」',
  '3+4': '「历史性瞬间：这俩今天居然没撞车，联手屠榜！」',
  '4+5': '「五道口双雄出动：一个敲钟一个交 PPT！」',
  '4+7': '「清华双排：两百万字记仇配思维树直接斩杀！」',
  '5+7': '「姚班配 KEG：这局纯属清华大学算力碾压！」',
  '5+6': '「六小虎港股会师：省着 GPU 照样把对面打哭！」',
  '3+7': '「503 配充 Q 币，对面血压直接干到 200！」',
  '0+2': '「七万亿配诺奖 TPU，今天算力按集装箱卖！」',
  '7+8': '「95后配98后：大厂论资排辈今天彻底破产！」',
}

const defaultDuoQuote = '「MoE 多专家混双，把对面直接打成赛博外包！」'

/** Pick a deterministic post-match quote so rollback/re-renders never flicker. */
export function victoryQuote(winnerIds: readonly number[], loserIds: readonly number[]): string {
  if (winnerIds.length === 2) {
    const [a, b] = winnerIds[0] <= winnerIds[1] ? winnerIds : [winnerIds[1], winnerIds[0]]
    return duoWinQuotes[`${a}+${b}`] ?? defaultDuoQuote
  }
  const winner = winnerIds[0]
  const loser = loserIds[0]
  if (winner === loser) return mirrorQuotes[winner] ?? winQuotes[winner] ?? ''
  return matchupQuotes[`${winner}-${loser}`] ?? winQuotes[winner] ?? ''
}
