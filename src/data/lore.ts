/**
 * AI-circle flavor copy: fighter bios for the gallery, summon cut-in lines,
 * and post-match banter (rivalry matchups, per-fighter mirror matches, 2v2 duos).
 *
 * Kept strictly within pixel HUD budgets:
 * - fighterBios: <= 30 chars (2 lines in gallery)
 * - summonLines: <= 24 chars (1 line in summon cut-in)
 * - victory quotes: <= 25 chars (1 line in result card, desktop & mobile portrait)
 */

// 0: 山姆·奥特曼, 1: 达里奥·阿莫迪, 2: 戴密斯·哈萨比斯, 3: 梁文锋,
// 4: 杨植麟, 5: 唐杰, 6: 闫俊杰, 7: 姚顺雨, 8: 罗福莉
export const fighterBios: readonly string[] = [
  '把地球变充电宝的化缘大师，新模型永远“下周发布”。',
  '一边写人类末日小作文，一边收你 $20 顺手再封个号。',
  '别人卷聊天框卖会员，诺奖棋圣直接降维去解蛋白质。',
  '在梁子与猛男梁圣间横跳，开源把 API 卷成自来水。',
  '摇滚鼓手兼长文卷王，10 秒交 PPT，专和梁圣热搜连坐。',
  '港股大模型第一股掌门，敲完钟扭头回去改论文喝咖啡。',
  '每月看算力账单都心疼，但照样拎着海螺拍出好莱坞。',
  '98 后空降总办补漏水的船，一本《AI下半场》教大厂做人。',
  '拒绝“天才少女”标签，直接直播炼丹用开源 SOTA 说话。',
]

export const summonLines: readonly string[] = [
  '「算力账单我包了——先吸光你的能量槽！」',
  '「检测到违规招式——抱歉，您的账号已封禁！」',
  '「喵～文图音三路齐发，盯紧我的异色瞳！」',
  '「我去吃碗白米饭……谁敢打扰我就拍扁谁！」',
  '「你刚才出的每一招，我都记进两百万字里啦♪」',
  '「眼罩一戴谁也不爱，AutoGLM 接管键鼠！」',
  '「账单太贵只拍一条——海螺开机，Action！」',
  '「算盘一响太极开阵，企鹅，帮我抄家伙！」',
  '「直播炼丹现场打榜，兔兔炸弹管够哦！」',
]

export const winQuotes: readonly string[] = [
  '「AGI 就在下周——顺便问下，这轮投吗？」',
  '「末日论文写完了，订阅 $20，顺便封个号。」',
  '「你们继续卷聊天框，我先去拿下一个诺奖。」',
  '「多谢馈赠！这局的成本，还能再砍一半。」',
  '「两百万字长文记仇，你的破绽我全背下来了。」',
  '「别慌，刚才那套连招是 AutoGLM 替我打的。」',
  '「Cut！一条过，这个月算力账单终于值了！」',
  '「先 Think 再 Act，进入 AI 下半场。」',
  '「标签撕碎了，开源榜单第一也顺手拿了！」',
]

export const mirrorQuotes: readonly string[] = [
  '「抱歉，周末开完董事会，最后只留了我一个。」',
  '「已核实，对面那位是偷偷蒸馏出来的山寨号！」',
  '「左右互搏一百万局，这才叫 AlphaZero。」',
  '「刚才那是梁子，站到最后的是猛男梁圣！」',
  '「连撞自己都能赢，这就是极客的 Taste。」',
  '「两个分身都在敲钟，那谁回去改论文？」',
  '「音色克隆太像了，差点把我本尊给顶替了。」',
  '「思维树剪掉多余分支，最优解只剩我。」',
  '「直播自博弈结束，这波奖励模型彻底收敛！」',
]

// Directed rivalry banter: `${winnerId}-${loserId}`
export const matchupQuotes: Readonly<Record<string, string>> = {
  '0-1': '「离开 OpenAI 后，你的安全护栏还是太慢了。」',
  '1-0': '「一边画七万亿大饼？抱歉，不合规，已封号。」',
  '3-0': '「多谢馈赠！一成算力照样掀翻七万亿牌桌。」',
  '0-3': '「便宜是便宜，就是出拳前总弹 503 啊！」',
  '3-1': '「开源免费还不封号，闭源大佬颤抖了吗？」',
  '1-3': '「检测到异常蒸馏波动——立即封禁该账号！」',
  '8-3': '「前司承让！现在是小米人车家全生态时间。」',
  '3-8': '「V2 时代一起写的代码，你的起手我全认识。」',
  '7-0': '「AI 下半场，卷的是评测不是画大饼 PPT。」',
  '0-7': '「Operator 做得不错，但主场还是星际之门。」',
  '2-0': '「我拿诺奖解蛋白质，你还在靠 4o 哄用户？」',
  '0-2': '「棋圣也扛不住 4o 夸赞加七万亿饱和攻击！」',
  '2-1': '「TPU 管够就是底气，少写点末日小作文吧。」',
  '1-2': '「香蕉皮和 Veo 都很花哨，但不如法典稳。」',
  '4-3': '「又撞车上热搜了？这次长文连段是我先手！」',
  '3-4': '「南北双雄老撞车，还是我这碗白米饭更顶饱。」',
  '5-4': '「清华师弟承让，AutoGLM 已经替我打完了。」',
  '4-5': '「师兄先去敲钟吧，热搜榜第一我替你守着！」',
  '6-2': '「海螺一镜到底，比 Veo 省钱还出片！」',
  '2-6': '「Veo 首尾帧锁定，镜头外可容不下你！」',
  '7-3': '「开源很猛，但腾讯的船补好后照样能打！」',
  '3-7': '「混元太极很稳，可我 MoE 出拳更省电。」',
  '1-8': '「直播炼丹太野了，先来签份安全对齐协议！」',
  '8-1': '「规矩太多容易挨打，SU7 先漂移过去了！」',
  '5-6': '「港股第一股承让，咱们六小虎江湖再见！」',
  '6-5': '「敲钟恭喜！不过论拍片省钱还得看海螺。」',
  '4-0': '「拿 PPT 融七万亿？我 10 秒能出十份！」',
  '0-4': '「长文再长，也长不过我“下周发布”的排期。」',
  '7-8': '「98后对决95后，这局算AI下半场加时赛！」',
  '8-7': '「论文写得好，不如我直播炼丹手速快！」',
  '5-0': '「不靠七万亿，清华底座照样把你拖进回收站！」',
  '6-0': '「Sora 还在排队，我的海螺早就杀青剪完了！」',
  '8-0': '「开源直播打榜，比画饼“下周发布”实在多了！」',
  '3-2': '「诺奖级算力很强，但我们把价格打成了自来水。」',
  '4-6': '「PPT 和短视频卷到一起，还是长文先交稿！」',
  '7-5': '「姚班遇上 KEG，清华内战果然全是硬核操作。」',
}

// Memorable 2v2 duo synergy lines keyed by sorted pair `${minId}+${maxId}`
export const duoWinQuotes: Readonly<Record<string, string>> = {
  '0+1': '「世纪大和解：一边造核武一边卖防辐射服！」',
  '2+6': '「双光头羁绊触发！全场物理反光致盲！」',
  '3+8': '「DeepSeek 前后脚重逢，开源火力直接拉满！」',
  '3+4': '「南北双子星终于不撞车，直接把热搜打穿！」',
  '4+5': '「清华五道口双雄，敲钟与长文一起拿下！」',
  '4+7': '「清华校友联手，两百万字记忆加思维树无解！」',
  '5+7': '「姚班配 KEG，学术加 Agent 直接通关！」',
  '5+6': '「六小虎港股会师，边省算力边把对面打穿！」',
  '3+7': '「开源省电配混元太极，主打一个稳准狠！」',
  '0+2': '「星际之门配诺奖 TPU，今天算力按吨算！」',
  '7+8': '「95 后 98 后顶流联手，彻底改写大厂牌桌！」',
}

const defaultDuoQuote = '「MoE 多专家协作，双倍算力直接清场！」'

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
